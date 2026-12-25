import { randomBytes, randomInt } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { decryptFile, decryptRow, encryptFile } from '../lib/crypto';
import { todayThai } from '../lib/date';
import { docName } from '../lib/request-doc';
import { requireReason, stripText } from '../lib/text';
import { DB_ERR, HttpError, badRequest, conflict, notFound } from '../lib/http';
import { ID_MAX, createBody, idParams, nullableDate, nullableText, text } from '../lib/schema';
import { ANY_PAIRED_SQL, PAIRED_SQL, REQUEST_DEVICE_SQL, devicePairedSql } from '../lib/request-sql';
import { notifyEmployee, notifyIT, notifyRequestOwner } from '../lib/notify';
import { insertRow, withTransaction } from '../lib/sql';
import {
  REQUEST_UPLOAD_DIR,
  SIGNED_DOC_EXT,
  SIGNED_DOC_MAX_BYTES,
  looksLikeSignedDoc,
} from '../lib/uploads';
import { assertReturnedAt } from './assignments';
import { assertOwnLocationOpen } from '../lib/location';
import { stripImageMetadata } from '../lib/image-meta';
import { assertKnownDeviceType } from './devices';

/* ========================================================================== */
/* ใบเบิก/อัพเกรดคอมพิวเตอร์และอุปกรณ์ (ตามแบบฟอร์มจริงของบริษัท)                          */
/* - พนักงานทุกแผนกส่งใบขอของตัวเองได้ (config.anyEmployee) ผู้ขอคือคนที่ log in อยู่        */
/* - แผนก IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะใบของตัวเอง                                     */
/* - ขั้นตอน: ผู้ขอส่งคำขอ → IT หาอุปกรณ์และออกใบเบิก (PATCH /:id/issue)                    */
/*   → ผู้ขอพิมพ์ใบเบิกไปเซ็น → อัปโหลดใบที่เซ็น (POST /:id/signed)                         */
/*   → IT พิมพ์ใบไปเซ็นส่งมอบ แล้วอนุมัติ (PATCH /:id/review) → ไปรอที่หน้าจับคู่            */
/* - ใบเบิกแบบใหม่รวมส่วนรับมอบแล้ว ไม่มีใบรับแยก                                         */
/* - ใบที่อนุมัติก่อนมีขั้นตอนออกใบ (issued_at = NULL) ยังใช้ใบรับแบบเดิม (POST /:id/receipt)  */
/* - ผู้ขอยกเลิกเองได้ (POST /:id/cancel) ตอนที่ยังรออนุมัติ                                  */
/* - IT ยกเลิกใบเบิก/ยืมที่อนุมัติแล้วแต่ยังไม่จับคู่ได้ ต้องมีเหตุผล (PATCH /:id/revoke)            */
/* - ใบเก่าที่อนุมัติแล้วแต่เอกสารที่เซ็นไม่ครบ IT ปิดใบได้ ต้องมีเหตุผล (PATCH /:id/waive-docs)     */
/* - ประเภทคำขอ: เบิก อัพเกรด ยืม คืน โอนย้าย · จำนวน/วันที่ต้องการใช้งานไม่บังคับ                */
/* - ขออัพเกรด: ผู้ขอเลือกอุปกรณ์ที่ตัวเองถืออยู่ (upgrade_device_id) ประเภทอุปกรณ์ใช้ของเครื่องนั้น  */
/*   หรือกรอกเอง (ประเภท/ชื่อ/S/N ไม่บังคับ ว่าง = เขียนเองในใบ) กรณีอุปกรณ์นอกหรือไม่ได้ลงทะเบียน  */
/*   IT กรอกรายละเอียดการรับมอบเอง (ไม่เลือกอุปกรณ์จากคลัง ไม่ต้องจับคู่ใหม่)                  */
/*   ตอนอนุมัติ IT แก้สเปคเครื่องได้ (device_specs) ระบบอัปเดต devices และเก็บค่าก่อน/หลัง       */
/*   ลง device_upgrades (ดูประวัติได้ที่ GET /devices/:id/upgrades)                          */
/* - ขอยืม: เหมือนใบเบิก แต่ต้องมีกำหนดคืน (return_due) ไม่จำกัดระยะยืม                         */
/*   อนุมัติแล้วไปรอที่หน้าจับคู่ การจับคู่เก็บ request_id + due_date (ดู routes/assignments.ts)   */
/* - ขอคืน: ผู้ขอเลือกอุปกรณ์ที่ตัวเองถืออยู่ (เก็บใน upgrade_device_id เหมือนใบอัพเกรด)           */
/*   ใบผูกกับการจับคู่ที่ถืออยู่ตอนส่ง (return_assignment_id) 1 การจับคู่มีใบคืนที่ยังไม่จบได้ใบเดียว */
/*   IT ออกใบคืน: S/N, CODE, ผลการรับมอบ (receipt_result), อุปกรณ์เสริมที่ได้รับคืน, รายละเอียด   */
/*   อนุมัติแล้วไม่ปิดการจับคู่ให้อัตโนมัติ ไปรอที่หน้าจับคู่ให้ IT กดบันทึกคืนเอง                   */
/*   (IT บันทึกคืนที่หน้ารายการจับคู่ได้เสมอแม้ไม่มีใบขอคืน)                                       */
/*   หรือติ๊ก "บันทึกรับคืนเลย" ตอนอนุมัติ (return_now) และเปลี่ยนเครื่องเป็นส่งซ่อม (mark_repair)    */
/* - ไฟล์ที่ผู้ขออัปโหลดผิด IT ขอให้อัปโหลดใหม่ได้ (PATCH /:id/request-reupload) ใบเดิม เลขเดิม       */
/* - กำหนดคืนใช้กับคำขอยืมเท่านั้น (ประเภทอื่นบันทึกเป็น null)                                 */
/* - ขอโอนย้าย: ผู้ถือ (A) หรือ IT (ออกแทน POST /transfer-on-behalf) เลือกเครื่องที่ A ถืออยู่        */
/*   (ได้หลายเครื่อง ไม่รวมเครื่องยืม) และผู้รับ (B) ที่ยังทำงานอยู่ เครื่องเก็บใน device_request_items */
/*   IT ออกใบ → A, B, IT เซ็นบนกระดาษ → A หรือ IT อัปโหลดใบที่เซ็น → IT อนุมัติ                   */
/*   อนุมัติ = ปิดการถือครองของ A และจับคู่ให้ B วันนี้ทันที (ไม่ผ่านคลัง ไม่ต้องจับคู่ที่หน้าจับคู่)    */
/* ========================================================================== */

/**
 * IT ทำขั้นตอนสุดท้ายของใบเสร็จแล้ว = เปลี่ยนไฟล์ที่เซ็นไม่ได้อีก
 * - เบิก/ยืมที่เลือกเครื่องจากคลัง: จับคู่แล้ว · คืน: บันทึกคืนแล้ว
 * - ใบที่ไม่มีขั้นตอนจับคู่ (อัพเกรด หรือไม่ได้เลือกเครื่องจากคลัง): อนุมัติแล้ว
 */
const DOCS_LOCKED_SQL = `(device_requests.status = 'APPROVED' AND CASE
  WHEN device_requests.request_type = 'RETURN' THEN NOT EXISTS (
    SELECT 1 FROM device_assignments a
     WHERE a.id = device_requests.return_assignment_id AND a.returned_at IS NULL)
  WHEN device_requests.request_type <> 'UPGRADE' AND device_requests.receipt_device_id IS NOT NULL
    THEN ${PAIRED_SQL}
  ELSE TRUE END)`;

/**
 * เปลี่ยนไฟล์ที่เซ็นแล้วไม่ได้อีก: เหมือน DOCS_LOCKED_SQL แต่ใบเบิก/ยืมล็อกทันทีที่จับคู่เครื่องแรก
 * (ใบหลายเครื่องที่จับคู่ไม่ครบยังไม่นับว่าเสร็จ แต่ไฟล์ต้องไม่ถูกเปลี่ยนหลังส่งมอบเครื่องไปแล้ว)
 */
const FILE_LOCKED_SQL = `(device_requests.status = 'APPROVED' AND CASE
  WHEN device_requests.request_type = 'RETURN' THEN NOT EXISTS (
    SELECT 1 FROM device_assignments a
     WHERE a.id = device_requests.return_assignment_id AND a.returned_at IS NULL)
  WHEN device_requests.request_type <> 'UPGRADE' AND device_requests.receipt_device_id IS NOT NULL
    THEN ${ANY_PAIRED_SQL}
  ELSE TRUE END)`;

const SELECT_SQL = `
  SELECT id, request_no, employee_id, requester_name, employee_code, department, position,
         location, phone, email, request_type, device_type, upgrade_device_id,
         upgrade_device_name, upgrade_device_serial, return_assignment_id,
         transfer_to_id, transfer_to_name, transfer_to_code, transfer_to_department,
         CASE
           WHEN upgrade_device_id IS NOT NULL THEN
             (SELECT JSON_OBJECT('id', d.id, 'device_type', d.device_type, 'device_name', d.device_name,
                                 'brand', d.brand, 'model', d.model, 'serial_number', d.serial_number,
                                 'teamview_id', d.teamview_id, 'cpu', d.cpu, 'vga', d.vga,
                                 'ram', d.ram, 'hdd', d.hdd, 'monitor', d.monitor)
                FROM devices d WHERE d.id = device_requests.upgrade_device_id)
           WHEN upgrade_device_name IS NOT NULL OR upgrade_device_serial IS NOT NULL THEN
             JSON_OBJECT('id', NULL, 'device_type', device_type, 'device_name', upgrade_device_name,
                         'brand', NULL, 'model', NULL, 'serial_number', upgrade_device_serial,
                         'teamview_id', NULL, 'cpu', NULL, 'vga', NULL, 'ram', NULL, 'hdd', NULL,
                         'monitor', NULL)
         END AS upgrade_device,
         quantity,
         DATE_FORMAT(needed_date, '%Y-%m-%d') AS needed_date,
         DATE_FORMAT(return_due, '%Y-%m-%d') AS return_due,
         details, programs, status,
         DATE_FORMAT(cancelled_at, '%Y-%m-%d %H:%i') AS cancelled_at,
         signed_file IS NOT NULL AS has_signed,
         DATE_FORMAT(signed_uploaded_at, '%Y-%m-%d %H:%i') AS signed_uploaded_at,
         reviewed_by_name, review_note, issued_by_name,
         DATE_FORMAT(issued_at, '%Y-%m-%d %H:%i') AS issued_at,
         DATE_FORMAT(reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
         receipt_device_id, receipt_device_name, receipt_brand, receipt_model, receipt_serial, receipt_code,
         receipt_spec, receipt_accessories, receipt_result, receipt_upgrade_items,
         (SELECT JSON_ARRAYAGG(JSON_OBJECT('item_no', i.item_no, 'device_id', i.device_id,
                                           'device_name', i.device_name, 'brand', i.brand, 'model', i.model,
                                           'serial', i.serial, 'code', i.code, 'spec', i.spec))
            FROM device_request_items i
           WHERE i.request_id = device_requests.id AND device_requests.request_type <> 'TRANSFER') AS receipt_items,
         (SELECT JSON_ARRAYAGG(JSON_OBJECT('item_no', i.item_no, 'device_id', i.device_id,
                                           'device_name', i.device_name, 'brand', i.brand, 'model', i.model,
                                           'serial', i.serial, 'code', i.code, 'spec', i.spec))
            FROM device_request_items i
           WHERE i.request_id = device_requests.id AND device_requests.request_type = 'TRANSFER') AS transfer_items,
         receipt_file IS NOT NULL AS has_receipt,
         ${DOCS_LOCKED_SQL} AS docs_locked,
         ${FILE_LOCKED_SQL} AS file_locked,
         docs_waived_by_name, docs_waived_note,
         reupload_note, reupload_by_name, DATE_FORMAT(reupload_at, '%Y-%m-%d %H:%i') AS reupload_at,
         repair_accepted_by_name, DATE_FORMAT(repair_accepted_at, '%Y-%m-%d %H:%i') AS repair_accepted_at,
         on_behalf_by_name,
         -- IT อนุมัติใบของตัวเอง (ทำได้ แต่ติดป้ายไว้ให้ตรวจย้อนหลัง)
         (status = 'APPROVED' AND reviewed_by = employee_id) AS self_approved,
         -- IT อนุมัติใบโอนย้ายที่ตัวเองเป็นผู้รับ (ทำได้ แต่ติดป้ายไว้ให้ตรวจย้อนหลัง)
         (status = 'APPROVED' AND request_type = 'TRANSFER' AND reviewed_by = transfer_to_id) AS recipient_approved,
         DATE_FORMAT(docs_waived_at, '%Y-%m-%d %H:%i') AS docs_waived_at,
         (SELECT DATE_FORMAT(a.returned_at, '%Y-%m-%d') FROM device_assignments a
           WHERE a.id = device_requests.return_assignment_id) AS return_recorded_at,
         DATE_FORMAT(receipt_uploaded_at, '%Y-%m-%d %H:%i') AS receipt_uploaded_at,
         DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
  FROM device_requests
`;

const REQUEST_TYPES = ['WITHDRAW', 'UPGRADE', 'BORROW', 'RETURN', 'TRANSFER', 'REPAIR'] as const;

/** ช่องสเปคที่แก้ได้ตอนอนุมัติใบอัพเกรด (ตรงกับคอลัมน์ใน devices และ ENUM ของ device_upgrades.field) */
export const SPEC_FIELDS = ['cpu', 'vga', 'ram', 'hdd', 'monitor'] as const;
type SpecField = (typeof SPEC_FIELDS)[number];

/**
 * ประเภทที่ยังไม่เปิดให้ส่งคำขอใหม่ (หน้าเว็บปิดช่องไว้ด้วย) ใบเก่าที่มีอยู่แล้วยังทำงานต่อได้ตามปกติ
 * เปิดใช้: เอาออกจากรายการนี้ และลบ disabled ใน apps/web/features/requests/request-form.tsx
 */
const DISABLED_REQUEST_TYPES: readonly (typeof REQUEST_TYPES)[number][] = [];

/** ประเภทที่ขอได้หลายเครื่องในใบเดียว (IT เลือกเครื่องจากคลังให้ครบตามจำนวนตอนออกใบ) */
const MULTI_DEVICE_TYPES: readonly string[] = ['WITHDRAW', 'BORROW'];

/**
 * เพดานจำนวนเครื่องต่อใบ กันค่าผิดปกติเท่านั้น (ไม่แสดงในหน้าเว็บ ผู้ใช้ขอได้ตามจริง)
 * เครื่องเกินช่องในเอกสาร หน้าเว็บพิมพ์เป็นรายการแนบท้ายเพิ่มหน้า
 */
export const MAX_QUANTITY = 1000;

/** ประเภทที่ผู้ขอเลือกอุปกรณ์ที่ตัวเองถืออยู่ (upgrade_device_id) */
const HELD_DEVICE_TYPES: readonly string[] = ['UPGRADE', 'RETURN', 'REPAIR'];

/** ผลการรับมอบในใบ (ช่อง ครบถ้วน/ไม่ครบ/พบปัญหา) */
const RECEIPT_RESULTS = ['COMPLETE', 'INCOMPLETE', 'PROBLEM'] as const;

// details/programs ยาวสุด 200 ตัว ให้พอดีช่องในเอกสาร A4 (ตรงกับ REQUEST_TEXT_MAX ของหน้าเว็บ)
const bodyProps = {
  // ตำแหน่งของผู้ขอ (ไม่บังคับ ตาราง employees ไม่มีตำแหน่ง ผู้ขอกรอกเองในใบ ว่าง = เขียนเองในเอกสาร)
  position: nullableText(100),
  // ช่อง "ประเภทคำขอ" ในใบ
  request_type: { type: 'string', enum: REQUEST_TYPES },
  // ไม่กรอก = ช่องในใบเว้นว่าง
  quantity: { type: ['integer', 'null'], minimum: 1, maximum: MAX_QUANTITY },
  needed_date: nullableDate,
  // กำหนดคืน: เฉพาะคำขอยืม
  return_due: nullableDate,
  // ประเภทอุปกรณ์ที่ขอเบิก ค่าที่ใช้ได้ตรวจกับตาราง setting_options ใน assertKnownDeviceType
  // (ขออัพเกรด: เลือกจากรายการ = ใช้ประเภทของเครื่องนั้น, กรอกเอง = ไม่บังคับ ส่งค่าว่างได้)
  device_type: { type: 'string', maxLength: 100 },
  // ขออัพเกรด: อุปกรณ์ที่ผู้ขอถืออยู่ (ต้องจับคู่กับผู้ขออยู่ ณ ตอนส่ง)
  upgrade_device_id: { type: ['integer', 'null'], minimum: 1, maximum: ID_MAX },
  // ขออัพเกรดอุปกรณ์ที่ไม่มีในรายชื่ออุปกรณ์ (อุปกรณ์นอก/ตกหล่นจากการลงทะเบียน): ผู้ขอกรอกเอง
  // ใช้คู่กับ device_type ที่ผู้ขอเลือก (ไม่บังคับทั้งหมด ช่องว่าง = เขียนเองในใบ)
  upgrade_device_name: nullableText(150),
  upgrade_device_serial: nullableText(100),
  details: nullableText(200),
  programs: nullableText(200),
  // ช่องข้อมูลผู้ขอที่ต้องการเว้นว่างในใบ (ผู้ขอเขียนเองด้วยมือ) ค่าอื่นยังดึงจาก DB เสมอ
  blank_fields: {
    type: 'array',
    items: { type: 'string', enum: ['department', 'location', 'phone'] },
    uniqueItems: true,
    maxItems: 3,
  },
} as const;

type BlankableField = 'department' | 'location' | 'phone';

/** ใบโอนย้าย: ผู้รับโอน + เครื่องที่ผู้โอนถืออยู่ (ไม่ใช่คอลัมน์ตรง ๆ ระบบเติมข้อมูลจาก DB เอง) */
const transferProps = {
  transfer_to_id: { type: ['integer', 'null'], minimum: 1, maximum: ID_MAX },
  transfer_device_ids: {
    type: 'array',
    minItems: 1,
    maxItems: MAX_QUANTITY,
    uniqueItems: true,
    items: { type: 'integer', minimum: 1, maximum: ID_MAX },
  },
} as const;

type RequestBody = {
  blank_fields?: BlankableField[];
  position?: string | null;
  request_type: (typeof REQUEST_TYPES)[number];
  device_type?: string;
  upgrade_device_id?: number | null;
  upgrade_device_name?: string | null;
  upgrade_device_serial?: string | null;
  quantity?: number | null;
  needed_date?: string | null;
  return_due?: string | null;
  details?: string | null;
  programs?: string | null;
  transfer_to_id?: number | null;
  transfer_device_ids?: number[];
};

const COLUMNS = [
  'request_no',
  'employee_id',
  'requester_name',
  'employee_code',
  'department',
  'location',
  'phone',
  'email',
  // blank_fields เป็นตัวเลือกของฟอร์ม ไม่ใช่คอลัมน์ในตาราง
  ...Object.keys(bodyProps).filter((k) => k !== 'blank_fields'),
  // ขอคืน: ระบบหาเอง ไม่รับจาก client
  'return_assignment_id',
];

/** คอลัมน์ของใบโอนย้าย (ข้อมูลผู้รับโอนดึงจาก DB) และใบที่ IT ออกแทน */
const TRANSFER_COLUMNS = [
  ...COLUMNS,
  'transfer_to_id',
  'transfer_to_name',
  'transfer_to_code',
  'transfer_to_department',
  'on_behalf_by',
  'on_behalf_by_name',
];

/**
 * เก็บข้อมูลเครื่อง ณ ตอนนี้ลง device_request_items (พารามิเตอร์: request_id, item_no, device_id)
 * สเปคแบบเดียวกับที่หน้าเว็บเติมให้เครื่องแรกของใบเบิก (CPU, การ์ดจอ, RAM, ดิสก์)
 */
const INSERT_ITEM_SQL = `INSERT INTO device_request_items (request_id, item_no, device_id, device_name, brand, model, serial, code, spec)
  SELECT ?, ?, id, LEFT(COALESCE(device_name, NULLIF(TRIM(CONCAT_WS(' ', brand, model)), ''), device_type), 150),
         brand, model, serial_number, asset_code,
         LEFT(NULLIF(CONCAT_WS(', ', NULLIF(TRIM(cpu), ''), NULLIF(TRIM(vga), ''),
                               NULLIF(TRIM(ram), ''), NULLIF(TRIM(hdd), '')), ''), 255)
    FROM devices WHERE id = ?`;

/** รายละเอียดใบรับที่ IT กรอกตอนอนุมัติ (ความยาวตรงกับคอลัมน์ใน DB และช่องในเอกสาร) */
const receiptProps = {
  receipt_device_name: nullableText(150),
  receipt_brand: nullableText(100),
  receipt_model: nullableText(100),
  receipt_serial: nullableText(100),
  receipt_code: nullableText(100),
  receipt_spec: nullableText(255),
  receipt_upgrade_items: nullableText(300),
} as const;
type ReceiptKey = keyof typeof receiptProps;
const RECEIPT_KEYS = Object.keys(receiptProps) as ReceiptKey[];

/**
 * อุปกรณ์ที่เลือกใส่ใบรับต้องมีอยู่ สถานะใช้งานได้ ไม่ได้ถูกจับคู่กับใครอยู่ และไม่ถูกใบอื่นจองไว้
 * ใบที่จอง = ใบที่อนุมัติแล้วรอจับคู่ และ (ตอนออกใบ: includePending) ใบที่ออกแล้วรออนุมัติ
 * ตอนอนุมัติไม่นับใบที่รออนุมัติ ไม่งั้นใบเก่าที่เลือกเครื่องซ้ำกันไว้จะกันกันเองจนอนุมัติไม่ได้เลย
 * ผู้ขอที่ลาออกแล้วจับคู่ไม่ได้ ใบที่อนุมัติแล้วของคนนั้นจึงไม่นับว่าจอง
 * ต้องเรียกใน transaction: ล็อกแถวอุปกรณ์ก่อน กัน IT 2 คนเลือกเครื่องเดียวกันพร้อมกัน
 */
const assertDeviceFree = async (
  conn: PoolConnection,
  deviceId: number,
  requestId: number,
  includePending: boolean,
) => {
  await conn.query('SELECT id FROM devices WHERE id = ? FOR UPDATE', [deviceId]);
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT d.status,
            EXISTS (SELECT 1 FROM device_assignments a
                    WHERE a.device_id = d.id AND a.returned_at IS NULL) AS in_use
     FROM devices d WHERE d.id = ?`,
    [deviceId],
  );
  const d = rows[0];
  if (!d) throw badRequest('ไม่พบอุปกรณ์ที่เลือก');
  if (d.status !== 'AVAILABLE') throw badRequest('อุปกรณ์ที่เลือกอยู่ระหว่างซ่อมหรือปลดระวางแล้ว');
  if (d.in_use) throw badRequest('อุปกรณ์ที่เลือกถูกจับคู่กับพนักงานหรือไซต์งานอยู่ กรุณาเลือกตัวอื่น');

  const [reserved] = await conn.query<RowDataPacket[]>(
    `SELECT device_requests.request_no
       FROM ${REQUEST_DEVICE_SQL} x
       JOIN device_requests ON device_requests.id = x.request_id
       JOIN employees e ON e.id = device_requests.employee_id
      WHERE device_requests.id <> ?
        AND ((device_requests.status = 'APPROVED' AND e.status = 'ACTIVE'
              AND NOT ${devicePairedSql('x.device_id')})
             ${includePending ? "OR device_requests.status = 'PENDING'" : ''})
      ORDER BY device_requests.id LIMIT 1`,
    [deviceId, deviceId, requestId],
  );
  if (reserved[0]) {
    throw conflict(`อุปกรณ์นี้ถูกเลือกไว้ในใบ ${reserved[0].request_no} แล้ว กรุณาเลือกตัวอื่น`);
  }
};

/**
 * ใบขอคืนที่ยังไม่จบของการจับคู่นี้ (รออนุมัติ หรืออนุมัติแล้วแต่การจับคู่ยังไม่ถูกบันทึกคืน)
 * ใช้กันส่งใบคืนซ้ำ (การจับคู่ที่ส่งมาต้องยังไม่คืนอยู่แล้ว)
 */
const openReturnRequest = async (conn: PoolConnection, assignmentId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT request_no, status FROM device_requests
      WHERE request_type = 'RETURN' AND return_assignment_id = ? AND status IN ('PENDING', 'APPROVED')
      ORDER BY id LIMIT 1`,
    [assignmentId],
  );
  return rows[0] as { request_no: string; status: 'PENDING' | 'APPROVED' } | undefined;
};

/** ใบขออัพเกรดเครื่องนี้ของผู้ขอที่ยังรออนุมัติ (ใช้กันขอคืนเครื่องที่กำลังขออัพเกรด) */
const openUpgradeRequest = async (conn: PoolConnection, deviceId: number, employeeId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT request_no FROM device_requests
      WHERE request_type = 'UPGRADE' AND upgrade_device_id = ? AND employee_id = ? AND status = 'PENDING'
      ORDER BY id LIMIT 1`,
    [deviceId, employeeId],
  );
  return rows[0]?.request_no as string | undefined;
};

/**
 * ใบอัพเกรด/คืน: เครื่องต้องอยู่กับผู้ขอ และไม่มีใบอื่นของเครื่องนี้ค้างอยู่
 * ล็อกแถวอุปกรณ์ก่อนอ่าน ส่งใบของเครื่องเดียวกันพร้อมกัน (เช่น เปิด 2 แท็บ) จะผ่านใบเดียว
 */
const lockHeldDevice = async (
  conn: PoolConnection,
  deviceId: number,
  employeeId: number,
  requestType: string,
  notHeldMsg = 'อุปกรณ์ที่เลือกไม่ได้อยู่ในความดูแลของคุณ',
) => {
  await conn.query('SELECT id FROM devices WHERE id = ? FOR UPDATE', [deviceId]);
  const [own] = await conn.query<RowDataPacket[]>(
    `SELECT a.id AS assignment_id, d.device_type
       FROM device_assignments a JOIN devices d ON d.id = a.device_id
      WHERE a.device_id = ? AND a.employee_id = ? AND a.returned_at IS NULL`,
    [deviceId, employeeId],
  );
  if (!own[0]) throw badRequest(notHeldMsg);
  const { assignment_id: assignmentId, device_type } = own[0] as {
    assignment_id: number;
    device_type: string;
  };
  // แจ้งซ่อม: เครื่องเดียวกันแจ้งซ้ำไม่ได้ระหว่างที่ใบเดิมยังไม่ปิด
  if (requestType === 'REPAIR') {
    const [open] = await conn.query<RowDataPacket[]>(
      `SELECT request_no FROM device_requests
        WHERE request_type = 'REPAIR' AND upgrade_device_id = ? AND status = 'PENDING'
        ORDER BY id LIMIT 1`,
      [deviceId],
    );
    if (open[0]) throw conflict(`อุปกรณ์นี้มีใบแจ้งซ่อมที่ยังไม่ปิดอยู่ (${open[0].request_no})`);
    return { device_type };
  }
  // เครื่องที่อยู่ในใบโอนย้ายที่รออนุมัติ: ขอคืน/อัพเกรดไม่ได้จนกว่าใบโอนย้ายจะจบ
  const openTransfer = await openTransferRequest(conn, deviceId);
  if (openTransfer) {
    throw conflict(
      `อุปกรณ์นี้อยู่ในใบโอนย้ายที่รออนุมัติ (${openTransfer}) จึง${requestType === 'RETURN' ? 'ขอคืน' : 'ขออัพเกรด'}ไม่ได้`,
    );
  }
  // การจับคู่นี้มีใบขอคืนที่ยังไม่จบอยู่ (รออนุมัติ หรืออนุมัติแล้วรอ IT บันทึกคืน)
  // ขอคืนซ้ำไม่ได้ และขออัพเกรดเครื่องที่กำลังคืนก็ไม่ได้
  const openReturn = await openReturnRequest(conn, assignmentId);
  if (requestType !== 'RETURN') {
    if (openReturn) {
      throw conflict(`อุปกรณ์นี้มีใบขอคืนค้างอยู่ (${openReturn.request_no}) จึงขออัพเกรดไม่ได้`);
    }
    return { device_type };
  }
  if (openReturn) {
    throw conflict(
      openReturn.status === 'PENDING'
        ? `มีใบขอคืนอุปกรณ์นี้รออนุมัติอยู่แล้ว (${openReturn.request_no})`
        : `มีใบขอคืนอุปกรณ์นี้อนุมัติแล้ว รอ IT บันทึกคืน (${openReturn.request_no})`,
    );
  }
  // กำลังขออัพเกรดเครื่องนี้อยู่: ยกเลิกใบอัพเกรดก่อนจึงจะขอคืนได้
  const openUpgrade = await openUpgradeRequest(conn, deviceId, employeeId);
  if (openUpgrade) {
    throw conflict(
      `อุปกรณ์นี้มีใบขออัพเกรดรออนุมัติอยู่ (${openUpgrade}) ยกเลิกใบนั้นก่อนจึงจะขอคืนได้`,
    );
  }
  return { device_type, return_assignment_id: assignmentId };
};

/** ใบโอนย้ายที่มีเครื่องนี้และยังรออนุมัติ (กันโอนซ้ำ และกันขอคืน/อัพเกรดเครื่องที่กำลังโอน) */
const openTransferRequest = async (conn: PoolConnection, deviceId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT r.request_no FROM device_request_items i
       JOIN device_requests r ON r.id = i.request_id
      WHERE i.device_id = ? AND r.request_type = 'TRANSFER' AND r.status = 'PENDING'
      ORDER BY r.id LIMIT 1`,
    [deviceId],
  );
  return rows[0]?.request_no as string | undefined;
};

/** ชื่อเครื่องในข้อความแจ้ง (Asset Code หรือชื่อเครื่อง) */
const deviceLabel = async (conn: PoolConnection, deviceId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    'SELECT COALESCE(asset_code, device_name) AS label FROM devices WHERE id = ?',
    [deviceId],
  );
  return (rows[0]?.label as string | undefined) ?? `อุปกรณ์ #${deviceId}`;
};

/**
 * ใบโอนย้าย: เครื่องต้องอยู่กับผู้โอน ไม่ใช่เครื่องยืม และไม่มีใบคืน/อัพเกรด/โอนย้ายของเครื่องนี้ค้างอยู่
 * เครื่องยืมโอนไม่ได้ ต้องคืนก่อนแล้วให้ผู้รับส่งใบขอยืมเอง (กำหนดคืนเป็นของผู้ยืมแต่ละคน)
 * ล็อกแถวอุปกรณ์ก่อนอ่าน คืนประเภทอุปกรณ์
 */
const lockTransferDevice = async (conn: PoolConnection, deviceId: number, ownerId: number) => {
  await conn.query('SELECT id FROM devices WHERE id = ? FOR UPDATE', [deviceId]);
  const [own] = await conn.query<RowDataPacket[]>(
    `SELECT a.id AS assignment_id, a.due_date, d.device_type
       FROM device_assignments a JOIN devices d ON d.id = a.device_id
      WHERE a.device_id = ? AND a.employee_id = ? AND a.returned_at IS NULL`,
    [deviceId, ownerId],
  );
  const held = own[0];
  const label = await deviceLabel(conn, deviceId);
  if (!held) throw badRequest(`${label} ไม่ได้อยู่ในความดูแลของผู้โอน`);
  if (held.due_date) {
    throw badRequest(`${label} เป็นเครื่องยืม โอนย้ายไม่ได้ ต้องคืนก่อนแล้วให้ผู้รับส่งใบขอยืมเอง`);
  }
  const openReturn = await openReturnRequest(conn, held.assignment_id);
  if (openReturn) throw conflict(`${label} มีใบขอคืนค้างอยู่ (${openReturn.request_no}) จึงโอนย้ายไม่ได้`);
  const openUpgrade = await openUpgradeRequest(conn, deviceId, ownerId);
  if (openUpgrade) throw conflict(`${label} มีใบขออัพเกรดรออนุมัติอยู่ (${openUpgrade}) จึงโอนย้ายไม่ได้`);
  const openTransfer = await openTransferRequest(conn, deviceId);
  if (openTransfer) throw conflict(`${label} อยู่ในใบโอนย้ายที่รออนุมัติแล้ว (${openTransfer})`);
  return held.device_type as string;
};

type TransferInput = {
  ownerId: number;
  toId: number | null | undefined;
  deviceIds: number[] | undefined;
  details: string | null | undefined;
  position?: string | null;
  blank?: readonly BlankableField[];
  /** IT ออกแทนผู้โอน (null = ผู้โอนส่งเอง) */
  onBehalf?: { id: number; name: string } | null;
};

/**
 * สร้างใบโอนย้าย: ตรวจผู้รับ (ยังทำงานอยู่ ไม่ใช่ผู้โอน) และทุกเครื่อง (lockTransferDevice)
 * เก็บข้อมูลผู้โอน/ผู้รับ ณ วันที่ขอ เครื่องเรียงตามที่เลือก (item_no 1..N) คืน id ของใบ
 */
const createTransfer = async (t: TransferInput) => {
  const deviceIds = t.deviceIds ?? [];
  if (!t.toId) throw badRequest('กรุณาเลือกผู้รับโอน');
  if (deviceIds.length === 0) throw badRequest('กรุณาเลือกอุปกรณ์ที่ต้องการโอนย้ายอย่างน้อย 1 เครื่อง');
  if (new Set(deviceIds).size !== deviceIds.length) throw badRequest('เลือกอุปกรณ์ซ้ำกัน');
  if (t.toId === t.ownerId) throw badRequest('ผู้รับโอนต้องไม่ใช่ผู้โอน');
  const details = t.details?.trim() || null;
  if (!details) throw badRequest('กรุณาระบุเหตุผลการโอนย้าย');

  const [emps] = await pool.query<RowDataPacket[]>(
    `SELECT id, first_name, last_name, employee_code, department, location, phone, email, status
       FROM employees WHERE id IN (?, ?)`,
    [t.ownerId, t.toId],
  );
  const find = (id: number) => {
    const e = emps.find((x) => x.id === id);
    return e && decryptRow('employees', e);
  };
  const owner = find(t.ownerId);
  const to = find(t.toId);
  if (!owner) throw notFound('ไม่พบข้อมูลพนักงาน');
  if (!to) throw badRequest('ไม่พบผู้รับโอน');
  if (to.status !== 'ACTIVE') throw badRequest('ผู้รับโอนต้องเป็นพนักงานที่ยังทำงานอยู่');

  const blank = new Set(t.blank ?? []);
  const fill = (field: BlankableField) => (blank.has(field) ? null : owner[field]);
  const row = {
    request_type: 'TRANSFER',
    position: t.position?.trim() || null,
    upgrade_device_id: deviceIds[0],
    quantity: deviceIds.length,
    details,
    employee_id: owner.id,
    requester_name: `${owner.first_name} ${owner.last_name}`,
    employee_code: owner.employee_code,
    department: fill('department'),
    location: fill('location'),
    phone: fill('phone'),
    email: owner.email,
    transfer_to_id: to.id,
    transfer_to_name: `${to.first_name} ${to.last_name}`,
    transfer_to_code: to.employee_code,
    transfer_to_department: to.department,
    on_behalf_by: t.onBehalf?.id ?? null,
    on_behalf_by_name: t.onBehalf?.name ?? null,
  };
  for (let attempt = 0; ; attempt++) {
    try {
      return await withTransaction(async (conn) => {
        // ล็อกตามลำดับ id กัน deadlock เมื่อมี 2 ใบเลือกเครื่องชุดเดียวกันพร้อมกัน
        const types = new Map<number, string>();
        for (const id of [...deviceIds].sort((a, b) => a - b)) {
          types.set(id, await lockTransferDevice(conn, id, owner.id));
        }
        const deviceType = [...new Set(deviceIds.map((id) => types.get(id)))].join(', ').slice(0, 100);
        const id = await insertRow(
          'device_requests',
          { ...row, device_type: deviceType, request_no: newRequestNo() },
          TRANSFER_COLUMNS,
          conn,
        );
        for (const [i, deviceId] of deviceIds.entries()) {
          await conn.execute(INSERT_ITEM_SQL, [id, i + 1, deviceId]);
        }
        return id;
      });
    } catch (err) {
      if (!isDuplicate(err) || attempt >= 4) throw err;
    }
  }
};

/**
 * อนุมัติใบโอนย้าย (เรียกใน transaction): ปิดการถือครองของผู้โอนและจับคู่ให้ผู้รับวันนี้ ทีละเครื่อง
 * เครื่องไหนไม่อยู่กับผู้โอนแล้ว (คืน/ย้ายไประหว่างรอ) หรือผู้รับไม่ได้ทำงานอยู่แล้ว = ไม่โอนเลยสักเครื่อง
 * คืนจำนวนเครื่องที่โอน
 */
const transferDevices = async (
  conn: PoolConnection,
  r: { id: number; request_no: string; employee_id: number; requester_name: string; transfer_to_id: number | null },
) => {
  if (!r.transfer_to_id) throw conflict('ใบโอนย้ายนี้ไม่มีผู้รับโอน');
  const [to] = await conn.query<RowDataPacket[]>('SELECT status FROM employees WHERE id = ?', [r.transfer_to_id]);
  if (to[0]?.status !== 'ACTIVE') {
    throw conflict('ผู้รับโอนไม่ได้เป็นพนักงานที่ทำงานอยู่แล้ว จึงอนุมัติไม่ได้ กรุณาเลือกไม่อนุมัติ');
  }
  const [items] = await conn.query<RowDataPacket[]>(
    'SELECT device_id FROM device_request_items WHERE request_id = ? ORDER BY device_id',
    [r.id],
  );
  if (items.length === 0) throw conflict('ไม่พบอุปกรณ์ในใบโอนย้ายนี้');
  const today = todayThai();
  for (const { device_id: deviceId } of items) {
    await conn.query('SELECT id FROM devices WHERE id = ? FOR UPDATE', [deviceId]);
    const [held] = await conn.query<RowDataPacket[]>(
      `SELECT id, employee_id, due_date, DATE_FORMAT(assigned_at, '%Y-%m-%d') AS assigned_at
         FROM device_assignments WHERE device_id = ? AND returned_at IS NULL FOR UPDATE`,
      [deviceId],
    );
    const h = held[0];
    if (!h || h.employee_id !== r.employee_id || h.due_date) {
      throw conflict(
        `${await deviceLabel(conn, deviceId)} ไม่ได้อยู่กับผู้โอนแล้ว (อาจคืนหรือย้ายไประหว่างรอ) จึงอนุมัติไม่ได้ กรุณาเลือกไม่อนุมัติแล้วส่งใบใหม่`,
      );
    }
    assertReturnedAt(h.assigned_at, today);
    await conn.execute('UPDATE device_assignments SET returned_at = ? WHERE id = ?', [today, h.id]);
    await conn.execute(
      `INSERT INTO device_assignments (device_id, employee_id, assigned_at, note, request_id)
       VALUES (?, ?, ?, ?, ?)`,
      [deviceId, r.transfer_to_id, today, `รับโอนจาก ${r.requester_name} (${r.request_no})`.slice(0, 255), r.id],
    );
  }
  return items.length;
};

const requireUser = (req: FastifyRequest) => {
  if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อนส่งใบขอ');
  return req.user;
};

// REQ-YYYYMMDD-XXXXXX (ไม่ใช้ตัวที่สับสนง่าย เช่น 0/O, 1/I)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRequestNo = () => {
  // วันที่ตามเวลาไทย (container อาจตั้งเป็น UTC)
  const ymd = todayThai().replaceAll('-', '');
  const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  return `REQ-${ymd}-${code}`;
};

// ชื่อไฟล์บนดิสก์ไม่ส่งให้ client ส่งแค่ว่ามีไฟล์แล้วหรือยัง (has_signed/has_receipt) เป็น true/false
// receipt_accessories (SET ใน MySQL) ได้มาเป็น "ADAPTER,MOUSE" ส่งเป็น array
const toClient = (row: RowDataPacket): RowDataPacket =>
  ({
    ...decryptRow('device_requests', row),
    // ข้อมูลอุปกรณ์ในใบมาจากตาราง devices
    upgrade_device: row.upgrade_device && decryptRow('devices', row.upgrade_device),
    has_signed: row.has_signed === 1,
    has_receipt: row.has_receipt === 1,
    docs_locked: row.docs_locked === 1,
    file_locked: row.file_locked === 1,
    self_approved: row.self_approved === 1,
    recipient_approved: row.recipient_approved === 1,
    receipt_accessories: row.receipt_accessories ? String(row.receipt_accessories).split(',') : [],
  }) as RowDataPacket;

const findRequest = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE id = ?`, [id]);
  return rows[0] ? toClient(rows[0]) : undefined;
};

/** ใบของผู้ใช้คนนี้เท่านั้น (ใบของคนอื่นตอบเหมือนไม่มี ไม่บอกว่ามีอยู่จริง) */
const findOwnRequest = async (id: number, userId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, request_no, employee_id, status, issued_at, signed_file, receipt_file,
            ${DOCS_LOCKED_SQL} AS docs_locked
       FROM device_requests WHERE id = ?`,
    [id],
  );
  const row = rows[0];
  if (!row || row.employee_id !== userId) throw notFound('ไม่พบใบขอ');
  return row;
};

const signedPath = (fileName: string) => path.join(REQUEST_UPLOAD_DIR, path.basename(fileName));

type ReviewStatus = 'APPROVED' | 'REJECTED';
type ReviewBody = {
  status: ReviewStatus;
  note?: string | null;
  device_specs?: Partial<Record<SpecField, string | null>>;
  return_now?: boolean;
  returned_at?: string | null;
  mark_repair?: boolean;
  device_available?: boolean;
};
const ACCESSORIES = ['ADAPTER', 'MOUSE', 'KEYBOARD', 'BAG'] as const;

type IssueBody = {
  /** อุปกรณ์ในคลังที่ IT เลือกใส่ใบเบิก (ไม่จับคู่ให้อัตโนมัติ แค่อ้างอิง) */
  receipt_device_id?: number | null;
  /** ใบที่ขอหลายเครื่อง: เครื่องที่ 2 เป็นต้นไป (เลือกจากคลังเท่านั้น) */
  receipt_items?: { device_id: number }[];
  /** อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง */
  receipt_accessories?: (typeof ACCESSORIES)[number][];
  /** ผลการรับมอบ (ใบคืน) null = เว้นช่องให้ติ๊กเองในใบ */
  receipt_result?: (typeof RECEIPT_RESULTS)[number] | null;
} & Partial<Record<ReceiptKey, string | null>>;

/**
 * ไฟล์ที่ผู้ขออัปโหลดได้ 2 ชนิด
 * - signed: ใบเบิกที่เซ็นแล้ว หลัง IT ออกใบเบิก (ใบเก่าที่อนุมัติไปก่อนแล้วอัปโหลดตามได้)
 * - receipt: ใบรับที่เซ็นแล้ว เฉพาะใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบเบิก
 */
const UPLOAD_KINDS = {
  signed: {
    file: 'signed_file',
    mime: 'signed_mime',
    at: 'signed_uploaded_at',
    statuses: ['PENDING', 'APPROVED'],
    prefix: 'req',
    suffix: 'signed',
    missing: 'ยังไม่ได้อัปโหลดใบที่เซ็นแล้ว',
    notAllowed: 'ใบนี้ไม่อนุมัติหรือถูกยกเลิกแล้ว อัปโหลดเอกสารไม่ได้',
  },
  receipt: {
    file: 'receipt_file',
    mime: 'receipt_mime',
    at: 'receipt_uploaded_at',
    statuses: ['APPROVED'],
    prefix: 'rcpt',
    suffix: 'receipt',
    missing: 'ยังไม่ได้อัปโหลดใบรับที่เซ็นแล้ว',
    notAllowed: 'อัปโหลดใบรับได้เฉพาะใบที่อนุมัติแล้วเท่านั้น',
  },
} as const;
type UploadKind = keyof typeof UPLOAD_KINDS;
const DOCS_LOCKED_MSG = 'ฝ่าย IT จับคู่/ดำเนินการใบนี้แล้ว เปลี่ยนไฟล์ที่เซ็นแล้วไม่ได้';

/** แผนก IT เท่านั้นที่เห็นทุกใบ เปิดไฟล์ที่เซ็นของทุกคน และอนุมัติ/ไม่อนุมัติได้ */
const canReview = (user: FastifyRequest['user']) => canManage(user);

const isDuplicate = (err: unknown) =>
  (err as { code?: unknown } | null)?.code === DB_ERR.DUPLICATE;

const requestsRoutes: FastifyPluginAsync = async (app) => {
  // IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะของตัวเอง (ใหม่สุดก่อน)
  app.get('/', async (req) => {
    if (canReview(req.user)) {
      const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} ORDER BY id DESC`);
      return rows.map(toClient);
    }
    const user = requireUser(req);
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SELECT_SQL} WHERE employee_id = ? ORDER BY id DESC`,
      [user.id],
    );
    return rows.map(toClient);
  });

  app.get<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req) => {
      const row = await findRequest(req.params.id);
      // ใบของคนอื่นตอบเหมือนไม่มี ไม่บอกว่ามีอยู่จริง
      if (!row || (!canReview(req.user) && row.employee_id !== req.user?.id)) {
        throw notFound('ไม่พบใบขอ');
      }
      return row;
    },
  );

  app.post<{ Body: RequestBody }>(
    '/',
    {
      config: { anyEmployee: true, rateLimit: { max: 20, windowSec: 600 } },
      schema: {
        body: createBody({ ...bodyProps, ...transferProps }, ['request_type']),
      },
    },
    async (req, reply) => {
      const user = requireUser(req);
      const body = req.body;
      // สถานที่ทำงานปิดโครงการแล้ว: ต้องแก้สถานที่ที่หน้าข้อมูลส่วนตัวก่อน
      await assertOwnLocationOpen(user.id);
      if (DISABLED_REQUEST_TYPES.includes(body.request_type)) {
        throw badRequest('ประเภทคำขอนี้ยังไม่เปิดใช้งาน');
      }
      // ขอโอนย้าย: ผู้ขอ = ผู้โอน (เครื่องที่ตัวเองถืออยู่) ใบละหลายเครื่องได้
      if (body.request_type === 'TRANSFER') {
        const id = await createTransfer({
          ownerId: user.id,
          toId: body.transfer_to_id,
          deviceIds: body.transfer_device_ids,
          details: body.details,
          position: body.position,
          blank: body.blank_fields,
        });
        const created = await findRequest(id);
        if (created) {
          await notifyIT(
            {
              kind: 'REQUEST_NEW',
              title: `${created.requester_name} ส่งใบขอโอนย้ายให้ ${created.transfer_to_name}`,
              body: `${created.request_no} · ${created.device_type} × ${created.quantity}`,
              link: '/handle-request',
            },
            user.id,
          );
        }
        return reply.code(201).send(created);
      }
      if (body.transfer_to_id || body.transfer_device_ids) {
        throw badRequest('ผู้รับโอนและเครื่องที่โอนใช้กับใบโอนย้ายเท่านั้น');
      }
      // ขออัพเกรด: เลือกอุปกรณ์ที่จับคู่กับผู้ขออยู่ (ประเภทใช้ของเครื่องนั้น ไม่รับจาก client)
      // หรือกรอกประเภท/ชื่อ/S/N เอง (ไม่บังคับ) กรณีอุปกรณ์ไม่มีในรายชื่ออุปกรณ์
      let deviceType = body.device_type?.trim() ?? '';
      let upgradeDeviceId: number | null = null;
      let upgradeName: string | null = null;
      let upgradeSerial: string | null = null;
      // เครื่องที่ผู้ขอถืออยู่ (อัพเกรด/คืน): ตรวจใบค้างแบบล็อกตอนบันทึก
      let heldDeviceId: number | null = null;
      const manualName = body.upgrade_device_name?.trim() || null;
      if (body.request_type === 'UPGRADE' && !body.upgrade_device_id) {
        if (deviceType) await assertKnownDeviceType(deviceType);
        upgradeName = manualName;
        upgradeSerial = body.upgrade_device_serial?.trim() || null;
      } else if (HELD_DEVICE_TYPES.includes(body.request_type)) {
        // อัพเกรด (เลือกจากรายการ) / คืน: ต้องเป็นอุปกรณ์ที่จับคู่กับผู้ขออยู่ ณ ตอนส่ง
        if (!body.upgrade_device_id) {
          throw badRequest(
            body.request_type === 'REPAIR' ? 'กรุณาเลือกอุปกรณ์ที่ต้องการแจ้งซ่อม' : 'กรุณาเลือกอุปกรณ์ที่ต้องการคืน',
          );
        }
        heldDeviceId = body.upgrade_device_id;
        upgradeDeviceId = body.upgrade_device_id;
      } else {
        if (!deviceType) throw badRequest('กรุณาเลือกประเภทอุปกรณ์');
        await assertKnownDeviceType(deviceType);
      }
      // ใบคืน/แจ้งซ่อมไม่มีวันที่ต้องการใช้งานและโปรแกรม (ไม่เก็บแม้ client ส่งมา)
      const isReturn = body.request_type === 'RETURN';
      const isRepair = body.request_type === 'REPAIR';
      // แจ้งซ่อม: ต้องบอกอาการ ไม่มีเอกสารให้พิมพ์ IT รับเรื่องแล้วปิดงานในระบบ
      if (isRepair && !body.details?.trim()) throw badRequest('กรุณาระบุอาการหรือปัญหาที่พบ');
      // เบิก/ยืมขอได้หลายเครื่องในใบเดียว ใบที่ผูกกับเครื่องที่ถืออยู่ (คืน/อัพเกรด) ได้ใบละ 1 เครื่อง
      if ((body.quantity ?? 1) > 1 && !MULTI_DEVICE_TYPES.includes(body.request_type) && !isRepair) {
        throw badRequest(`${docName(body.request_type)}ได้ใบละ 1 เครื่อง`);
      }
      const neededDate = isReturn || isRepair ? null : (body.needed_date ?? null);
      // กำหนดคืน: ใบยืม = วันที่ต้องคืน (ต้องระบุ), ใบคืน = วันที่จะนำเครื่องมาคืน (ฟอร์มบังคับกรอก)
      const returnDue =
        body.request_type === 'BORROW' || isReturn ? (body.return_due ?? null) : null;
      if (body.request_type === 'BORROW' && !returnDue) throw badRequest('กรุณาระบุกำหนดคืน');
      // ผู้ขอส่งใบของตัวเอง ไม่มีกรณีต้องลงวันย้อนหลัง
      const today = todayThai();
      if (neededDate && neededDate < today) {
        throw badRequest('วันที่ต้องการใช้งานต้องไม่ก่อนวันนี้');
      }
      if (returnDue && returnDue < today) throw badRequest('กำหนดคืนต้องไม่ก่อนวันนี้');
      if (returnDue && neededDate && returnDue < neededDate) {
        throw badRequest('กำหนดคืนต้องไม่ก่อนวันที่ต้องการใช้งาน');
      }

      // ข้อมูลผู้ขอ ณ วันที่ขอ (ดึงจาก DB ไม่รับจาก client)
      const [emp] = await pool.query<RowDataPacket[]>(
        'SELECT first_name, last_name, employee_code, department, location, phone, email FROM employees WHERE id = ?',
        [user.id],
      );
      const e = emp[0] && decryptRow('employees', emp[0]);
      if (!e) throw notFound('ไม่พบข้อมูลพนักงาน');

      // ช่องที่ผู้ขอเลือกเว้นว่าง = ไม่ใส่ค่าในใบ (เขียนเองบนกระดาษ)
      const blank = new Set(body.blank_fields ?? []);
      const fill = (field: BlankableField) => (blank.has(field) ? null : e[field]);
      const row = {
        ...body,
        device_type: deviceType,
        upgrade_device_id: upgradeDeviceId,
        upgrade_device_name: upgradeName,
        upgrade_device_serial: upgradeSerial,
        position: body.position?.trim() || null,
        quantity: isRepair ? null : (body.quantity ?? (isReturn ? 1 : null)),
        needed_date: neededDate,
        programs: isReturn || isRepair ? null : (body.programs ?? null),
        return_due: returnDue,
        employee_id: user.id,
        requester_name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        department: fill('department'),
        location: fill('location'),
        phone: fill('phone'),
        email: e.email,
      };

      // เลขที่เอกสารสุ่ม ชนกันได้ยากมาก ถ้าชนก็สุ่มใหม่
      for (let attempt = 0; ; attempt++) {
        try {
          const id = await withTransaction(async (conn) => {
            const held = heldDeviceId
              ? await lockHeldDevice(conn, heldDeviceId, user.id, body.request_type)
              : null;
            return insertRow(
              'device_requests',
              { ...row, ...held, request_no: newRequestNo() },
              COLUMNS,
              conn,
            );
          });
          const created = await findRequest(id);
          if (created) {
            await notifyIT(
              {
                kind: isRepair ? 'REPAIR_NEW' : 'REQUEST_NEW',
                title: isRepair
                  ? `${created.requester_name} แจ้งซ่อม ${created.device_type}`
                  : `${created.requester_name} ส่งใบขอ${created.request_type === 'RETURN' ? 'คืน' : ''}ใหม่`,
                body: `${created.request_no} · ${isRepair ? (created.details ?? '') : created.device_type}`,
                link: '/handle-request',
              },
              user.id,
            );
          }
          return reply.code(201).send(created);
        } catch (err) {
          if (!isDuplicate(err) || attempt >= 4) throw err;
        }
      }
    },
  );

  // ผู้ขอยกเลิกใบของตัวเอง (เฉพาะใบที่ยังรออนุมัติ) ใบยังเก็บไว้ แค่เปลี่ยนสถานะเป็น CANCELLED
  app.post<{ Params: { id: number } }>(
    '/:id/cancel',
    { config: { anyEmployee: true }, schema: { params: idParams } },
    async (req) => {
      const user = requireUser(req);
      const { id } = req.params;
      const row = await findOwnRequest(id, user.id);
      if (row.status !== 'PENDING') {
        throw conflict('ยกเลิกได้เฉพาะใบที่ยังรออนุมัติเท่านั้น');
      }
      // เงื่อนไข status ซ้ำใน UPDATE กันกรณี IT อนุมัติพร้อมกันพอดี
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests SET status = 'CANCELLED', cancelled_at = NOW()
         WHERE id = ? AND status = 'PENDING'`,
        [id],
      );
      if (res.affectedRows === 0) throw conflict('ยกเลิกได้เฉพาะใบที่ยังรออนุมัติเท่านั้น');
      return findRequest(id);
    },
  );

  // แผนก IT ออกใบเบิก: ใส่รายละเอียดอุปกรณ์ลงส่วนรับมอบของใบ (ยังไม่อนุมัติ) แล้วผู้ขอจึงพิมพ์ไปเซ็นได้
  // ใบเบิก: ต้องมีชื่ออุปกรณ์  ใบอัพเกรด: ต้องมีรายการอัพเกรด
  // แก้รายละเอียดซ้ำได้จนกว่าผู้ขอจะอัปโหลดใบที่เซ็นแล้ว (ใบที่เซ็นต้องตรงกับข้อมูลในระบบ)
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT (hook ใน server.ts ตอบ 403 ให้แผนกอื่น)
  app.patch<{ Params: { id: number }; Body: IssueBody }>(
    '/:id/issue',
    {
      schema: {
        params: idParams,
        body: createBody(
          {
            ...receiptProps,
            receipt_device_id: { type: ['integer', 'null'], minimum: 1, maximum: ID_MAX },
            receipt_items: {
              type: 'array',
              maxItems: MAX_QUANTITY - 1,
              items: createBody({ device_id: { type: 'integer', minimum: 1, maximum: ID_MAX } }, ['device_id']),
            },
            receipt_accessories: {
              type: 'array',
              items: { type: 'string', enum: ACCESSORIES },
              uniqueItems: true,
              maxItems: ACCESSORIES.length,
            },
            receipt_result: { type: ['string', 'null'], enum: [...RECEIPT_RESULTS, null] },
          },
          [],
        ),
      },
    },
    async (req) => {
      const { id } = req.params;
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT status, request_type, quantity, issued_at, signed_file FROM device_requests WHERE id = ?',
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอ');
      if (row.status !== 'PENDING') throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      if (row.request_type === 'REPAIR') throw badRequest('ใบแจ้งซ่อมไม่ต้องออกใบ กด "รับเรื่องซ่อม" แทน');
      if (row.issued_at && row.signed_file) {
        throw conflict('ผู้ขออัปโหลดใบที่เซ็นแล้ว แก้รายละเอียดไม่ได้');
      }

      // ตัดช่องว่างหัวท้าย ค่าว่าง = NULL
      const detail = Object.fromEntries(
        RECEIPT_KEYS.map((k) => [k, req.body[k]?.trim() || null]),
      ) as Record<ReceiptKey, string | null>;
      const isTransfer = row.request_type === 'TRANSFER';
      if (row.request_type === 'UPGRADE') {
        if (!detail.receipt_upgrade_items) throw badRequest('กรุณากรอกรายละเอียดการรับมอบอุปกรณ์');
      } else if (!detail.receipt_device_name && !isTransfer) {
        throw badRequest('กรุณากรอกชื่ออุปกรณ์');
      }
      // ใบโอนย้าย: เครื่องเลือกไว้ตั้งแต่ตอนส่งใบ (device_request_items) IT กรอกแค่หมายเหตุ/ผลการตรวจ/อุปกรณ์เสริม
      if (isTransfer) {
        for (const k of RECEIPT_KEYS) if (k !== 'receipt_upgrade_items') detail[k] = null;
      }
      // อุปกรณ์ที่เลือกจากคลัง (เบิก/ยืม) ต้องยังว่างอยู่
      // ใบอัพเกรด/คืน/โอนย้ายเป็นเครื่องที่ผู้ขอถืออยู่ ไม่เลือกจากคลัง
      const fromStock = !HELD_DEVICE_TYPES.includes(row.request_type) && !isTransfer;
      const deviceId = fromStock ? (req.body.receipt_device_id ?? null) : null;
      // ขอหลายเครื่อง: เลือกจากคลังให้ครบตามจำนวน (เครื่องแรก + เครื่องเพิ่ม) ไม่ซ้ำกัน
      const quantity = fromStock ? Math.max(1, row.quantity ?? 1) : 1;
      const extraIds = (req.body.receipt_items ?? []).map((i) => i.device_id);
      if (quantity > 1) {
        if (!deviceId || extraIds.length !== quantity - 1) {
          throw badRequest(`ใบนี้ขอ ${quantity} เครื่อง กรุณาเลือกอุปกรณ์จากคลังให้ครบ ${quantity} เครื่อง`);
        }
        if (new Set([deviceId, ...extraIds]).size !== quantity) throw badRequest('เลือกอุปกรณ์ซ้ำกัน');
      } else if (extraIds.length > 0) {
        throw badRequest('ใบนี้ขอ 1 เครื่อง เลือกได้เครื่องเดียว');
      }
      // อุปกรณ์เสริม (ไม่ได้ติ๊ก = NULL) ใบอัพเกรดติ๊กได้ด้วย เช่น ส่งมอบ Adapter ใหม่ · ใบคืน = ที่ได้รับคืน
      const accessories = (req.body.receipt_accessories ?? []).join(',') || null;
      // ผลการรับมอบใช้กับใบคืนและใบโอนย้าย (IT ตรวจเครื่องที่ส่งต่อ) ใบอื่นเว้นช่องให้ติ๊กเองในใบ
      const result =
        row.request_type === 'RETURN' || isTransfer ? (req.body.receipt_result ?? null) : null;

      const issuer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      await withTransaction(async (conn) => {
        if (deviceId) await assertDeviceFree(conn, deviceId, id, true);
        for (const extraId of extraIds) await assertDeviceFree(conn, extraId, id, true);
        const [res] = await conn.execute<ResultSetHeader>(
          `UPDATE device_requests
           SET issued_by = ?, issued_by_name = ?, issued_at = NOW(),
               receipt_device_id = ?, receipt_accessories = ?, receipt_result = ?,
               ${RECEIPT_KEYS.map((k) => `${k} = ?`).join(', ')}
           WHERE id = ? AND status = 'PENDING' AND (issued_at IS NULL OR signed_file IS NULL)`,
          [
            req.user?.id ?? null,
            issuer,
            deviceId,
            accessories,
            result,
            ...RECEIPT_KEYS.map((k) => detail[k]),
            id,
          ],
        );
        if (res.affectedRows === 0) throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
        // ใบโอนย้าย: เครื่องในใบเลือกไว้ตอนส่งใบ ไม่แตะ
        if (isTransfer) return;
        // เครื่องเพิ่ม: เก็บข้อมูลเครื่อง ณ ตอนออกใบ (แก้ใบ = แทนที่ทั้งชุด)
        await conn.execute('DELETE FROM device_request_items WHERE request_id = ?', [id]);
        for (const [i, extraId] of extraIds.entries()) {
          await conn.execute(INSERT_ITEM_SQL, [id, i + 2, extraId]);
        }
      });
      // ออกใบครั้งแรก: บอกผู้ขอให้พิมพ์ไปเซ็น (แก้รายละเอียดภายหลังไม่ต้องแจ้งซ้ำ)
      if (!row.issued_at) {
        await notifyRequestOwner(id, req.user?.id, (r) => ({
          kind: 'ISSUED',
          title: `ฝ่าย IT ออก${r.doc}แล้ว พิมพ์ไปเซ็นแล้วอัปโหลดกลับ`,
          body: r.request_no,
        }));
      }
      return findRequest(id);
    },
  );

  // แผนก IT อนุมัติ (ต้องออกใบเบิกแล้ว และผู้ขออัปโหลดใบที่เซ็นแล้ว) หรือไม่อนุมัติ (ต้องระบุเหตุผล ได้ทุกเมื่อที่ยังรออนุมัติ)
  app.patch<{ Params: { id: number }; Body: ReviewBody }>(
    '/:id/review',
    {
      schema: {
        params: idParams,
        body: createBody(
          {
            status: { type: 'string', enum: ['APPROVED', 'REJECTED'] },
            note: nullableText(255),
            // อนุมัติใบอัพเกรด: สเปคใหม่ของเครื่อง (ไม่ส่ง = ไม่แตะช่องนั้น, ค่าว่าง = ล้างค่า)
            device_specs: {
              type: 'object',
              additionalProperties: false,
              properties: Object.fromEntries(SPEC_FIELDS.map((f) => [f, nullableText(100)])),
            },
            // อนุมัติใบคืน: บันทึกรับคืนเครื่องเลย (ไม่ต้องไปกดที่หน้าจับคู่) และวันที่คืน (ไม่ส่ง = วันนี้)
            return_now: { type: 'boolean' },
            returned_at: nullableDate,
            // อนุมัติใบคืน: เปลี่ยนสถานะเครื่องเป็นส่งซ่อม (เช่น ผลรับมอบพบปัญหา)
            mark_repair: { type: 'boolean' },
            // ปิดใบแจ้งซ่อม: เครื่องกลับมาใช้งานได้ (สถานะส่งซ่อม → ว่าง/พร้อมใช้)
            device_available: { type: 'boolean' },
          },
          ['status'],
        ),
      },
    },
    async (req) => {
      const { id } = req.params;
      const { status } = req.body;
      const note = stripText(req.body.note ?? '') || null;
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT id, request_no, requester_name, status, request_type, upgrade_device_id, employee_id, issued_at,
                signed_file, receipt_device_id, return_assignment_id, transfer_to_id
           FROM device_requests WHERE id = ?`,
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอ');
      if (row.status !== 'PENDING') throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      if (status === 'REJECTED' && !note) {
        throw badRequest('กรุณาระบุเหตุผล');
      }
      const isRepair = row.request_type === 'REPAIR';
      // ปิดงานซ่อม: บอกผลการซ่อมให้ผู้แจ้งรู้ (ไม่มีเอกสารให้เซ็น)
      if (isRepair && status === 'APPROVED' && !note) throw badRequest('กรุณาระบุผลการซ่อม');
      if (req.body.device_available && !isRepair) {
        throw badRequest('เปลี่ยนเครื่องกลับเป็นพร้อมใช้ได้เฉพาะตอนปิดใบแจ้งซ่อม');
      }
      if (status === 'APPROVED' && !isRepair) {
        if (!row.issued_at) throw badRequest(`ยังไม่ได้ออก${docName(row.request_type)}`);
        if (!row.signed_file) throw badRequest(`ผู้ขอยังไม่ได้อัปโหลด${docName(row.request_type)}ที่เซ็นแล้ว`);
      }

      const returnNow = req.body.return_now === true;
      const markRepair = req.body.mark_repair === true;
      const approveReturn = status === 'APPROVED' && row.request_type === 'RETURN';
      if ((returnNow || markRepair || req.body.returned_at) && !approveReturn) {
        throw badRequest('บันทึกรับคืน/ส่งซ่อมได้เฉพาะตอนอนุมัติใบคืน');
      }
      if (req.body.returned_at && !returnNow) throw badRequest('วันที่คืนใช้คู่กับการบันทึกรับคืนเท่านั้น');
      const specs = req.body.device_specs;
      const updateSpecs =
        status === 'APPROVED' && row.request_type === 'UPGRADE' && row.upgrade_device_id && specs;
      if (specs && Object.keys(specs).length > 0 && !updateSpecs) {
        throw badRequest('แก้สเปคได้เฉพาะตอนอนุมัติใบอัพเกรดที่เลือกอุปกรณ์จากรายชื่ออุปกรณ์');
      }

      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      // ใบโอนย้ายที่อนุมัติ: จำนวนเครื่องที่โอนให้ผู้รับ (แจ้งผู้รับหลังบันทึกเสร็จ)
      let transferred = 0;
      await withTransaction(async (conn) => {
        // อุปกรณ์ที่เลือกไว้ตอนออกใบต้องยังว่างอยู่ (อาจถูกจับคู่ให้คนอื่น/ใบอื่นไประหว่างรอ)
        if (status === 'APPROVED' && row.receipt_device_id) {
          await assertDeviceFree(conn, row.receipt_device_id, id, false);
          const [extras] = await conn.query<RowDataPacket[]>(
            'SELECT device_id FROM device_request_items WHERE request_id = ? ORDER BY item_no',
            [id],
          );
          for (const x of extras) await assertDeviceFree(conn, x.device_id, id, false);
        }
        // ใบอัพเกรดที่เลือกจากรายชื่อ: ผู้ขอต้องยังถือเครื่องอยู่ (อาจคืนหรือย้ายไปอยู่กับคนอื่นแล้ว)
        // ล็อกการจับคู่ไว้ กันบันทึกคืนพร้อมกับอนุมัติ
        if (status === 'APPROVED' && row.request_type === 'UPGRADE' && row.upgrade_device_id) {
          const [held] = await conn.query<RowDataPacket[]>(
            `SELECT id FROM device_assignments
              WHERE device_id = ? AND employee_id = ? AND returned_at IS NULL FOR UPDATE`,
            [row.upgrade_device_id, row.employee_id],
          );
          if (!held[0]) {
            throw conflict('ผู้ขอไม่ได้ถืออุปกรณ์นี้แล้ว จึงอนุมัติใบอัพเกรดไม่ได้ กรุณาเลือกไม่อนุมัติ');
          }
        }
        // เงื่อนไข status ซ้ำใน UPDATE กันกรณีผู้ขอยกเลิก/IT อีกคนดำเนินการพร้อมกัน
        const [res] = await conn.execute<ResultSetHeader>(
          `UPDATE device_requests
           SET status = ?, review_note = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()
           WHERE id = ? AND status = 'PENDING'`,
          [status, note, req.user?.id ?? null, reviewer, id],
        );
        if (res.affectedRows === 0) throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
        // ใบโอนย้าย: โอนการถือครองให้ผู้รับทันที (ไม่ผ่านหน้าจับคู่)
        if (status === 'APPROVED' && row.request_type === 'TRANSFER') {
          transferred = await transferDevices(conn, row as Parameters<typeof transferDevices>[1]);
        }
        if (approveReturn) {
          // บันทึกคืนการจับคู่ที่ใบผูกไว้ (บันทึกคืนไปแล้ว = ไม่ต้องทำอะไร)
          if (returnNow && row.return_assignment_id) {
            const [held] = await conn.query<RowDataPacket[]>(
              `SELECT id, DATE_FORMAT(assigned_at, '%Y-%m-%d') AS assigned_at FROM device_assignments
                WHERE id = ? AND returned_at IS NULL FOR UPDATE`,
              [row.return_assignment_id],
            );
            if (held[0]) {
              const returnedAt = req.body.returned_at ?? todayThai();
              assertReturnedAt(held[0].assigned_at, returnedAt);
              await conn.execute('UPDATE device_assignments SET returned_at = ? WHERE id = ?', [
                returnedAt,
                held[0].id,
              ]);
            }
          }
          // ส่งซ่อมเฉพาะเครื่องที่ยังพร้อมใช้งาน (ไม่ทับสถานะปลดระวาง)
          if (markRepair && row.upgrade_device_id) {
            await conn.execute(
              "UPDATE devices SET status = 'REPAIR' WHERE id = ? AND status = 'AVAILABLE'",
              [row.upgrade_device_id],
            );
          }
        }
        // ปิดใบแจ้งซ่อม: เครื่องที่ส่งซ่อมไว้กลับมาพร้อมใช้ (ไม่ทับสถานะปลดระวาง)
        if (isRepair && req.body.device_available && row.upgrade_device_id) {
          await conn.execute(
            "UPDATE devices SET status = 'AVAILABLE' WHERE id = ? AND status = 'REPAIR'",
            [row.upgrade_device_id],
          );
        }
        if (!updateSpecs) return;

        // ใบอัพเกรด: อัปเดตสเปคเครื่อง เก็บเฉพาะช่องที่ค่าเปลี่ยนจริง (เทียบกับค่าใน DB ณ ตอนนี้)
        const [devRows] = await conn.query<RowDataPacket[]>(
          `SELECT ${SPEC_FIELDS.join(', ')} FROM devices WHERE id = ? FOR UPDATE`,
          [row.upgrade_device_id],
        );
        const dev = devRows[0];
        if (!dev) return; // อุปกรณ์ถูกลบไปแล้ว: อนุมัติได้ แต่ไม่มีเครื่องให้อัปเดต
        const changes = SPEC_FIELDS.flatMap((f) => {
          if (!(f in specs)) return [];
          const next = specs[f]?.trim() || null;
          const prev = dev[f] ?? null;
          return next === prev ? [] : [{ field: f, prev, next }];
        });
        if (changes.length === 0) return;
        await conn.execute(
          `UPDATE devices SET ${changes.map((c) => `${c.field} = ?`).join(', ')} WHERE id = ?`,
          [...changes.map((c) => c.next), row.upgrade_device_id],
        );
        await conn.query(
          `INSERT INTO device_upgrades
             (device_id, request_id, field, old_value, new_value, upgraded_by, upgraded_by_name)
           VALUES ?`,
          [
            changes.map((c) => [
              row.upgrade_device_id,
              id,
              c.field,
              c.prev,
              c.next,
              req.user?.id ?? null,
              reviewer,
            ]),
          ],
        );
      });
      await notifyRequestOwner(id, req.user?.id, (r) => ({
        kind: status === 'APPROVED' ? (r.repair ? 'REPAIR_DONE' : 'APPROVED') : 'REJECTED',
        title: r.repair
          ? status === 'APPROVED'
            ? 'ฝ่าย IT ซ่อมเสร็จและปิดงานแล้ว'
            : 'ฝ่าย IT ไม่รับซ่อม'
          : `${r.doc} ${status === 'APPROVED' ? 'อนุมัติแล้ว' : 'ไม่ได้รับอนุมัติ'}`,
        body: [r.request_no, note].filter(Boolean).join(' · '),
      }));
      if (transferred > 0 && row.transfer_to_id) {
        await notifyEmployee(row.transfer_to_id, {
          kind: 'TRANSFER_IN',
          title: `คุณได้รับโอนอุปกรณ์ ${transferred} เครื่องจาก ${row.requester_name}`,
          body: row.request_no,
          link: '/request',
        });
      }
      return findRequest(id);
    },
  );

  // แผนก IT รับเรื่องแจ้งซ่อม (ใบยังรอปิดงาน) mark_repair = เปลี่ยนเครื่องเป็นส่งซ่อม (เครื่องยังจับคู่กับผู้แจ้งอยู่)
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.patch<{ Params: { id: number }; Body: { mark_repair?: boolean } }>(
    '/:id/repair-accept',
    { schema: { params: idParams, body: createBody({ mark_repair: { type: 'boolean' } }, []) } },
    async (req) => {
      const { id } = req.params;
      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      await withTransaction(async (conn) => {
        const [rows] = await conn.query<RowDataPacket[]>(
          'SELECT status, request_type, upgrade_device_id, repair_accepted_at FROM device_requests WHERE id = ? FOR UPDATE',
          [id],
        );
        const row = rows[0];
        if (!row) throw notFound('ไม่พบใบขอ');
        if (row.request_type !== 'REPAIR') throw badRequest('รับเรื่องได้เฉพาะใบแจ้งซ่อม');
        if (row.status !== 'PENDING' || row.repair_accepted_at) throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
        await conn.execute(
          'UPDATE device_requests SET repair_accepted_at = NOW(), repair_accepted_by_name = ? WHERE id = ?',
          [reviewer, id],
        );
        if (req.body.mark_repair && row.upgrade_device_id) {
          await conn.execute(
            "UPDATE devices SET status = 'REPAIR' WHERE id = ? AND status = 'AVAILABLE'",
            [row.upgrade_device_id],
          );
        }
      });
      await notifyRequestOwner(id, req.user?.id, (r) => ({
        kind: 'REPAIR_ACCEPTED',
        title: 'ฝ่าย IT รับเรื่องแจ้งซ่อมแล้ว',
        body: r.request_no,
      }));
      return findRequest(id);
    },
  );

  // แผนก IT ออกใบคืนแทนพนักงาน (ลาออก หรือ log in ไม่ได้) พนักงานที่ลาออกแล้วก็ออกให้ได้
  // ใบเหมือนใบคืนปกติ: IT ออกใบ → พิมพ์ให้พนักงานเซ็นตอนคืนเครื่อง → IT อัปโหลดใบที่เซ็นแทน → อนุมัติ
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.post<{ Body: { employee_id: number; device_id: number; return_due?: string | null; details?: string | null } }>(
    '/on-behalf',
    {
      schema: {
        body: createBody(
          {
            employee_id: { type: 'integer', minimum: 1, maximum: ID_MAX },
            device_id: { type: 'integer', minimum: 1, maximum: ID_MAX },
            return_due: nullableDate,
            details: nullableText(200),
          },
          ['employee_id', 'device_id'],
        ),
      },
    },
    async (req, reply) => {
      const it = requireUser(req);
      const { employee_id: employeeId, device_id: deviceId } = req.body;
      const [emp] = await pool.query<RowDataPacket[]>(
        'SELECT first_name, last_name, employee_code, department, location, phone, email FROM employees WHERE id = ?',
        [employeeId],
      );
      const e = emp[0] && decryptRow('employees', emp[0]);
      if (!e) throw notFound('ไม่พบข้อมูลพนักงาน');
      const row = {
        request_type: 'RETURN',
        device_type: '',
        upgrade_device_id: deviceId,
        quantity: 1,
        return_due: req.body.return_due ?? todayThai(),
        details: req.body.details?.trim() || null,
        employee_id: employeeId,
        requester_name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        department: e.department,
        location: e.location,
        phone: e.phone,
        email: e.email,
        on_behalf_by: it.id,
        on_behalf_by_name: `${it.first_name} ${it.last_name}`,
      };
      for (let attempt = 0; ; attempt++) {
        try {
          const id = await withTransaction(async (conn) => {
            const held = await lockHeldDevice(
              conn,
              deviceId,
              employeeId,
              'RETURN',
              'อุปกรณ์นี้ไม่ได้จับคู่กับพนักงานคนนี้แล้ว',
            );
            return insertRow(
              'device_requests',
              { ...row, ...held, request_no: newRequestNo() },
              [...COLUMNS, 'on_behalf_by', 'on_behalf_by_name'],
              conn,
            );
          });
          return reply.code(201).send(await findRequest(id));
        } catch (err) {
          if (!isDuplicate(err) || attempt >= 4) throw err;
        }
      }
    },
  );

  // แผนก IT ออกใบโอนย้ายแทนผู้ถือเครื่อง (เช่น ผู้ถือลาออก/ย้ายแผนก หรือ log in ไม่ได้)
  // ใบเหมือนใบโอนย้ายปกติ IT อัปโหลดใบที่เซ็นแทนได้ · ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.post<{
    Body: { employee_id: number; transfer_to_id: number; device_ids: number[]; details: string };
  }>(
    '/transfer-on-behalf',
    {
      schema: {
        body: createBody(
          {
            employee_id: { type: 'integer', minimum: 1, maximum: ID_MAX },
            transfer_to_id: transferProps.transfer_to_id,
            device_ids: transferProps.transfer_device_ids,
            details: text(200),
          },
          ['employee_id', 'transfer_to_id', 'device_ids', 'details'],
        ),
      },
    },
    async (req, reply) => {
      const it = requireUser(req);
      const id = await createTransfer({
        ownerId: req.body.employee_id,
        toId: req.body.transfer_to_id,
        deviceIds: req.body.device_ids,
        details: req.body.details,
        onBehalf: { id: it.id, name: `${it.first_name} ${it.last_name}` },
      });
      const created = await findRequest(id);
      // บอกผู้โอนว่ามีใบโอนย้ายเครื่องของเขา (ถ้า IT ออกใบของตัวเองไม่ต้องแจ้ง)
      if (created && created.employee_id !== it.id) {
        await notifyEmployee(created.employee_id, {
          kind: 'REQUEST_NEW',
          title: `ฝ่าย IT ออกใบโอนย้ายอุปกรณ์ของคุณให้ ${created.transfer_to_name}`,
          body: created.request_no,
          link: '/request',
        });
      }
      return reply.code(201).send(created);
    },
  );

  // แจ้งซ่อมจากหน้าสแกน QR (กดปุ่มเดียว สร้างใบแจ้งซ่อมทันที)
  // - คนที่ถือเครื่อง: ใบของตัวเอง
  // - แผนก IT: เครื่องที่มีคนถือ = ใบของคนถือ (IT เปิดแทน) · เครื่องว่าง = ใบในชื่อ IT คนที่กด
  // - คนอื่น: แจ้งไม่ได้ (ตอบเหมือนไม่พบเครื่อง)
  app.post<{ Body: { device_id: number; details: string } }>(
    '/repair-by-device',
    {
      config: { anyEmployee: true, rateLimit: { max: 20, windowSec: 600 } },
      schema: {
        body: createBody(
          { device_id: { type: 'integer', minimum: 1, maximum: ID_MAX }, details: text(200) },
          ['device_id', 'details'],
        ),
      },
    },
    async (req, reply) => {
      const user = requireUser(req);
      const deviceId = req.body.device_id;
      const symptom = stripText(req.body.details);
      if (!symptom) throw badRequest('กรุณาระบุอาการหรือปัญหาที่พบ');
      const [held] = await pool.query<RowDataPacket[]>(
        `SELECT employee_id, site_location, site_spot FROM device_assignments
          WHERE device_id = ? AND returned_at IS NULL LIMIT 1`,
        [deviceId],
      );
      const holderId: number | null = held[0]?.employee_id ?? null;
      // เครื่องที่อยู่ไซต์งาน (ไม่มีคนถือ): เติมไซต์/จุดติดตั้งท้ายอาการ IT จะได้รู้ว่าต้องไปรับเครื่องที่ไหน
      const site = held[0]?.site_location as string | undefined;
      const details = site
        ? `${symptom} (อยู่ที่ไซต์ ${site}${held[0].site_spot ? ` · ${held[0].site_spot}` : ''})`
        : symptom;
      const isIT = canReview(user);
      if (holderId !== user.id && !isIT) throw notFound('ไม่พบอุปกรณ์');
      // คนถือแจ้งเอง: สถานที่ทำงานต้องยังเปิดอยู่ (IT เปิดแทนได้เสมอ)
      if (!isIT) await assertOwnLocationOpen(user.id);
      const ownerId = holderId ?? user.id;
      const [emp] = await pool.query<RowDataPacket[]>(
        'SELECT first_name, last_name, employee_code, department, location, phone, email FROM employees WHERE id = ?',
        [ownerId],
      );
      const e = emp[0] && decryptRow('employees', emp[0]);
      if (!e) throw notFound('ไม่พบข้อมูลพนักงาน');
      const onBehalf = ownerId !== user.id;
      const itName = `${user.first_name} ${user.last_name}`;
      const row = {
        request_type: 'REPAIR',
        upgrade_device_id: deviceId,
        details,
        employee_id: ownerId,
        requester_name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        department: e.department,
        location: e.location,
        phone: e.phone,
        email: e.email,
        on_behalf_by: onBehalf ? user.id : null,
        on_behalf_by_name: onBehalf ? itName : null,
      };
      for (let attempt = 0; ; attempt++) {
        try {
          const id = await withTransaction(async (conn) => {
            let deviceType: string;
            if (holderId) {
              ({ device_type: deviceType } = await lockHeldDevice(
                conn,
                deviceId,
                holderId,
                'REPAIR',
                'อุปกรณ์นี้ไม่ได้จับคู่กับพนักงานคนนี้แล้ว',
              ));
            } else {
              // เครื่องว่างในคลัง: ไม่มีคนถือ ตรวจแค่ว่าไม่มีใบแจ้งซ่อมค้าง
              const [dev] = await conn.query<RowDataPacket[]>(
                'SELECT device_type, status FROM devices WHERE id = ? FOR UPDATE',
                [deviceId],
              );
              if (!dev[0]) throw notFound('ไม่พบอุปกรณ์');
              if (dev[0].status === 'RETIRED') throw badRequest('อุปกรณ์นี้ปลดระวางแล้ว แจ้งซ่อมไม่ได้');
              const [open] = await conn.query<RowDataPacket[]>(
                `SELECT request_no FROM device_requests
                  WHERE request_type = 'REPAIR' AND upgrade_device_id = ? AND status = 'PENDING' LIMIT 1`,
                [deviceId],
              );
              if (open[0]) throw conflict(`อุปกรณ์นี้มีใบแจ้งซ่อมที่ยังไม่ปิดอยู่ (${open[0].request_no})`);
              deviceType = dev[0].device_type;
            }
            return insertRow(
              'device_requests',
              { ...row, device_type: deviceType, request_no: newRequestNo() },
              [...COLUMNS, 'on_behalf_by', 'on_behalf_by_name'],
              conn,
            );
          });
          const created = await findRequest(id);
          if (created) {
            await notifyIT(
              {
                kind: 'REPAIR_NEW',
                title: `${onBehalf ? itName : created.requester_name} แจ้งซ่อม ${created.device_type}`,
                body: `${created.request_no} · ${details}`,
                link: '/handle-request',
              },
              user.id,
            );
            // IT เปิดใบแทนคนถือ: บอกคนถือให้รู้ว่ามีใบแจ้งซ่อมเครื่องของเขา
            if (onBehalf && holderId) {
              await notifyEmployee(holderId, {
                kind: 'REPAIR_NEW',
                title: `ฝ่าย IT เปิดใบแจ้งซ่อม ${created.device_type} ของคุณ`,
                body: `${created.request_no} · ${details}`,
                link: '/request',
              });
            }
          }
          return reply.code(201).send(created);
        } catch (err) {
          if (!isDuplicate(err) || attempt >= 4) throw err;
        }
      }
    },
  );

  // แผนก IT ขอให้ผู้ขออัปโหลดใบที่เซ็นใหม่ (ไฟล์ผิด ภาพไม่ชัด ไม่ได้เซ็น) ต้องมีเหตุผล
  // ลบไฟล์เดิม ใบกลับไปขั้น "รอผู้ขอเซ็น" ในใบเดิม (เลขที่เอกสารเดิม) ผู้ขอเห็นเหตุผลในรายการของตัวเอง
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.patch<{ Params: { id: number }; Body: { note: string } }>(
    '/:id/request-reupload',
    { schema: { params: idParams, body: createBody({ note: text(255) }, ['note']) } },
    async (req) => {
      const { id } = req.params;
      const note = requireReason(req.body.note);
      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      const oldFile = await withTransaction(async (conn) => {
        const [rows] = await conn.query<RowDataPacket[]>(
          'SELECT status, issued_at, signed_file FROM device_requests WHERE id = ? FOR UPDATE',
          [id],
        );
        const row = rows[0];
        if (!row) throw notFound('ไม่พบใบขอ');
        if (row.status !== 'PENDING' || !row.issued_at || !row.signed_file) {
          throw conflict('ขอให้อัปโหลดใหม่ได้เฉพาะใบที่ผู้ขออัปโหลดแล้วและยังรออนุมัติ');
        }
        await conn.execute(
          `UPDATE device_requests
              SET signed_file = NULL, signed_mime = NULL, signed_uploaded_at = NULL,
                  reupload_note = ?, reupload_by_name = ?, reupload_at = NOW()
            WHERE id = ?`,
          [note, reviewer, id],
        );
        return row.signed_file as string;
      });
      await fs.rm(signedPath(oldFile), { force: true });
      await notifyRequestOwner(id, req.user?.id, (r) => ({
        kind: 'REUPLOAD',
        title: `ฝ่าย IT ขอให้อัปโหลด${r.doc}ที่เซ็นใหม่`,
        body: `${r.request_no} · ${note}`,
      }));
      return findRequest(id);
    },
  );

  // แผนก IT ยกเลิกใบเบิก/ยืมที่อนุมัติแล้วแต่ยังไม่จับคู่ (เช่น เครื่องเสีย ผู้ขอเปลี่ยนใจ) เพื่อปล่อยเครื่องที่จองไว้
  // เก็บชื่อผู้ยกเลิก/เหตุผลในช่องผลตรวจของใบ (ผู้อนุมัติเดิมดูได้ในบันทึกการใช้งาน)
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.patch<{ Params: { id: number }; Body: { note: string } }>(
    '/:id/revoke',
    { schema: { params: idParams, body: createBody({ note: text(255) }, ['note']) } },
    async (req) => {
      const { id } = req.params;
      const note = requireReason(req.body.note);
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT status, request_type, receipt_device_id FROM device_requests WHERE id = ?',
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอ');
      if (
        row.status !== 'APPROVED' ||
        !row.receipt_device_id ||
        HELD_DEVICE_TYPES.includes(row.request_type)
      ) {
        throw conflict('ยกเลิกได้เฉพาะใบเบิก/ใบยืมที่อนุมัติแล้วและรอจับคู่อุปกรณ์');
      }
      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests
            SET status = 'CANCELLED', cancelled_at = NOW(), review_note = ?,
                reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()
          WHERE id = ? AND status = 'APPROVED' AND NOT ${ANY_PAIRED_SQL}`,
        [note, req.user?.id ?? null, reviewer, id],
      );
      if (res.affectedRows === 0) throw conflict('ใบนี้จับคู่อุปกรณ์ไปแล้ว ยกเลิกไม่ได้');
      await notifyRequestOwner(id, req.user?.id, (r) => ({
        kind: 'REVOKED',
        title: `ฝ่าย IT ยกเลิก${r.doc}ที่อนุมัติแล้ว`,
        body: `${r.request_no} · ${note}`,
      }));
      return findRequest(id);
    },
  );

  // แผนก IT ปิดใบเก่าที่อนุมัติแล้วแต่ไม่มีใบเบิก/ใบรับที่เซ็น (เช่น กระดาษหาย) เพื่อให้จับคู่เครื่องนั้นได้
  // ใบเบิกแบบใหม่ต้องมีใบที่เซ็นก่อนอนุมัติ จึงใช้ไม่ได้ ผู้ขอยังอัปโหลดเอกสารที่ขาดตามทีหลังได้
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT
  app.patch<{ Params: { id: number }; Body: { note: string } }>(
    '/:id/waive-docs',
    { schema: { params: idParams, body: createBody({ note: text(255) }, ['note']) } },
    async (req) => {
      const { id } = req.params;
      const note = requireReason(req.body.note);
      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests
            SET docs_waived_by = ?, docs_waived_by_name = ?, docs_waived_at = NOW(), docs_waived_note = ?
          WHERE id = ? AND status = 'APPROVED' AND docs_waived_at IS NULL
            AND (signed_file IS NULL OR (issued_at IS NULL AND receipt_file IS NULL))`,
        [req.user?.id ?? null, reviewer, note, id],
      );
      if (res.affectedRows === 0) {
        if (!(await findRequest(id))) throw notFound('ไม่พบใบขอ');
        throw conflict('ปิดได้เฉพาะใบที่อนุมัติแล้วและเอกสารที่เซ็นยังไม่ครบ');
      }
      return findRequest(id);
    },
  );

  // ผู้ขออัปโหลดไฟล์ที่เซ็นแล้ว (PDF/JPG/PNG) อัปโหลดใหม่ได้ (แทนไฟล์เดิม) ช่วงสถานะที่อัปโหลดได้ดู UPLOAD_KINDS
  const uploadSigned = async (req: FastifyRequest<{ Params: { id: number } }>, kind: UploadKind) => {
    const k = UPLOAD_KINDS[kind];
    const user = requireUser(req);
    const { id } = req.params;
    const [found] = await pool.query<RowDataPacket[]>(
      `SELECT id, request_no, requester_name, employee_id, request_type, on_behalf_by, status, issued_at, signed_file, receipt_file,
              ${FILE_LOCKED_SQL} AS file_locked
         FROM device_requests WHERE id = ?`,
      [id],
    );
    const row = found[0];
    // ใบที่ IT ออกแทนพนักงาน: IT อัปโหลดใบที่พนักงานเซ็นแทนได้ (พนักงานอาจลาออก/log in ไม่ได้)
    // ใบโอนย้าย: IT เซ็นในใบด้วย จึงอัปโหลดใบที่เซ็นครบแทนผู้โอนได้เสมอ
    const allowed =
      row &&
      (row.employee_id === user.id ||
        ((row.on_behalf_by || row.request_type === 'TRANSFER') && canReview(user)));
    if (!allowed) throw notFound('ไม่พบใบขอ');
    if (row.request_type === 'REPAIR') throw conflict('ใบแจ้งซ่อมไม่มีเอกสารให้อัปโหลด');
    if (!(k.statuses as readonly string[]).includes(row.status)) throw conflict(k.notAllowed);
    // เปลี่ยนไฟล์ได้จนกว่า IT จะจับคู่อุปกรณ์ ส่วนใบเก่าที่ยังไม่มีไฟล์อัปโหลดตามได้เสมอ
    if (row.file_locked && row[k.file]) throw conflict(DOCS_LOCKED_MSG);
    // ใบเบิกพิมพ์ไปเซ็นได้หลัง IT ออกใบ / ใบรับมีเฉพาะใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบ
    if (kind === 'signed' && row.status === 'PENDING' && !row.issued_at) {
      throw conflict('รอฝ่าย IT ออกใบก่อน จึงพิมพ์ไปเซ็นและอัปโหลดได้');
    }
    if (kind === 'receipt' && row.issued_at) {
      throw conflict('ใบแบบใหม่ไม่มีใบรับแยก');
    }

    const part = await req.file({ limits: { fileSize: SIGNED_DOC_MAX_BYTES, files: 1 } });
    if (!part) throw badRequest('กรุณาเลือกไฟล์เอกสารที่เซ็นแล้ว');
    const ext = SIGNED_DOC_EXT[part.mimetype];
    if (!ext) {
      part.file.resume(); // ระบาย stream ทิ้งเพื่อไม่ให้ request ค้าง
      throw badRequest('รองรับเฉพาะไฟล์ PDF, JPG และ PNG เท่านั้น');
    }
    let data: Buffer;
    try {
      data = await part.toBuffer();
    } catch (err) {
      if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new HttpError(413, 'ไฟล์ใหญ่เกิน 8 MB');
      }
      throw err;
    }
    // toBuffer() ของ @fastify/multipart ไม่ throw เมื่อชนเพดานพอดีที่ chunk สุดท้าย
    // (ไฟล์ถูกตัดเหลือ 8 MB แล้วบันทึกเงียบ ๆ) จึงต้องเช็ค truncated ซ้ำเอง
    if (part.file.truncated) throw new HttpError(413, 'ไฟล์ใหญ่เกิน 8 MB');
    if (!looksLikeSignedDoc(part.mimetype, data)) {
      throw badRequest('ไฟล์เสียหายหรือไม่ใช่ PDF/รูปภาพจริง');
    }
    // รูปถ่ายเอกสาร: ตัดพิกัด GPS และข้อมูลแฝงอื่น (PDF คงเดิม)
    data = stripImageMetadata(part.mimetype, data);

    // ชื่อไฟล์สุ่ม เดาไม่ได้
    const fileName = `${k.prefix}-${id}-${randomBytes(12).toString('hex')}${ext}`;
    await fs.writeFile(signedPath(fileName), encryptFile(data, fileName));

    // บันทึก DB ก่อน แล้วค่อยลบไฟล์เก่า: ถ้า DB ล้มเหลวไฟล์เดิมยังอยู่ครบ
    // เงื่อนไขซ้ำใน UPDATE กันกรณีสถานะเปลี่ยนหรือ IT จับคู่ระหว่างอัปโหลด
    // ล็อกแถวแล้วอ่านชื่อไฟล์เดิมล่าสุด: อัปโหลดซ้อนกัน (2 แท็บ) ไฟล์ที่ถูกแทนที่ต้องถูกลบครบ ไม่ค้างบนดิสก์
    let oldFile: string | null;
    try {
      oldFile = await withTransaction(async (conn) => {
        const [current] = await conn.query<RowDataPacket[]>(
          `SELECT ${k.file} AS file FROM device_requests WHERE id = ? FOR UPDATE`,
          [id],
        );
        const [res] = await conn.execute<ResultSetHeader>(
          `UPDATE device_requests SET ${k.file} = ?, ${k.mime} = ?, ${k.at} = NOW()
           WHERE id = ? AND status IN (${k.statuses.map(() => '?').join(', ')})
             AND (${k.file} IS NULL OR NOT ${FILE_LOCKED_SQL})`,
          [fileName, part.mimetype, id, ...k.statuses],
        );
        if (res.affectedRows === 0) {
          throw conflict('สถานะของใบนี้เปลี่ยนไประหว่างอัปโหลด กรุณาโหลดหน้าใหม่');
        }
        return current[0]?.file ?? null;
      });
    } catch (err) {
      await fs.rm(signedPath(fileName), { force: true });
      throw err;
    }
    if (oldFile) await fs.rm(signedPath(oldFile), { force: true });
    // ผู้ขออัปโหลดใบที่เซ็นแล้ว: บอก IT ว่ามีใบรอตรวจ (IT อัปโหลดแทนเองไม่ต้องแจ้ง)
    if (row.employee_id === user.id) {
      await notifyIT(
        {
          kind: 'SIGNED_UPLOADED',
          title: `${row.requester_name} อัปโหลด${kind === 'signed' ? docName(row.request_type) : 'ใบรับ'}ที่เซ็นแล้ว`,
          body: `${row.request_no} · รอตรวจ${row.status === 'PENDING' ? 'และอนุมัติ' : ''}`,
          link: '/handle-request',
        },
        user.id,
      );
    }
    return findRequest(id);
  };

  // เปิดไฟล์ที่เซ็นแล้ว: ผู้ขอ หรือแผนก IT เท่านั้น
  const sendSigned = async (
    req: FastifyRequest<{ Params: { id: number } }>,
    reply: FastifyReply,
    kind: UploadKind,
  ) => {
    const k = UPLOAD_KINDS[kind];
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT request_no, employee_id, ${k.file} AS file, ${k.mime} AS mime FROM device_requests WHERE id = ?`,
      [req.params.id],
    );
    const row = rows[0];
    if (!row || (!canReview(req.user) && row.employee_id !== req.user?.id)) {
      throw notFound('ไม่พบใบขอ');
    }
    if (!row.file) throw notFound(k.missing);

    // ไฟล์ไม่เกิน 8 MB: อ่านทั้งไฟล์เพื่อตรวจว่าไม่ถูกแก้ไขก่อนส่ง
    const stored = await fs.readFile(signedPath(row.file)).catch((err) => {
      if ((err as { code?: string }).code === 'ENOENT') throw notFound('ไม่พบไฟล์เอกสาร');
      throw err;
    });
    const data = decryptFile(stored, path.basename(row.file));
    const ext = path.extname(row.file);
    return reply
      .type(row.mime)
      .header('Content-Disposition', `inline; filename="${row.request_no}-${k.suffix}${ext}"`)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, no-store')
      .send(data);
  };

  const fileRoute = { schema: { params: idParams } };
  const uploadRoute = { config: { anyEmployee: true }, schema: { params: idParams } };

  // ใบเบิกที่เซ็นแล้ว
  app.post<{ Params: { id: number } }>('/:id/signed', uploadRoute, (req) => uploadSigned(req, 'signed'));
  app.get<{ Params: { id: number } }>('/:id/signed', fileRoute, (req, reply) => sendSigned(req, reply, 'signed'));
  // ใบรับที่เซ็นแล้ว (หลังอนุมัติ)
  app.post<{ Params: { id: number } }>('/:id/receipt', uploadRoute, (req) => uploadSigned(req, 'receipt'));
  app.get<{ Params: { id: number } }>('/:id/receipt', fileRoute, (req, reply) => sendSigned(req, reply, 'receipt'));
};

export default requestsRoutes;
