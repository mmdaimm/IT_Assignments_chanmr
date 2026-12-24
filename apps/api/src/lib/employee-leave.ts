import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { SessionUser } from './auth';
import { notifyRequestOwner } from './notify';
import { ANY_PAIRED_SQL } from './request-sql';

/* ========================================================================== */
/* งานที่ค้างอยู่ของพนักงานที่ลาออก / คน IT ที่ย้ายออกจากแผนก IT                       */
/* เรียกใน transaction เดียวกับการแก้ข้อมูลพนักงาน                                      */
/* ========================================================================== */

const LEAVE_NOTE = 'ยกเลิกอัตโนมัติ: พนักงานลาออก';
const RECIPIENT_LEFT_NOTE = 'ยกเลิกอัตโนมัติ: ผู้รับโอนลาออก';

/**
 * พนักงานลาออก: ยกเลิกใบขอและคำขอขยายเวลาที่ยังไม่จบ (IT บันทึกคืนเครื่องที่ถืออยู่เองได้โดยไม่ต้องมีใบขอคืน)
 * - ใบของตัวเองที่รอดำเนินการ ยกเว้นใบแจ้งซ่อมที่ IT รับเครื่องไปซ่อมแล้ว (ให้ IT ซ่อมให้จบก่อน)
 * - ใบเบิก/ยืมที่อนุมัติแล้วแต่ยังไม่จับคู่สักเครื่อง (ปล่อยเครื่องที่จองไว้กลับคลัง)
 * - ใบโอนย้ายที่คนนี้เป็นผู้รับและยังรอดำเนินการ (แจ้งผู้โอน)
 * - คำขอขยายเวลายืมที่ยังรอ
 * คืน id ของใบโอนย้ายที่ต้องแจ้งผู้โอน (แจ้งหลัง transaction สำเร็จ)
 */
export async function cancelOpenWork(conn: PoolConnection, employeeId: number, actor: SessionUser | null) {
  const actorId = actor?.id ?? null;
  const actorName = actor ? `${actor.first_name} ${actor.last_name}` : null;
  const cancel = `status = 'CANCELLED', cancelled_at = NOW(), review_note = ?,
                  reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()`;

  await conn.execute(
    `UPDATE device_requests SET ${cancel}
      WHERE employee_id = ? AND status = 'PENDING'
        AND NOT (request_type = 'REPAIR' AND repair_accepted_at IS NOT NULL)`,
    [LEAVE_NOTE, actorId, actorName, employeeId],
  );
  await conn.execute(
    `UPDATE device_requests SET ${cancel}
      WHERE employee_id = ? AND status = 'APPROVED' AND receipt_device_id IS NOT NULL
        AND request_type NOT IN ('UPGRADE', 'RETURN', 'REPAIR', 'TRANSFER')
        AND NOT ${ANY_PAIRED_SQL}`,
    [LEAVE_NOTE, actorId, actorName, employeeId],
  );

  const [transfers] = await conn.query<RowDataPacket[]>(
    `SELECT id FROM device_requests
      WHERE request_type = 'TRANSFER' AND transfer_to_id = ? AND status = 'PENDING' FOR UPDATE`,
    [employeeId],
  );
  const transferIds = transfers.map((r) => Number(r.id));
  if (transferIds.length > 0) {
    await conn.query(`UPDATE device_requests SET ${cancel} WHERE id IN (?)`, [
      RECIPIENT_LEFT_NOTE,
      actorId,
      actorName,
      transferIds,
    ]);
  }

  await conn.execute(
    `UPDATE due_extension_requests
        SET status = 'CANCELLED', review_note = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()
      WHERE employee_id = ? AND status = 'PENDING'`,
    [LEAVE_NOTE, actorId, actorName, employeeId],
  );
  return transferIds;
}

/** แจ้งผู้โอนว่าใบโอนย้ายถูกยกเลิกเพราะผู้รับลาออก */
export const notifyTransfersCancelled = (ids: number[], actorId: number | null | undefined) =>
  Promise.all(
    ids.map((id) =>
      notifyRequestOwner(id, actorId, (r) => ({
        kind: 'REVOKED',
        title: `${r.doc}ถูกยกเลิก เนื่องจากผู้รับโอนลาออกแล้ว`,
        body: r.request_no,
      })),
    ),
  );

/**
 * คน IT ลาออกหรือย้ายออกจากแผนก IT: ใบที่เขาออกไว้และผู้ขอยังไม่ได้อัปโหลดใบที่เซ็น
 * ให้ IT ที่ทำรายการนี้รับต่อ (ชื่อเจ้าหน้าที่ IT ผู้ส่งมอบในใบเปลี่ยนเป็นคนใหม่)
 * ใบที่เซ็นแล้วคงชื่อเดิม เพราะกระดาษเซ็นไปแล้ว · ใบที่ไม่มีผู้ออกเจาะจง IT คนไหนก็ทำต่อได้อยู่แล้ว
 */
export async function handOverIssuedRequests(
  conn: PoolConnection,
  employeeId: number,
  actor: SessionUser | null,
) {
  if (!actor || actor.id === employeeId) return 0;
  const [res] = await conn.execute<ResultSetHeader>(
    `UPDATE device_requests SET issued_by = ?, issued_by_name = ?
      WHERE issued_by = ? AND status = 'PENDING' AND signed_file IS NULL`,
    [actor.id, `${actor.first_name} ${actor.last_name}`, employeeId],
  );
  return res.affectedRows;
}
