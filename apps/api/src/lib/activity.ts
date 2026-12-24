import type { FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../db';
import type { SessionUser } from './auth';

/* ========================================================================== */
/* log การใช้งานระบบ (ตาราง activity_logs)                                      */
/* - ใคร log in / log out เมื่อไร                                                */
/* - เพิ่ม/แก้ไข/ลบ อะไร (ทุก POST/PATCH/DELETE ของคนที่ log in อยู่ รวมที่ไม่สำเร็จ)  */
/* - เปิดดูเอกสารที่เซ็นแล้ว (มีลายเซ็น จึงเก็บว่าใครเปิดดู)                         */
/* การดูข้อมูลทั่วไป (GET) ไม่เก็บ เพราะเยอะมากและไม่ได้เปลี่ยนข้อมูล                  */
/* บันทึก log ไม่สำเร็จจะไม่ทำให้ request นั้นล้ม (แค่เขียน error ลง log ของ server) */
/* ========================================================================== */

export type ActivityAction = 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | 'DELETE' | 'VIEW';

type Described = { action: ActivityAction; text: string };

/**
 * คำอธิบายของแต่ละ route ที่เก็บ log (key = "METHOD pattern" ของ route ที่ match)
 * route ที่ไม่มีในนี้ใช้คำอธิบายกลาง ๆ ตาม method แทน (เพิ่ม route ใหม่ควรเพิ่มที่นี่ด้วย)
 */
const ROUTES: Record<string, Described> = {
  'POST /employees': { action: 'CREATE', text: 'เพิ่มพนักงาน' },
  'POST /employees/import': { action: 'CREATE', text: 'นำเข้าพนักงานจาก Excel' },
  'PATCH /employees/:id': { action: 'UPDATE', text: 'แก้ไขพนักงาน' },
  'DELETE /employees/:id': { action: 'DELETE', text: 'ลบพนักงาน' },
  'DELETE /employees/:id/line': { action: 'UPDATE', text: 'ยกเลิกการผูก LINE ของพนักงาน' },
  'POST /devices': { action: 'CREATE', text: 'เพิ่มอุปกรณ์' },
  'POST /devices/import': { action: 'CREATE', text: 'นำเข้าอุปกรณ์จาก Excel' },
  'PATCH /devices/:id': { action: 'UPDATE', text: 'แก้ไขอุปกรณ์' },
  'DELETE /devices/:id': { action: 'DELETE', text: 'ลบอุปกรณ์' },
  'POST /devices/:id/pictures': { action: 'UPDATE', text: 'อัปโหลดรูปอุปกรณ์' },
  'DELETE /devices/:id/pictures/:slotKey': { action: 'UPDATE', text: 'ลบรูปอุปกรณ์' },
  'POST /assignments': { action: 'CREATE', text: 'จับคู่อุปกรณ์กับพนักงานหรือไซต์งาน' },
  'POST /assignments/site-return': { action: 'UPDATE', text: 'รับคืนอุปกรณ์จากไซต์งาน' },
  'PATCH /assignments/:id': { action: 'UPDATE', text: 'แก้ไขการจับคู่อุปกรณ์' },
  'PATCH /assignments/:id/due-date': { action: 'UPDATE', text: 'เปลี่ยนกำหนดคืนของการยืม' },
  'POST /settings': { action: 'CREATE', text: 'เพิ่มตัวเลือกในหน้าตั้งค่า' },
  'PATCH /settings/:id': { action: 'UPDATE', text: 'แก้ไขตัวเลือกในหน้าตั้งค่า' },
  'DELETE /settings/:id': { action: 'DELETE', text: 'ลบตัวเลือกในหน้าตั้งค่า' },
  'PATCH /profile': { action: 'UPDATE', text: 'แก้ไขข้อมูลส่วนตัว' },
  'POST /requests': { action: 'CREATE', text: 'ส่งใบขออุปกรณ์' },
  'POST /requests/:id/cancel': { action: 'UPDATE', text: 'ยกเลิกใบขอ' },
  'PATCH /requests/:id/issue': { action: 'UPDATE', text: 'ออกใบให้ผู้ขอ' },
  'PATCH /requests/:id/review': { action: 'UPDATE', text: 'ตรวจใบขอ' },
  'PATCH /requests/:id/revoke': { action: 'UPDATE', text: 'ยกเลิกใบที่อนุมัติแล้ว' },
  'PATCH /requests/:id/waive-docs': { action: 'UPDATE', text: 'ปิดใบเก่าที่เอกสารไม่ครบ (ยกเว้นเอกสาร)' },
  'PATCH /requests/:id/request-reupload': { action: 'UPDATE', text: 'ขอให้ผู้ขออัปโหลดใบที่เซ็นใหม่' },
  'PATCH /requests/:id/repair-accept': { action: 'UPDATE', text: 'รับเรื่องแจ้งซ่อม' },
  'POST /requests/on-behalf': { action: 'CREATE', text: 'ออกใบคืนแทนพนักงาน' },
  'POST /requests/transfer-on-behalf': { action: 'CREATE', text: 'ออกใบโอนย้ายแทนพนักงาน' },
  'POST /requests/repair-by-device': { action: 'CREATE', text: 'แจ้งซ่อมจากหน้าสแกน QR' },
  'POST /extensions': { action: 'CREATE', text: 'ขอขยายเวลายืม' },
  'POST /extensions/:id/cancel': { action: 'UPDATE', text: 'ยกเลิกคำขอขยายเวลายืม' },
  'PATCH /extensions/:id/review': { action: 'UPDATE', text: 'ตรวจคำขอขยายเวลายืม' },
  'POST /requests/:id/signed': { action: 'UPDATE', text: 'อัปโหลดใบขอที่เซ็นแล้ว' },
  'POST /requests/:id/receipt': { action: 'UPDATE', text: 'อัปโหลดใบรับที่เซ็นแล้ว' },
  'GET /requests/:id/signed': { action: 'VIEW', text: 'เปิดดูใบขอที่เซ็นแล้ว' },
  'GET /requests/:id/receipt': { action: 'VIEW', text: 'เปิดดูใบรับที่เซ็นแล้ว' },
};

const BY_METHOD: Record<string, ActivityAction> = {
  POST: 'CREATE',
  PATCH: 'UPDATE',
  PUT: 'UPDATE',
  DELETE: 'DELETE',
};

const REVIEW_TEXT: Record<string, string> = {
  APPROVED: 'อนุมัติใบขอ',
  REJECTED: 'ไม่อนุมัติใบขอ',
};

/** หา action + คำอธิบายของ request นี้ (null = ไม่ต้องเก็บ log) */
function describe(req: FastifyRequest): Described | null {
  const route = req.routeOptions.url;
  if (!route || route.startsWith('/auth/')) return null; // log in/out บันทึกเองใน routes/auth.ts
  // กดอ่านแจ้งเตือน: ไม่ใช่การแก้ข้อมูลงาน ไม่ต้องเก็บ
  if (route.startsWith('/notifications')) return null;
  const known = ROUTES[`${req.method} ${route}`];
  if (known) {
    if (route === '/requests/:id/review') {
      const status = (req.body as { status?: string } | undefined)?.status;
      return { ...known, text: (status && REVIEW_TEXT[status]) || known.text };
    }
    return known;
  }
  const action = BY_METHOD[req.method];
  return action ? { action, text: `${req.method} ${route}` } : null;
}

/** id ของข้อมูลที่ถูกกระทำ เช่น "#12" (จาก :id ใน path) หรือ id ที่เพิ่งสร้าง */
function targetOf(req: FastifyRequest, payloadId?: unknown) {
  const id = (req.params as { id?: unknown } | undefined)?.id ?? payloadId;
  return id === undefined || id === null || id === '' ? '' : ` #${id}`;
}

const cut = (s: string | undefined, max: number) => (s ? s.slice(0, max) : null);

/** เขียน log หนึ่งแถว ไม่ throw (log ล้มต้องไม่ทำให้งานหลักล้ม) */
export async function logActivity(
  req: FastifyRequest,
  user: Pick<SessionUser, 'id' | 'employee_code' | 'first_name' | 'last_name'>,
  action: ActivityAction,
  description: string,
  statusCode: number | null = null,
) {
  try {
    await pool.execute(
      `INSERT INTO activity_logs
         (employee_id, employee_code, employee_name, action, description,
          method, path, status_code, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        user.employee_code,
        `${user.first_name} ${user.last_name}`.trim(),
        action,
        description.slice(0, 255),
        req.method,
        cut(req.url.split('?')[0], 255),
        statusCode,
        cut(req.ip, 45),
        cut(req.headers['user-agent'], 255),
      ],
    );
  } catch (err) {
    req.log.error({ err }, 'บันทึก activity log ไม่สำเร็จ');
  }
}

/**
 * hook onSend: เก็บ log ของการเพิ่ม/แก้ไข/ลบ และการเปิดดูเอกสารที่เซ็นแล้ว
 * ใช้ onSend เพราะเห็น payload (เอา id ของข้อมูลที่เพิ่งสร้างมาใส่ log ได้) และรู้ status code แล้ว
 */
export async function activityOnSend(req: FastifyRequest, reply: FastifyReply, payload: unknown) {
  if (!req.user) return payload;
  // ถูกจำกัดเพราะส่งถี่เกินไป: ไม่เก็บ ไม่งั้นยิงรัวแล้ว log เต็ม DB
  if (reply.statusCode === 429) return payload;
  const described = describe(req);
  if (!described) return payload;

  let createdId: unknown;
  let imported = '';
  if (described.action === 'CREATE' && typeof payload === 'string' && reply.statusCode < 300) {
    try {
      const body = JSON.parse(payload) as { id?: unknown; created?: unknown };
      createdId = body.id;
      if (typeof body.created === 'number') imported = ` ${body.created} รายการ`;
    } catch {
      // payload ไม่ใช่ JSON ก็ไม่ต้องใส่ id
    }
  }
  const failed = reply.statusCode >= 400 ? ' (ไม่สำเร็จ)' : '';
  await logActivity(
    req,
    req.user,
    described.action,
    `${described.text}${targetOf(req, createdId)}${imported}${failed}`,
    reply.statusCode,
  );
  return payload;
}
