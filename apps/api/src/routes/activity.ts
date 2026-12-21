import type { FastifyPluginAsync } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { HttpError, badRequest } from '../lib/http';
import { date } from '../lib/schema';
import { count } from '../lib/sql';

/* ========================================================================== */
/* ดูบันทึกการใช้งานระบบ (activity_logs) เฉพาะแผนก IT                             */
/* log มีได้เป็นแสนแถว (เก็บ 365 วัน) จึงกรอง/แบ่งหน้าที่ DB ไม่ส่งทั้งหมดมาที่หน้าเว็บ */
/* ========================================================================== */

const ACTIONS = ['LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'VIEW'] as const;

/** export ไฟล์ Excel ได้สูงสุดเท่านี้แถวต่อครั้ง (กันไฟล์ใหญ่จนหน้าเว็บค้าง) */
export const ACTIVITY_EXPORT_MAX = 20000;

type Query = {
  q?: string;
  action?: (typeof ACTIONS)[number];
  from?: string;
  to?: string;
  failed?: boolean;
  page?: number;
  page_size?: number;
  all?: boolean;
};

const activityRoutes: FastifyPluginAsync = async (app) => {
  // GET ปกติทุกแผนกดูได้ แต่ log มี IP/อุปกรณ์ของทุกคน จึงจำกัดเฉพาะ IT
  app.addHook('onRequest', async (req) => {
    if (!canManage(req.user)) throw new HttpError(403, 'เฉพาะแผนก IT เท่านั้นที่ดูบันทึกการใช้งานได้');
  });

  app.get<{ Querystring: Query }>(
    '/',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: {
            q: { type: 'string', maxLength: 100 },
            action: { type: 'string', enum: ACTIONS },
            from: date,
            to: date,
            failed: { type: 'boolean' },
            // เพดานกัน offset ใหญ่เกินที่ MySQL รับได้ (error 500)
            page: { type: 'integer', minimum: 1, maximum: 1_000_000, default: 1 },
            page_size: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
            // true = ทุกแถวที่ตรงเงื่อนไข (ใช้ export) ไม่เกิน ACTIVITY_EXPORT_MAX
            all: { type: 'boolean' },
          },
        },
      },
    },
    async (req) => {
      const { q, action, from, to, failed, all } = req.query;
      const page = req.query.page ?? 1;
      const pageSize = req.query.page_size ?? 50;
      if (from && to && to < from) throw badRequest('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่มต้น');

      const where: string[] = [];
      const params: (string | number)[] = [];
      if (q?.trim()) {
        where.push('(employee_code LIKE ? OR employee_name LIKE ? OR description LIKE ? OR ip LIKE ?)');
        // escape ตัวอักษรพิเศษของ LIKE ให้ค้นหาตามตัวอักษรจริง
        const like = `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`;
        params.push(like, like, like, like);
      }
      if (action) {
        where.push('action = ?');
        params.push(action);
      }
      if (from) {
        where.push('created_at >= ?');
        params.push(from);
      }
      if (to) {
        // ถึงสิ้นวันที่เลือก
        where.push('created_at < DATE_ADD(?, INTERVAL 1 DAY)');
        params.push(to);
      }
      if (failed !== undefined) where.push(failed ? 'status_code >= 400' : '(status_code IS NULL OR status_code < 400)');
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const total = await count(`SELECT COUNT(*) AS n FROM activity_logs ${whereSql}`, params);
      const limit = all ? ACTIVITY_EXPORT_MAX : pageSize;
      const offset = all ? 0 : (page - 1) * pageSize;
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT id, employee_id, employee_code, employee_name, action, description,
                method, path, status_code, ip, user_agent,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
           FROM activity_logs
           ${whereSql}
          ORDER BY id DESC
          LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      );
      return { rows, total, page: all ? 1 : page, page_size: limit, truncated: all === true && total > limit };
    },
  );
};

export default activityRoutes;
