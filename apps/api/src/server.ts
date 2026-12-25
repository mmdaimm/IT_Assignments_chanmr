import { readFileSync } from 'node:fs';
import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { DB_TLS, pool } from './db';
import { runMigrations } from './db/migrate';
import { REQUEST_UPLOAD_SUBDIR, UPLOAD_ROOT } from './lib/uploads';
import { HttpError } from './lib/http';
import employeesRoutes from './routes/employees';
import devicesRoutes from './routes/devices';
import assignmentsRoutes from './routes/assignments';
import settingsRoutes from './routes/settings';
import authRoutes from './routes/auth';
import { DEV_LOGIN } from './lib/dev-login';
import profileRoutes from './routes/profile';
import requestsRoutes from './routes/requests';
import activityRoutes from './routes/activity';
import notificationsRoutes from './routes/notifications';
import extensionsRoutes from './routes/extensions';
import { AUTH_ENABLED, canManage, findSessionUser } from './lib/auth';
import { activityOnSend } from './lib/activity';
import { scheduleCleanup } from './lib/cleanup';
import { encryptExisting } from './lib/encrypt-existing';
import { warnSetupCode } from './lib/setup';
import { RATE_LIMIT_ENABLED, assertRateLimit } from './lib/rate-limit';
import { sanitizeBody } from './lib/text';

// req.ip = IP ของผู้ใช้จริง (ใช้เก็บใน activity log)
// API ไม่เปิดให้เข้าตรง ทุก request ผ่าน Next.js (rewrite /api) มาก่อน 1 ทอด
// จึงเชื่อ X-Forwarded-For แค่ตัวท้ายสุดที่ Next.js/reverse proxy ต่อท้ายให้ (ผู้ใช้ปลอมค่าข้างหน้าได้ แต่ไม่มีผล)
// ตั้ง TLS_CERT_FILE + TLS_KEY_FILE = เปิดเป็น https (เข้ารหัสช่วง หน้าเว็บ → API) ไม่ตั้ง = http
const { TLS_CERT_FILE, TLS_KEY_FILE } = process.env;
if (Boolean(TLS_CERT_FILE) !== Boolean(TLS_KEY_FILE)) {
  throw new Error('ต้องตั้ง TLS_CERT_FILE และ TLS_KEY_FILE คู่กัน');
}
const https =
  TLS_CERT_FILE && TLS_KEY_FILE
    ? { cert: readFileSync(TLS_CERT_FILE), key: readFileSync(TLS_KEY_FILE) }
    : null;

const app = Fastify({
  logger: true,
  trustProxy: (_addr, hop) => hop === 0,
  https,
  // ajv แปลง "1e9999" เป็น Infinity แล้วข้าม maximum ถ้าเปิด strictNumbers (ค่าเริ่มต้น)
  // ปิดไว้ให้ตรวจ maximum เสมอ ช่องตัวเลขทุกช่องจึงต้องกำหนด maximum
  ajv: { customOptions: { strictNumbers: false } },
});


const start = async () => {
  await runMigrations(app.log);
  await encryptExisting(app.log);
  // ลบ log เก่า / session หมดอายุ ตอนเริ่มและทุก 24 ชั่วโมง
  const stopCleanup = scheduleCleanup(app.log);

  await app.register(cors, {
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
    // ค่าเริ่มต้นของ cors ไม่รวม PATCH/DELETE ต้องระบุเอง
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    // ส่ง cookie session ข้าม origin ได้ (กรณีหน้าเว็บเรียก API ตรงไม่ผ่าน /api)
    credentials: true,
  });

  // ทุก error ตอบเป็น { message } รูปแบบเดียวกัน
  // error 4xx (เช่น HttpError, schema ไม่ผ่าน) ส่งข้อความกลับได้
  // error อื่น (เช่น SQL) ไม่ส่งรายละเอียดภายในกลับไปให้ client
  app.setErrorHandler((err: FastifyError, req, reply) => {
    // ผู้ใช้ปิดหน้า/เน็ตหลุดระหว่างอัปโหลด: ไม่ใช่ความผิดของระบบ
    if (err.code === 'ECONNRESET' && req.raw.destroyed) {
      return reply.code(400).send({ message: 'ส่งข้อมูลไม่ครบ กรุณาลองใหม่อีกครั้ง' });
    }
    const status = err.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ message: err.message });
    req.log.error(err);
    return reply.code(500).send({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
  });

  // hook ต้องเพิ่มก่อน register static/route ถึงจะครอบทุก route
  // ทุก request ต้อง log in ก่อน (รวมรูปใน /uploads) ยกเว้น /health และ /auth/*
  // /auth/* ตรวจเองในแต่ละ route (เช่น /auth/me)
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req, reply) => {
    if (!AUTH_ENABLED || req.method === 'OPTIONS') return;
    // ใช้ pattern ของ route ที่ match แล้ว ไม่ใช้ req.url ตรง ๆ (กัน path แปลก ๆ เช่น /auth/../)
    // route ที่ไม่มีอยู่ (404) ได้ค่าว่าง จึงต้อง log in เหมือนกัน
    const route = req.routeOptions.url ?? '';
    if (route === '/health') return;
    req.user = await findSessionUser(req);
    assertRateLimit(req, reply);
    if (route.startsWith('/auth/')) return;
    if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');

    // เพิ่ม/แก้ไข/ลบ ทำได้เฉพาะแผนก IT ทุกแผนกดูข้อมูลได้
    // ยกเว้น /profile ที่ทุกคนแก้ข้อมูลของตัวเองได้ (route นั้นใช้ id จาก session เท่านั้น)
    // และ route ที่ตั้ง config.anyEmployee (เช่น ส่งใบขอเบิก)
    const readOnly = req.method === 'GET' || req.method === 'HEAD';
    const isProfile = route === '/profile' || route.startsWith('/profile/');
    if (!readOnly && !isProfile && !req.routeOptions.config.anyEmployee && !canManage(req.user)) {
      throw new HttpError(403, 'เฉพาะแผนก IT เท่านั้นที่เพิ่ม แก้ไข หรือลบข้อมูลได้');
    }
  });

  // เก็บ log การเพิ่ม/แก้ไข/ลบ และการเปิดดูเอกสารที่เซ็นแล้ว (รวมที่ถูกปฏิเสธ เช่น 403)
  app.addHook('onSend', activityOnSend);
  // ตัดอักษรควบคุม/กลับทิศในข้อความทุกช่องที่ส่งมา (JSON) ก่อนตรวจ schema
  app.addHook('preValidation', async (req) => {
    if (req.body && typeof req.body === 'object' && !req.isMultipart()) sanitizeBody(req.body);
  });
  // ข้อมูลจาก API เป็นข้อมูลส่วนตัว/ข้อมูลภายใน: ไม่ให้ browser หรือ proxy เก็บ cache
  // (route ที่ตั้ง Cache-Control เอง เช่น ไฟล์ใน /uploads ใช้ค่าของ route นั้น)
  app.addHook('onSend', async (_req, reply, payload) => {
    if (!reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store');
    if (!reply.hasHeader('x-content-type-options')) reply.header('X-Content-Type-Options', 'nosniff');
    return payload;
  });

  await app.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB
      files: 5,
    },
    // ไฟล์เกินขนาดให้ error แทนการตัดไฟล์ทิ้งเงียบ ๆ
    throwFileSizeLimit: true,
  });

  await app.register(fastifyStatic, {
    root: UPLOAD_ROOT,
    prefix: '/uploads/',
    // ไม่แสดงรายชื่อไฟล์ในโฟลเดอร์ และไม่ให้ browser เดาชนิดไฟล์เอง
    list: false,
    // เอกสารใบขอเบิกที่เซ็นแล้วห้ามโหลดตรง ต้องผ่าน GET /requests/:id/signed (ตรวจสิทธิ์)
    allowedPath: (pathname) =>
      !new RegExp(`^/?${REQUEST_UPLOAD_SUBDIR}(/|$)`, 'i').test(pathname),
    // รูปอุปกรณ์ (ชื่อไฟล์เปลี่ยนทุกครั้งที่อัปรูปใหม่) เก็บ cache ได้เฉพาะในเครื่องผู้ใช้ ไม่ให้ proxy เก็บ
    cacheControl: false,
    setHeaders: (res) => {
      res.header('Cache-Control', 'private, max-age=86400');
      res.header('X-Content-Type-Options', 'nosniff');
      res.header('Content-Security-Policy', "default-src 'none'");
    },
  });

  app.addHook('onClose', async () => {
    stopCleanup();
    await pool.end();
  });

  app.get('/health', async (_req, reply) => {
    try {
      await pool.query('SELECT 1');
      return { status: 'ok', db: 'up' };
    } catch (err) {
      app.log.error(err);
      return reply.code(503).send({ status: 'error', db: 'down' });
    }
  });

  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(profileRoutes, { prefix: '/profile' });
  await app.register(employeesRoutes, { prefix: '/employees' });
  await app.register(devicesRoutes, { prefix: '/devices' });
  await app.register(assignmentsRoutes, { prefix: '/assignments' });
  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.register(requestsRoutes, { prefix: '/requests' });
  await app.register(activityRoutes, { prefix: '/activity' });
  await app.register(notificationsRoutes, { prefix: '/notifications' });
  await app.register(extensionsRoutes, { prefix: '/extensions' });
  app.log.info(`ระบบ log in: ${AUTH_ENABLED ? 'เปิด' : 'ปิด (AUTH_ENABLED=false หรือไม่ได้ตั้งค่าในโหมด dev)'}`);
  warnSetupCode(app.log);
  if (DEV_LOGIN) app.log.warn('ทางเข้าพิเศษตอน dev (DEV_LOGIN=true): เข้าเป็น IT ได้โดยไม่ต้อง log in ห้ามเปิดบน server จริง');
  app.log.info(`จำกัดจำนวนคำขอ: ${RATE_LIMIT_ENABLED && AUTH_ENABLED ? 'เปิด' : 'ปิด'}`);
  app.log.info(`เข้ารหัสการส่งข้อมูล: API ${https ? 'เปิด (https)' : 'ปิด (http)'} · DB ${DB_TLS ? 'เปิด (TLS)' : 'ปิด'}`);
  // HOST=127.0.0.1 = รับเฉพาะจากเครื่องเดียวกัน (หน้าเว็บกับ API อยู่เครื่องเดียวกัน)
  await app.listen({ port: Number(process.env.PORT ?? 4000), host: process.env.HOST || '0.0.0.0' });
};

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
