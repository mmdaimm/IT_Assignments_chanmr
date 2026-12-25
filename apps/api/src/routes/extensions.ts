import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { dayThai, todayThai } from '../lib/date';
import { HttpError, badRequest, conflict, notFound } from '../lib/http';
import { notifyEmployee, notifyIT } from '../lib/notify';
import { createBody, date, ID_MAX, idParams, nullableText, text } from '../lib/schema';
import { requireReason, stripText } from '../lib/text';
import { withTransaction } from '../lib/sql';
import { applyDueChange } from './assignments';
import { assertOwnLocationOpen } from '../lib/location';

/* ========================================================================== */
/* พนักงานขอขยายเวลายืม (/extensions)                                           */
/* - ผู้ยืมขอได้เฉพาะการยืมของตัวเองที่ยังไม่คืน ขอได้ทีละ 1 คำขอต่อการยืม             */
/* - IT อนุมัติ = เปลี่ยนกำหนดคืน (เก็บในประวัติการเปลี่ยนกำหนดคืน) / ไม่อนุมัติ ต้องมีเหตุผล */
/* - ผู้ยืมยกเลิกคำขอที่ยังรออยู่ได้                                                    */
/* ========================================================================== */

/** ขยายได้ไกลสุดกี่วันจากวันนี้ (ตรงกับที่ IT เปลี่ยนเองได้) */
const MAX_EXTEND_DAYS = 365;

const SELECT_SQL = `
  SELECT x.id, x.assignment_id, x.employee_id, x.status, x.reason, x.review_note, x.reviewed_by_name,
         DATE_FORMAT(x.old_due, '%Y-%m-%d') AS old_due, DATE_FORMAT(x.new_due, '%Y-%m-%d') AS new_due,
         DATE_FORMAT(a.due_date, '%Y-%m-%d') AS current_due,
         DATE_FORMAT(x.reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
         DATE_FORMAT(x.created_at, '%Y-%m-%d %H:%i') AS created_at,
         e.employee_code, CONCAT(e.first_name, ' ', e.last_name) AS employee_name, e.department,
         d.device_type, d.asset_code, d.brand, d.model
    FROM due_extension_requests x
    JOIN device_assignments a ON a.id = x.assignment_id
    JOIN devices d ON d.id = a.device_id
    JOIN employees e ON e.id = x.employee_id
`;

const findExtension = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE x.id = ?`, [id]);
  return rows[0];
};

const deviceText = (r: RowDataPacket) => [r.device_type, r.asset_code].filter(Boolean).join(' ');

const extensionsRoutes: FastifyPluginAsync = async (app) => {
  // IT: ทุกคำขอ (กรอง ?status=) · คนอื่น: เฉพาะของตัวเอง
  app.get<{ Querystring: { status?: string } }>(
    '/',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { status: { type: 'string', enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] } },
        },
      },
    },
    async (req) => {
      const user = req.user;
      if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
      const where: string[] = [];
      const params: unknown[] = [];
      if (!canManage(user)) {
        where.push('x.employee_id = ?');
        params.push(user.id);
      }
      if (req.query.status) {
        where.push('x.status = ?');
        params.push(req.query.status);
      }
      const [rows] = await pool.query<RowDataPacket[]>(
        `${SELECT_SQL} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY x.id DESC LIMIT 200`,
        params,
      );
      return rows;
    },
  );

  // ผู้ยืมขอขยายเวลา
  app.post<{ Body: { assignment_id: number; new_due: string; reason: string } }>(
    '/',
    {
      config: { anyEmployee: true, rateLimit: { max: 20, windowSec: 600 } },
      schema: {
        body: createBody(
          {
            assignment_id: { type: 'integer', minimum: 1, maximum: ID_MAX },
            new_due: date,
            reason: text(255),
          },
          ['assignment_id', 'new_due', 'reason'],
        ),
      },
    },
    async (req, reply) => {
      const user = req.user;
      if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
      await assertOwnLocationOpen(user.id);
      const { assignment_id: assignmentId, new_due: newDue } = req.body;
      const reason = requireReason(req.body.reason);
      const id = await withTransaction(async (conn) => {
        // ล็อกการยืมไว้ กันส่งคำขอซ้อนกัน 2 แท็บ
        const [rows] = await conn.query<RowDataPacket[]>(
          `SELECT employee_id, returned_at, DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date
             FROM device_assignments WHERE id = ? FOR UPDATE`,
          [assignmentId],
        );
        const a = rows[0];
        // การยืมของคนอื่นตอบเหมือนไม่มี
        if (!a || a.employee_id !== user.id) throw notFound('ไม่พบรายการยืม');
        if (!a.due_date) throw conflict('รายการนี้ไม่ใช่การยืม จึงไม่มีกำหนดคืน');
        if (a.returned_at) throw conflict('อุปกรณ์นี้คืนแล้ว');
        if (newDue <= a.due_date) throw badRequest('วันที่ขอขยายต้องหลังกำหนดคืนเดิม');
        if (newDue < todayThai()) throw badRequest('วันที่ขอขยายต้องไม่ก่อนวันนี้');
        if (newDue > dayThai(MAX_EXTEND_DAYS)) throw badRequest('ขยายได้ไม่เกิน 1 ปีจากวันนี้');
        const [pending] = await conn.query<RowDataPacket[]>(
          "SELECT id FROM due_extension_requests WHERE assignment_id = ? AND status = 'PENDING' LIMIT 1",
          [assignmentId],
        );
        if (pending[0]) throw conflict('มีคำขอขยายเวลาของเครื่องนี้รอ IT อนุมัติอยู่แล้ว');
        const [res] = await conn.execute<ResultSetHeader>(
          `INSERT INTO due_extension_requests (assignment_id, employee_id, old_due, new_due, reason)
           VALUES (?, ?, ?, ?, ?)`,
          [assignmentId, user.id, a.due_date, newDue, reason],
        );
        return res.insertId;
      });
      const row = await findExtension(id);
      await notifyIT(
        {
          kind: 'EXTENSION_NEW',
          title: `${row.employee_name} ขอขยายเวลายืม ${deviceText(row)}`,
          body: `${row.old_due} → ${row.new_due} · ${reason}`,
          link: '/handle-request',
        },
        user.id,
      );
      return reply.code(201).send(row);
    },
  );

  // ผู้ยืมยกเลิกคำขอของตัวเองที่ยังรออยู่
  app.post<{ Params: { id: number } }>(
    '/:id/cancel',
    { config: { anyEmployee: true }, schema: { params: idParams } },
    async (req) => {
      const user = req.user;
      if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
      const [res] = await pool.execute<ResultSetHeader>(
        "UPDATE due_extension_requests SET status = 'CANCELLED' WHERE id = ? AND employee_id = ? AND status = 'PENDING'",
        [req.params.id, user.id],
      );
      if (res.affectedRows === 0) {
        const row = await findExtension(req.params.id);
        if (!row || row.employee_id !== user.id) throw notFound('ไม่พบคำขอขยายเวลา');
        throw conflict('คำขอนี้ถูกดำเนินการไปแล้ว');
      }
      return findExtension(req.params.id);
    },
  );

  // IT อนุมัติ (เปลี่ยนกำหนดคืน) หรือไม่อนุมัติ (ต้องมีเหตุผล) · ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.patch<{ Params: { id: number }; Body: { status: 'APPROVED' | 'REJECTED'; note?: string | null } }>(
    '/:id/review',
    {
      schema: {
        params: idParams,
        body: createBody(
          { status: { type: 'string', enum: ['APPROVED', 'REJECTED'] }, note: nullableText(255) },
          ['status'],
        ),
      },
    },
    async (req) => {
      const { id } = req.params;
      const { status } = req.body;
      const note = stripText(req.body.note ?? '') || null;
      if (status === 'REJECTED' && !note) throw badRequest('กรุณาระบุเหตุผล');
      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      await withTransaction(async (conn) => {
        const [rows] = await conn.query<RowDataPacket[]>(
          `SELECT assignment_id, status, reason, DATE_FORMAT(new_due, '%Y-%m-%d') AS new_due
             FROM due_extension_requests WHERE id = ? FOR UPDATE`,
          [id],
        );
        const x = rows[0];
        if (!x) throw notFound('ไม่พบคำขอขยายเวลา');
        if (x.status !== 'PENDING') throw conflict('คำขอนี้ถูกดำเนินการไปแล้ว');
        if (status === 'APPROVED') {
          // ระหว่างรอ IT อาจเลื่อนกำหนดคืนให้เองไปถึง/เลยวันที่ขอแล้ว: อนุมัติจะทำให้กำหนดคืนสั้นลง
          const [cur] = await conn.query<RowDataPacket[]>(
            "SELECT DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date FROM device_assignments WHERE id = ? FOR UPDATE",
            [x.assignment_id],
          );
          const due = cur[0]?.due_date as string | null | undefined;
          if (due && due >= x.new_due) {
            throw conflict(
              `กำหนดคืนตอนนี้คือ ${due} ซึ่งไม่ก่อนวันที่ขอขยาย (${x.new_due}) แล้ว ไม่ต้องอนุมัติ ให้กดไม่อนุมัติพร้อมแจ้งเหตุผลแทน`,
            );
          }
          // ตรวจและเก็บประวัติแบบเดียวกับที่ IT เปลี่ยนกำหนดคืนเอง
          await applyDueChange(conn, x.assignment_id, x.new_due, `ขยายเวลาตามคำขอ: ${x.reason}`, req.user);
        }
        await conn.execute(
          `UPDATE due_extension_requests
              SET status = ?, review_note = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()
            WHERE id = ?`,
          [status, note, req.user?.id ?? null, reviewer, id],
        );
      });
      const row = await findExtension(id);
      await notifyEmployee(row.employee_id, {
        kind: status === 'APPROVED' ? 'EXTENSION_APPROVED' : 'EXTENSION_REJECTED',
        title:
          status === 'APPROVED'
            ? `ขยายเวลายืม ${deviceText(row)} ถึง ${row.new_due} แล้ว`
            : `ไม่อนุมัติการขยายเวลายืม ${deviceText(row)}`,
        body: note,
        link: '/request',
      });
      return row;
    },
  );
};

export default extensionsRoutes;
