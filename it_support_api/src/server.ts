import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { pool } from './db';
import { runMigrations } from './migrate';
import { UPLOAD_ROOT } from './lib/uploads';
import employeesRoutes from './routes/employees';
import devicesRoutes from './routes/devices';
import assignmentsRoutes from './routes/assignments';
import settingsRoutes from './routes/settings';

const app = Fastify({ logger: true });

const start = async () => {
  await runMigrations(app.log);

  await app.register(cors, {
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
    // ค่าเริ่มต้นของ cors ไม่รวม PATCH/DELETE ต้องระบุเอง
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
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
    setHeaders: (res) => {
      res.header('X-Content-Type-Options', 'nosniff');
      res.header('Content-Security-Policy', "default-src 'none'");
    },
  });

  // ทุก error ตอบเป็น { message } รูปแบบเดียวกัน
  // error 4xx (เช่น HttpError, schema ไม่ผ่าน) ส่งข้อความกลับได้
  // error อื่น (เช่น SQL) ไม่ส่งรายละเอียดภายในกลับไปให้ client
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ message: err.message });
    req.log.error(err);
    return reply.code(500).send({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
  });

  app.addHook('onClose', async () => {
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

  await app.register(employeesRoutes, { prefix: '/employees' });
  await app.register(devicesRoutes, { prefix: '/devices' });
  await app.register(assignmentsRoutes, { prefix: '/assignments' });
  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.listen({ port: Number(process.env.PORT ?? 4000), host: '0.0.0.0' });
};

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
