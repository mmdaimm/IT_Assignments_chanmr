import Fastify, { FastifyError } from 'fastify';
import cors from '@fastify/cors';
import { pool } from './db';
import employeesRoutes from './routes/employees';
import devicesRoutes from './routes/devices';
import assignmentsRoutes from './routes/assignments';
import settingsRoutes from './routes/settings';


const app = Fastify({ logger: true });

const start = async () => {
  await app.register(cors, {
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
    // ค่าเริ่มต้นของ cors ไม่รวม PATCH/DELETE ต้องระบุเอง
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

    // ไม่ส่งข้อความ error ภายใน (เช่น SQL) กลับไปให้ client
  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err.statusCode && err.statusCode < 500) return reply.send(err);
    req.log.error(err);
    return reply.code(500).send({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
  });

  app.addHook('onClose', async () => {
    await pool.end();
  });

  app.get('/health', async (_req, reply) => {
    try {
      await pool.query('SELECT 1');
      return {status: 'ok', db: 'up'};
    } catch (err){
      app.log.error(err);
      return reply.code(503).send({status: 'error', db: 'down'});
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