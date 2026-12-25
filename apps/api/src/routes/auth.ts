import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { DB_ERR, HttpError, badRequest, conflict } from '../lib/http';
import {
  canManage,
  clearCookie,
  endSession,
  hashToken,
  newToken,
  normalizePhone,
  readCookie,
  setCookie,
  startSession,
} from '../lib/auth';
import { authorizeUrl, fetchLineProfile, lineConfig } from '../lib/line';
import { createBody, text } from '../lib/schema';
import { withTransaction } from '../lib/sql';
import { logActivity } from '../lib/activity';
import { decryptRow } from '../lib/crypto';
import { cleanBody } from '../lib/text';
import { DEV_LOGIN, ensureDevEmployee } from '../lib/dev-login';
import {
  SETUP_SESSION_TTL_SEC,
  assertSetupCode,
  createFirstManager,
  isSetupOpen,
  setupClosed,
  type FirstManager,
} from '../lib/setup';

type LogUser = Parameters<typeof logActivity>[1];

// cookie ชั่วคราวระหว่างไปหน้า LINE แล้วกลับมา (กัน CSRF + replay ด้วย state/nonce)
const LINE_AUTH_COOKIE = 'line_auth';
const LINE_AUTH_TTL_SEC = 10 * 60;

// cookie ระหว่างรอผูก LINE กับพนักงาน (LINE ยืนยันตัวแล้ว แต่ยังไม่รู้ว่าเป็นใคร)
const LINE_LINK_COOKIE = 'line_link';
const LINE_LINK_TTL_SEC = 15 * 60;
// กรอกผิดได้กี่ครั้งต่อบัญชี LINE ก่อนต้องพัก (เข้าสู่ระบบด้วย LINE ใหม่ไม่เริ่มนับใหม่)
const LINE_LINK_MAX_ATTEMPTS = 5;
const LINE_LINK_LOCK_MIN = 15;

// หน้าเว็บอยู่คนละที่กับ API ได้ (ปกติเรียกผ่าน /api ของหน้าเว็บ จึงใช้ path ตรง ๆ ได้)
const APP_URL = process.env.APP_URL ?? '';
const toApp = (reply: FastifyReply, path: string) => reply.redirect(`${APP_URL}${path}`);
/**
 * หน้าที่จะกลับไปหลัง log in (เช่น สแกน QR ก่อน log in) รับเฉพาะ path ภายในเว็บนี้
 * ไม่รับ // หรือ \ ที่เบราว์เซอร์ตีความเป็นเว็บอื่นได้
 */
const safeNext = (next: unknown) =>
  typeof next === 'string' &&
  /^\/(?![/\\])[A-Za-z0-9/_.-]{0,200}$/.test(next) &&
  // ไม่รับ .. (เช่น /..//เว็บอื่น) และ // กลาง path
  !/(^|\/)\.\.(\/|$)|\/\//.test(next)
    ? next
    : null;

const loginError = (reply: FastifyReply, code: string) =>
  toApp(reply, `/login?error=${encodeURIComponent(code)}`);

type LinkRequest = {
  id: number;
  line_user_id: string;
  display_name: string | null;
  picture_url: string | null;
};

async function findLinkRequest(req: FastifyRequest): Promise<LinkRequest | null> {
  const token = readCookie(req, LINE_LINK_COOKIE);
  if (!token) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, line_user_id, display_name, picture_url
     FROM line_link_requests
     WHERE token_hash = ? AND expires_at > NOW()`,
    [hashToken(token)],
  );
  return (rows[0] as LinkRequest | undefined) ?? null;
}

/**
 * นับการกรอก 1 ครั้งของบัญชี LINE นี้ คืนจำนวนครั้งที่ใช้ไป และเวลาพักที่เหลือ (นาที)
 * ครั้งล่าสุดเก่ากว่าเวลาพัก = เริ่มนับใหม่ / ครบแล้วไม่ขยับเวลา ลองซ้ำระหว่างพักจึงไม่ต่อเวลา
 */
const countLinkAttempt = (lineUserId: string) =>
  withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO line_link_attempts (line_user_id, attempts, last_at) VALUES (?, 1, NOW())
       ON DUPLICATE KEY UPDATE
         attempts = IF(last_at <= NOW() - INTERVAL ? MINUTE, 1, LEAST(attempts + 1, 100)),
         last_at = IF(attempts > ?, last_at, NOW())`,
      [lineUserId, LINE_LINK_LOCK_MIN, LINE_LINK_MAX_ATTEMPTS],
    );
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT attempts, CEIL((? * 60 - TIMESTAMPDIFF(SECOND, last_at, NOW())) / 60) AS wait_min
         FROM line_link_attempts WHERE line_user_id = ?`,
      [LINE_LINK_LOCK_MIN, lineUserId],
    );
    return { attempts: Number(rows[0].attempts), waitMin: Math.max(1, Number(rows[0].wait_min)) };
  });

const linkExpired = () =>
  new HttpError(401, 'หมดเวลาผูกบัญชี กรุณาเข้าสู่ระบบด้วย LINE ใหม่อีกครั้ง');

const authRoutes: FastifyPluginAsync = async (app) => {
  /* ---------------------------- 1. ไปหน้า LINE ---------------------------- */
  app.get<{ Querystring: { next?: string } }>('/line/login', async (req, reply) => {
    const cfg = lineConfig();
    if (!cfg) return loginError(reply, 'not_configured');

    const state = newToken();
    const nonce = newToken();
    const next = safeNext(req.query.next);
    const back = next ? `.${Buffer.from(next).toString('base64url')}` : '';
    setCookie(reply, LINE_AUTH_COOKIE, `${state}.${nonce}${back}`, LINE_AUTH_TTL_SEC);
    return reply.redirect(authorizeUrl(cfg, state, nonce));
  });

  /* ----------------------- 2. LINE ส่งกลับมาพร้อม code ---------------------- */
  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
    '/line/callback',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            code: { type: 'string', maxLength: 512 },
            state: { type: 'string', maxLength: 512 },
            error: { type: 'string', maxLength: 200 },
          },
        },
      },
    },
    async (req, reply) => {
      const cfg = lineConfig();
      if (!cfg) return loginError(reply, 'not_configured');

      // ใช้ state/nonce ได้ครั้งเดียว
      const saved = readCookie(req, LINE_AUTH_COOKIE) ?? '';
      clearCookie(reply, LINE_AUTH_COOKIE);

      // ผู้ใช้กดยกเลิกที่หน้า LINE
      if (req.query.error) return loginError(reply, 'cancelled');

      const [state, nonce, back] = saved.split('.');
      if (!state || !nonce || !req.query.code || req.query.state !== state) {
        return loginError(reply, 'invalid_state');
      }

      let profile;
      try {
        profile = await fetchLineProfile(cfg, req.query.code, nonce);
      } catch (err) {
        req.log.error({ err }, 'LINE login ไม่สำเร็จ');
        return loginError(reply, 'line_failed');
      }

      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, employee_code, first_name, last_name, status FROM employees WHERE line_user_id = ?',
        [profile.userId],
      );
      const employee = rows[0];

      // ผูกไว้แล้ว → เข้าระบบ
      if (employee) {
        if (employee.status !== 'ACTIVE') return loginError(reply, 'inactive');
        // อัปเดตชื่อ/รูปจาก LINE ทุกครั้งที่ log in
        await pool.execute(
          'UPDATE employees SET line_display_name = ?, line_picture_url = ? WHERE id = ?',
          [profile.displayName, profile.pictureUrl, employee.id],
        );
        await startSession(reply, employee.id);
        await logActivity(req, employee as LogUser, 'LOGIN', 'เข้าสู่ระบบด้วย LINE');
        return toApp(reply, safeNext(back && Buffer.from(back, 'base64url').toString()) ?? '/');
      }

      // ยังไม่ผูก → ไปหน้าสมัคร (เก็บ LINE user ID ไว้ฝั่ง server ไม่ส่งให้หน้าเว็บ)
      const token = newToken();
      await pool.execute('DELETE FROM line_link_requests WHERE expires_at < NOW()');
      await pool.execute(
        `INSERT INTO line_link_requests
           (token_hash, line_user_id, display_name, picture_url, expires_at)
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))`,
        [hashToken(token), profile.userId, profile.displayName, profile.pictureUrl, LINE_LINK_TTL_SEC],
      );
      setCookie(reply, LINE_LINK_COOKIE, token, LINE_LINK_TTL_SEC);
      return toApp(reply, '/register');
    },
  );

  /* ------------------- 3. หน้าสมัคร: ดูว่ากำลังผูก LINE ของใคร ------------------- */
  app.get('/link', async (req) => {
    const link = await findLinkRequest(req);
    if (!link) throw linkExpired();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT attempts FROM line_link_attempts WHERE line_user_id = ? AND last_at > NOW() - INTERVAL ? MINUTE',
      [link.line_user_id, LINE_LINK_LOCK_MIN],
    );
    return {
      display_name: link.display_name,
      picture_url: link.picture_url,
      attempts_left: Math.max(0, LINE_LINK_MAX_ATTEMPTS - Number(rows[0]?.attempts ?? 0)),
    };
  });

  /* ------------------- 4. ผูก LINE กับพนักงาน (รหัส + เบอร์โทร) ------------------ */
  app.post<{ Body: { employee_code: string; phone: string } }>(
    '/link',
    {
      schema: {
        body: {
          type: 'object',
          required: ['employee_code', 'phone'],
          properties: { employee_code: text(20), phone: text(20) },
        },
      },
    },
    async (req, reply) => {
      const link = await findLinkRequest(req);
      if (!link) throw linkExpired();

      // นับครั้งก่อนตรวจ กันการเดารหัส/เบอร์ไปเรื่อย ๆ
      const { attempts, waitMin } = await countLinkAttempt(link.line_user_id);
      if (attempts > LINE_LINK_MAX_ATTEMPTS) {
        throw new HttpError(
          429,
          `กรอกผิดครบ ${LINE_LINK_MAX_ATTEMPTS} ครั้งแล้ว กรุณารออีก ${waitMin} นาทีแล้วลองใหม่ หรือติดต่อ IT`,
        );
      }

      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, employee_code, first_name, last_name, phone, status, line_user_id FROM employees WHERE employee_code = ?',
        [req.body.employee_code.trim()],
      );
      const employee = rows[0] && decryptRow('employees', rows[0]);
      const phone = normalizePhone(req.body.phone);

      // ไม่บอกว่าผิดที่รหัสหรือเบอร์ ไม่ให้ใช้หน้านี้เช็กว่ามีรหัสพนักงานนี้ไหม
      if (
        !employee ||
        employee.status !== 'ACTIVE' ||
        !employee.phone ||
        phone.length < 9 ||
        normalizePhone(employee.phone) !== phone
      ) {
        const left = LINE_LINK_MAX_ATTEMPTS - attempts;
        throw badRequest(
          `รหัสพนักงานหรือเบอร์โทรไม่ถูกต้อง (หรือยังไม่มีเบอร์โทรในระบบ กรุณาติดต่อ IT) ${
            left > 0 ? `เหลืออีก ${left} ครั้ง` : `ครบจำนวนครั้งแล้ว ลองใหม่ได้ในอีก ${LINE_LINK_LOCK_MIN} นาที`
          }`,
        );
      }
      if (employee.line_user_id) {
        throw conflict('พนักงานคนนี้ผูก LINE บัญชีอื่นไว้แล้ว กรุณาติดต่อ IT เพื่อยกเลิกการผูกเดิม');
      }

      // WHERE line_user_id IS NULL กันผูกซ้อนกันพร้อมกัน 2 คน
      const [res] = await pool
        .execute<ResultSetHeader>(
          `UPDATE employees
           SET line_user_id = ?, line_display_name = ?, line_picture_url = ?, line_linked_at = NOW()
           WHERE id = ? AND line_user_id IS NULL`,
          [link.line_user_id, link.display_name, link.picture_url, employee.id],
        )
        .catch((err) => {
          // LINE บัญชีนี้ถูกผูกกับพนักงานคนอื่นไปแล้ว (unique index)
          if ((err as { code?: string }).code === DB_ERR.DUPLICATE) {
            throw conflict('LINE บัญชีนี้ผูกกับพนักงานคนอื่นแล้ว');
          }
          throw err;
        });
      if (res.affectedRows === 0) {
        throw conflict('พนักงานคนนี้ผูก LINE บัญชีอื่นไว้แล้ว กรุณาติดต่อ IT เพื่อยกเลิกการผูกเดิม');
      }

      await pool.execute('DELETE FROM line_link_requests WHERE id = ?', [link.id]);
      await pool.execute('DELETE FROM line_link_attempts WHERE line_user_id = ?', [link.line_user_id]);
      clearCookie(reply, LINE_LINK_COOKIE);
      await startSession(reply, employee.id);
      await logActivity(req, employee as LogUser, 'LOGIN', 'ผูกบัญชี LINE และเข้าสู่ระบบครั้งแรก');
      return { ok: true };
    },
  );

  /* ------------- ตั้งค่าระบบครั้งแรก (DB ใหม่ที่ยังไม่มี IT) ดู lib/setup.ts ------------ */
  app.get('/setup', async () => ({ available: await isSetupOpen() }));

  app.post<{ Body: FirstManager & { setup_code: string } }>(
    '/setup',
    {
      schema: {
        body: createBody(
          {
            setup_code: text(200),
            employee_code: text(20),
            first_name: text(100),
            last_name: text(100),
            phone: text(20),
          },
          ['setup_code', 'employee_code', 'first_name', 'last_name', 'phone'],
        ),
      },
    },
    async (req, reply) => {
      if (!(await isSetupOpen())) throw setupClosed();
      const { setup_code, ...body } = req.body;
      try {
        assertSetupCode(setup_code);
      } catch (err) {
        req.log.warn({ ip: req.ip }, 'กรอกรหัสติดตั้งไม่ถูกต้อง');
        throw err;
      }

      const input = cleanBody(body, {
        employee_code: 'รหัสพนักงาน',
        first_name: 'ชื่อ',
        last_name: 'นามสกุล',
        phone: 'เบอร์โทร',
      });
      // เบอร์นี้ใช้ยืนยันตัวตอนผูก LINE (ต้องมีอย่างน้อย 9 หลัก เหมือนที่ POST /link ตรวจ)
      if (normalizePhone(input.phone).length < 9) throw badRequest('เบอร์โทรไม่ถูกต้อง');

      const id = await createFirstManager(input);
      await startSession(reply, id, SETUP_SESSION_TTL_SEC);
      await logActivity(
        req,
        { id, ...input },
        'LOGIN',
        'ตั้งค่าระบบครั้งแรก: สร้างพนักงาน IT คนแรกและเข้าสู่ระบบด้วยรหัสติดตั้ง',
      );
      return reply.code(201).send({ ok: true });
    },
  );

  /* ------------- ทางเข้าพิเศษตอน dev (ข้าม LINE) ดู lib/dev-login.ts ------------- */
  app.get('/dev-login', async () => ({ available: DEV_LOGIN }));

  app.post('/dev-login', async (req, reply) => {
    // ปิดอยู่ = ทำเหมือนไม่มี route นี้
    if (!DEV_LOGIN) throw new HttpError(404, 'Not Found');
    const employee = await ensureDevEmployee();
    await startSession(reply, employee.id);
    await logActivity(req, employee, 'LOGIN', 'เข้าสู่ระบบแบบ dev (ข้าม LINE)');
    return { ok: true };
  });

  /* ------------------------------ ผู้ใช้ปัจจุบัน ------------------------------ */
  app.get('/me', async (req) => {
    if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
    // can_manage: หน้าเว็บใช้ซ่อนปุ่มเพิ่ม/แก้ไข/ลบ (API ตรวจสิทธิ์เองอีกชั้นใน server.ts)
    return { ...req.user, can_manage: canManage(req.user) };
  });

  /* -------------------------------- log out ------------------------------- */
  app.post('/logout', async (req, reply) => {
    if (req.user) await logActivity(req, req.user, 'LOGOUT', 'ออกจากระบบ');
    await endSession(req, reply);
    return reply.code(204).send();
  });
};

export default authRoutes;
