import type { FastifyPluginAsync } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { dayThai, todayThai } from '../lib/date';
import { locationClosedNotice, notifyEmployee } from '../lib/notify';
import { closedLocationOf } from '../lib/location';
import { HttpError } from '../lib/http';
import { createBody, ID_MAX } from '../lib/schema';

/* แจ้งเตือนในเว็บ (กระดิ่งมุมขวาบน) ของผู้ใช้ที่ log in อยู่เท่านั้น */

/** เตือนก่อนครบกำหนดคืนกี่วัน */
const DUE_SOON_DAYS = 3;

/**
 * สร้างแจ้งเตือนกำหนดคืนตอนผู้ใช้เปิดเว็บ (ไม่ต้องมีตัวตั้งเวลา) กันซ้ำด้วย dedupe_key
 * - ผู้ยืม: ใกล้ครบกำหนด (ภายใน 3 วัน) 1 ครั้ง และเกินกำหนด 1 ครั้ง ต่อกำหนดคืน 1 วัน
 * - IT: สรุปจำนวนเครื่องที่เกินกำหนดวันละ 1 ครั้ง
 */
const remindDue = async (userId: number, isIT: boolean) => {
  const today = todayThai();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.id, DATE_FORMAT(a.due_date, '%Y-%m-%d') AS due_date, d.device_type, d.asset_code
       FROM device_assignments a JOIN devices d ON d.id = a.device_id
      WHERE a.employee_id = ? AND a.returned_at IS NULL AND a.due_date IS NOT NULL AND a.due_date <= ?`,
    [userId, dayThai(DUE_SOON_DAYS)],
  );
  for (const r of rows) {
    const device = [r.device_type, r.asset_code].filter(Boolean).join(' ');
    const overdue = r.due_date < today;
    const days = Math.round((Date.parse(r.due_date) - Date.parse(today)) / 864e5);
    await notifyEmployee(userId, {
      kind: overdue ? 'OVERDUE' : 'DUE_SOON',
      title: overdue
        ? `${device} เกินกำหนดคืนแล้ว ${-days} วัน`
        : `${device} ครบกำหนดคืน${days === 0 ? 'วันนี้' : `ในอีก ${days} วัน`}`,
      body: overdue
        ? 'กรุณานำเครื่องมาคืนฝ่าย IT หรือขอขยายเวลา'
        : `กำหนดคืน ${r.due_date} ถ้ายังต้องใช้ ขอขยายเวลาได้ที่หน้าขออุปกรณ์`,
      link: '/request',
      dedupeKey: `${overdue ? 'overdue' : 'due'}:${r.id}:${r.due_date}`,
    });
  }
  if (!isIT) return;
  const [[over]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM device_assignments
      WHERE returned_at IS NULL AND due_date IS NOT NULL AND due_date < ?`,
    [today],
  );
  if (over.n > 0) {
    await notifyEmployee(userId, {
      kind: 'IT_OVERDUE',
      title: `มีเครื่องยืมเกินกำหนดคืน ${over.n} เครื่อง`,
      body: 'ดูรายการและติดตามคืนได้ที่หน้าจับคู่อุปกรณ์',
      link: '/pairing',
      dedupeKey: `it-overdue:${today}`,
    });
  }
};

const notificationsRoutes: FastifyPluginAsync = async (app) => {
  // แจ้งเตือนล่าสุด 30 รายการ + จำนวนที่ยังไม่อ่าน
  app.get('/', async (req) => {
    const user = req.user;
    if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
    await remindDue(user.id, canManage(user));
    // สถานที่ทำงานปิดโครงการแล้ว (เช่น ปิดตอนผู้ใช้ไม่ได้เปิดเว็บ หรือ IT แก้ข้อมูลเป็นสถานที่นั้น)
    const closed = await closedLocationOf(user.id);
    if (closed) await notifyEmployee(user.id, locationClosedNotice(closed));
    const [items] = await pool.query<RowDataPacket[]>(
      `SELECT id, kind, title, body, link, read_at IS NOT NULL AS is_read,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
         FROM notifications WHERE employee_id = ? ORDER BY id DESC LIMIT 30`,
      [user.id],
    );
    const [[count]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS n FROM notifications WHERE employee_id = ? AND read_at IS NULL',
      [user.id],
    );
    return {
      unread: Number(count.n),
      items: items.map((r) => ({ ...r, is_read: r.is_read === 1 })),
    };
  });

  // อ่านแล้ว: ระบุ ids หรือไม่ส่ง = อ่านทั้งหมด
  app.post<{ Body: { ids?: number[] } }>(
    '/read',
    {
      config: { anyEmployee: true },
      schema: {
        body: createBody(
          {
            ids: {
              type: 'array',
              items: { type: 'integer', minimum: 1, maximum: ID_MAX },
              maxItems: 100,
            },
          },
          [],
        ),
      },
    },
    async (req) => {
      const user = req.user;
      if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
      const ids = req.body.ids;
      if (ids && ids.length === 0) return { ok: true };
      await pool.query(
        `UPDATE notifications SET read_at = NOW()
          WHERE employee_id = ? AND read_at IS NULL${ids ? ' AND id IN (?)' : ''}`,
        ids ? [user.id, ids] : [user.id],
      );
      return { ok: true };
    },
  );
};

export default notificationsRoutes;
