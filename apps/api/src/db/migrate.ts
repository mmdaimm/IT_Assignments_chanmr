import type { FastifyBaseLogger } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '.';
import { assetPrefix } from '../lib/asset-code';
import { decryptText } from '../lib/crypto';

// MySQL ไม่มี ADD COLUMN IF NOT EXISTS จึงเช็กจาก information_schema ก่อน
/** ข้อมูลคอลัมน์จาก information_schema (undefined = ยังไม่มีคอลัมน์นี้) */
async function columnInfo(table: string, column: string) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_TYPE, IS_NULLABLE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  return rows[0] as { COLUMN_TYPE: string; IS_NULLABLE: 'YES' | 'NO' } | undefined;
}

/** คืน true ถ้าเพิ่งเพิ่มคอลัมน์ (ใช้เติมข้อมูลเริ่มต้นแค่ครั้งแรก) */
async function addColumnIfMissing(table: string, column: string, definition: string) {
  if (await columnInfo(table, column)) return false;
  await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  return true;
}

/**
 * เพิ่มค่าให้คอลัมน์ ENUM เฉพาะตอนที่ยังขาด (ไม่ MODIFY ทุกครั้งที่ API เริ่ม)
 * ค่าที่มีอยู่แล้วแต่ไม่อยู่ในรายการ (เช่น migration ใหม่กว่าเพิ่มไว้) ยังเก็บไว้ ไม่ถูกตัดทิ้ง
 * values/rest เป็นค่าคงที่ในโค้ดเท่านั้น ไม่รับจากผู้ใช้
 */
async function addEnumValues(table: string, column: string, values: string[], rest: string) {
  const info = await columnInfo(table, column);
  if (!info) throw new Error(`ไม่พบคอลัมน์ ${table}.${column}`);
  // COLUMN_TYPE เช่น enum('A','B') ค่าใน ENUM ของเราไม่มีเครื่องหมาย '
  const current = [...info.COLUMN_TYPE.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  if (values.every((v) => current.includes(v))) return;
  const merged = [...values, ...current.filter((v) => !values.includes(v))];
  const list = merged.map((v) => `'${v}'`).join(',');
  await pool.query(`ALTER TABLE ${table} MODIFY COLUMN ${column} ENUM(${list}) ${rest}`);
}

/**
 * ให้ created_at เป็น NOT NULL DEFAULT CURRENT_TIMESTAMP เฉพาะตอนที่ยังเป็น NULL ได้
 * แถวเก่าที่ไม่มีค่า (ถ้ามี) เติมเป็นเวลาปัจจุบันก่อน ไม่งั้น MODIFY ไม่ผ่าน
 */
async function makeCreatedAtNotNull(table: string) {
  const info = await columnInfo(table, 'created_at');
  if (!info || info.IS_NULLABLE === 'NO') return;
  await pool.query(`UPDATE ${table} SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL`);
  await pool.query(
    `ALTER TABLE ${table} MODIFY COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`,
  );
}

/** ให้คอลัมน์เป็น NULL ได้ เฉพาะตอนที่ยังเป็น NOT NULL อยู่ */
async function makeNullable(table: string, column: string) {
  const info = await columnInfo(table, column);
  if (!info || info.IS_NULLABLE === 'YES') return;
  await pool.query(`ALTER TABLE ${table} MODIFY COLUMN ${column} ${info.COLUMN_TYPE} NULL`);
}

// ไฟล์ใน database/init รันเฉพาะตอนสร้าง DB ครั้งแรก (volume ว่าง)
// ตารางที่เพิ่มทีหลังจึงต้องสร้างตอน API เริ่มทำงานด้วย
// ทุกคำสั่งต้องรันซ้ำได้โดยไม่เสียหาย (IF NOT EXISTS)
const MIGRATIONS: { name: string; sql?: string; run?: () => Promise<void> }[] = [
  {
    name: 'device_pictures',
    sql: `
      CREATE TABLE IF NOT EXISTS device_pictures (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        device_id  INT UNSIGNED NOT NULL,
        slot_key   VARCHAR(50) NOT NULL,
        file_path  VARCHAR(255) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_device_slot (device_id, slot_key),
        CONSTRAINT fk_pic_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
      )`,
  },
  {
    // บัญชี LINE ที่ผูกกับพนักงาน (1 คน : 1 LINE)
    name: 'employees_line',
    run: async () => {
      await addColumnIfMissing('employees', 'line_user_id', 'VARCHAR(64) NULL UNIQUE');
      await addColumnIfMissing('employees', 'line_display_name', 'VARCHAR(255) NULL');
      await addColumnIfMissing('employees', 'line_picture_url', 'VARCHAR(500) NULL');
      await addColumnIfMissing('employees', 'line_linked_at', 'DATETIME NULL');
    },
  },
  {
    // session ที่ log in อยู่ (เก็บ hash ของ token ไม่เก็บ token จริง)
    name: 'sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash  CHAR(64) PRIMARY KEY,
        employee_id INT UNSIGNED NOT NULL,
        expires_at  DATETIME NOT NULL,
        created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_sessions_employee (employee_id),
        KEY idx_sessions_expires (expires_at),
        CONSTRAINT fk_session_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
      )`,
  },
  {
    // LINE ยืนยันตัวแล้วแต่ยังไม่ได้ผูกกับพนักงาน (รอกรอกรหัส + เบอร์โทร)
    name: 'line_link_requests',
    sql: `
      CREATE TABLE IF NOT EXISTS line_link_requests (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        token_hash   CHAR(64) NOT NULL UNIQUE,
        line_user_id VARCHAR(64) NOT NULL,
        display_name VARCHAR(255) NULL,
        picture_url  VARCHAR(500) NULL,
        attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0,
        expires_at   DATETIME NOT NULL,
        created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
  },
  {
    // ใบคำขอเบิกอุปกรณ์จากหน้า "ขอเบิกอุปกรณ์" (ตรงกับ database/init/01-schema.sql)
    name: 'device_requests',
    sql: `
      CREATE TABLE IF NOT EXISTS device_requests (
        id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_no     VARCHAR(30)  NOT NULL UNIQUE,          -- REQ-YYYYMMDD-XXXXXX
        employee_id    INT UNSIGNED NOT NULL,
        requester_name VARCHAR(201) NOT NULL,
        employee_code  VARCHAR(20)  NOT NULL,
        department     VARCHAR(100) NULL,
        location       VARCHAR(100) NULL,
        phone          VARCHAR(20)  NULL,
        request_type   ENUM('WITHDRAW','BORROW','RETURN','TRANSFER') NOT NULL DEFAULT 'WITHDRAW',
        device_type    VARCHAR(100) NOT NULL,
        quantity       SMALLINT UNSIGNED NOT NULL,
        needed_date    DATE NOT NULL,
        return_due     DATE NULL,                              -- กำหนดคืน (เฉพาะคำขอยืม)
        details        TEXT NULL,
        programs       TEXT NULL,
        status         ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
        created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_requests_employee (employee_id),
        CONSTRAINT fk_request_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
      )`,
  },
  {
    // ผู้ขอยกเลิกใบขอเบิกของตัวเองได้ (เก็บใบไว้ แค่เปลี่ยนสถานะ)
    name: 'device_requests_cancel',
    run: async () => {
      await addEnumValues(
        'device_requests',
        'status',
        ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
        "NOT NULL DEFAULT 'PENDING'",
      );
      await addColumnIfMissing('device_requests', 'cancelled_at', 'DATETIME NULL');
    },
  },
  {
    // ใบขอเบิกที่ผู้ขอเซ็นแล้วอัปโหลดกลับมา (ไฟล์อยู่ใน uploads/requests ไม่เปิดผ่าน /uploads/)
    name: 'device_requests_signed',
    run: async () => {
      await addColumnIfMissing('device_requests', 'signed_file', 'VARCHAR(255) NULL');
      await addColumnIfMissing('device_requests', 'signed_mime', 'VARCHAR(50) NULL');
      await addColumnIfMissing('device_requests', 'signed_uploaded_at', 'DATETIME NULL');
    },
  },
  {
    // แผนก IT ตรวจใบขอเบิก: ใครดำเนินการ เมื่อไร และเหตุผล
    name: 'device_requests_review',
    run: async () => {
      await addColumnIfMissing('device_requests', 'reviewed_by', 'INT UNSIGNED NULL');
      await addColumnIfMissing('device_requests', 'reviewed_by_name', 'VARCHAR(201) NULL');
      await addColumnIfMissing('device_requests', 'reviewed_at', 'DATETIME NULL');
      await addColumnIfMissing('device_requests', 'review_note', 'VARCHAR(255) NULL');
    },
  },
  {
    // ตำแหน่งของผู้ขอ (กรอกในใบขอเบิก แสดงในเอกสาร)
    name: 'device_requests_position',
    run: async () => {
      await addColumnIfMissing('device_requests', 'position', 'VARCHAR(100) NULL AFTER department');
    },
  },
  {
    // แบบฟอร์มจริง "ใบเบิก อัพเกรด คอมพิวเตอร์และอุปกรณ์": เพิ่มประเภทขออัพเกรด, ตัดจำนวน/วันที่ต้องการใช้ออกจากฟอร์ม
    // (ใบเก่ายังเก็บค่าเดิมไว้) และใบรับ: IT กรอกรายละเอียดอุปกรณ์ตอนอนุมัติ ผู้ขอพิมพ์ไปเซ็นแล้วอัปโหลดกลับ
    name: 'device_requests_receipt',
    run: async () => {
      await addEnumValues(
        'device_requests',
        'request_type',
        ['WITHDRAW', 'UPGRADE', 'BORROW', 'RETURN', 'TRANSFER'],
        "NOT NULL DEFAULT 'WITHDRAW'",
      );
      await makeNullable('device_requests', 'quantity');
      await makeNullable('device_requests', 'needed_date');
      // เติมอีเมลให้ใบเก่าครั้งเดียวตอนเพิ่มคอลัมน์
      // (ใบหลังจากนั้นเก็บอีเมล ณ วันที่ขอ ห้ามเติมทับภายหลัง)
      if (await addColumnIfMissing('device_requests', 'email', 'VARCHAR(255) NULL AFTER phone')) {
        await pool.query(
          `UPDATE device_requests r JOIN employees e ON e.id = r.employee_id
           SET r.email = e.email WHERE r.email IS NULL`,
        );
      }
      await addColumnIfMissing('device_requests', 'receipt_device_name', 'VARCHAR(150) NULL');
      await addColumnIfMissing('device_requests', 'receipt_brand', 'VARCHAR(100) NULL');
      await addColumnIfMissing('device_requests', 'receipt_model', 'VARCHAR(100) NULL');
      await addColumnIfMissing('device_requests', 'receipt_serial', 'VARCHAR(100) NULL');
      await addColumnIfMissing('device_requests', 'receipt_code', 'VARCHAR(100) NULL');
      await addColumnIfMissing('device_requests', 'receipt_spec', 'VARCHAR(255) NULL');
      await addColumnIfMissing('device_requests', 'receipt_upgrade_items', 'TEXT NULL');
      await addColumnIfMissing('device_requests', 'receipt_file', 'VARCHAR(255) NULL');
      await addColumnIfMissing('device_requests', 'receipt_mime', 'VARCHAR(50) NULL');
      await addColumnIfMissing('device_requests', 'receipt_uploaded_at', 'DATETIME NULL');
    },
  },
  {
    // อุปกรณ์ในคลังที่ IT เลือกมาใส่ใบรับตอนอนุมัติ (อ้างอิงเท่านั้น ไม่จับคู่ให้อัตโนมัติ ไม่ทำ FK)
    name: 'device_requests_receipt_device',
    run: async () => {
      await addColumnIfMissing('device_requests', 'receipt_device_id', 'INT UNSIGNED NULL AFTER review_note');
    },
  },
  {
    // log การใช้งาน (ตรงกับ database/init/01-schema.sql)
    name: 'activity_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS activity_logs (
        id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        -- ผู้ใช้ (เก็บรหัส/ชื่อ ณ ตอนนั้นไว้ด้วย ไม่ทำ FK ลบพนักงานแล้วประวัติยังอยู่)
        employee_id   INT UNSIGNED NULL,
        employee_code VARCHAR(20)  NULL,
        employee_name VARCHAR(201) NULL,
        action        ENUM('LOGIN','LOGOUT','CREATE','UPDATE','DELETE','VIEW') NOT NULL,
        description   VARCHAR(255) NOT NULL,                 -- เช่น 'แก้ไขอุปกรณ์ #12', 'อนุมัติใบขอเบิก #3'
        method        VARCHAR(10)  NULL,
        path          VARCHAR(255) NULL,
        status_code   SMALLINT UNSIGNED NULL,                -- 4xx/5xx = ทำไม่สำเร็จ (เช่น 403 ไม่มีสิทธิ์)
        ip            VARCHAR(45)  NULL,
        user_agent    VARCHAR(255) NULL,                     -- browser/อุปกรณ์ที่ใช้
        created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_activity_employee (employee_id, created_at),
        KEY idx_activity_created (created_at)
      )`,
  },
  {
    // หมวด SOFTWARE ในหน้า Setting (รายชื่อโปรแกรม ใช้เป็นชื่ออุปกรณ์ประเภท SOFTWARE)
    name: 'setting_options_software',
    run: async () => {
      await addEnumValues(
        'setting_options',
        'category',
        ['DEVICE_TYPE', 'DEPARTMENT', 'LOCATION', 'CPU', 'RAM', 'HDD', 'VGA', 'MONITOR', 'SOFTWARE'],
        'NOT NULL',
      );
    },
  },
  {
    // devices.picture เป็นคอลัมน์เก่า (รูปเดียว) ไม่ได้ใช้แล้ว รูปทั้งหมดเก็บใน device_pictures
    name: 'devices_drop_picture',
    run: async () => {
      if (await columnInfo('devices', 'picture')) {
        await pool.query('ALTER TABLE devices DROP COLUMN picture');
      }
    },
  },
  {
    // ติ๊ก "เป็นซอฟต์แวร์" ได้ในหน้า Setting แทนการเทียบชื่อประเภท 'SOFTWARE' ในโค้ด
    // เพิ่มคอลัมน์ครั้งแรก: ติ๊กให้ประเภทชื่อ SOFTWARE ที่มีอยู่แล้ว (ทำครั้งเดียว ผู้ใช้แก้ทีหลังได้)
    name: 'setting_options_is_software',
    run: async () => {
      const added = await addColumnIfMissing(
        'setting_options',
        'is_software',
        'BOOLEAN NOT NULL DEFAULT FALSE AFTER has_specs',
      );
      if (added) {
        await pool.query(
          "UPDATE setting_options SET is_software = TRUE WHERE category = 'DEVICE_TYPE' AND value = 'SOFTWARE'",
        );
      }
    },
  },
  {
    // ขั้นตอนใหม่: IT ออกใบเบิก (ใส่รายละเอียดอุปกรณ์) ก่อนผู้ขอพิมพ์ไปเซ็น ใบเบิกแบบใหม่รวมส่วนรับมอบแล้ว ไม่มีใบรับแยก
    name: 'device_requests_issue',
    run: async () => {
      await addColumnIfMissing('device_requests', 'issued_by', 'INT UNSIGNED NULL AFTER review_note');
      await addColumnIfMissing('device_requests', 'issued_by_name', 'VARCHAR(201) NULL AFTER issued_by');
      await addColumnIfMissing('device_requests', 'issued_at', 'DATETIME NULL AFTER issued_by_name');
    },
  },
  {
    // อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง (ติ๊กตอนออกใบเบิก แสดงในส่วนรับมอบของใบ)
    name: 'device_requests_accessories',
    run: async () => {
      await addColumnIfMissing(
        'device_requests',
        'receipt_accessories',
        "SET('ADAPTER','MOUSE','KEYBOARD','BAG') NULL AFTER receipt_spec",
      );
    },
  },
  {
    // ขออัพเกรด: ผู้ขอเลือกอุปกรณ์ที่ตัวเองถืออยู่ (อ้างอิงเท่านั้น ไม่ทำ FK เหมือน receipt_device_id)
    name: 'device_requests_upgrade_device',
    run: async () => {
      await addColumnIfMissing('device_requests', 'upgrade_device_id', 'INT UNSIGNED NULL AFTER device_type');
    },
  },
  {
    // ขออัพเกรดอุปกรณ์ที่ไม่มีในรายชื่ออุปกรณ์: ผู้ขอกรอกชื่อ/S/N เอง
    name: 'device_requests_upgrade_device_manual',
    run: async () => {
      await addColumnIfMissing('device_requests', 'upgrade_device_name', 'VARCHAR(150) NULL AFTER upgrade_device_id');
      await addColumnIfMissing('device_requests', 'upgrade_device_serial', 'VARCHAR(100) NULL AFTER upgrade_device_name');
    },
  },
  {
    // ประวัติการเปลี่ยนสเปคอุปกรณ์จากการอนุมัติใบขออัพเกรด (ตรงกับ database/init/01-schema.sql)
    name: 'device_upgrades',
    sql: `
      CREATE TABLE IF NOT EXISTS device_upgrades (
        id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        device_id        INT UNSIGNED NOT NULL,
        request_id       INT UNSIGNED NULL,                    -- ใบขออัพเกรดที่ทำให้เปลี่ยน
        field            ENUM('cpu','vga','ram','hdd','monitor') NOT NULL,
        old_value        VARCHAR(100) NULL,
        new_value        VARCHAR(100) NULL,
        upgraded_by      INT UNSIGNED NULL,
        upgraded_by_name VARCHAR(201) NULL,
        upgraded_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_upgrades_device (device_id, upgraded_at),
        CONSTRAINT fk_upgrade_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
        CONSTRAINT fk_upgrade_request FOREIGN KEY (request_id) REFERENCES device_requests(id) ON DELETE SET NULL
      )`,
  },
  {
    // ช่อง "ผลการรับมอบ" ในใบ (ครบถ้วน/ไม่ครบ/พบปัญหา) IT เลือกตอนออกใบคืน
    name: 'device_requests_receipt_result',
    run: async () => {
      await addColumnIfMissing(
        'device_requests',
        'receipt_result',
        "ENUM('COMPLETE','INCOMPLETE','PROBLEM') NULL AFTER receipt_accessories",
      );
    },
  },
  {
    // การจับคู่จากใบขอ (อ้างอิงเท่านั้น ไม่ทำ FK) + กำหนดคืนของการยืม
    name: 'device_assignments_borrow',
    run: async () => {
      await addColumnIfMissing('device_assignments', 'request_id', 'INT UNSIGNED NULL AFTER note');
      await addColumnIfMissing('device_assignments', 'due_date', 'DATE NULL AFTER request_id');
    },
  },
  {
    // ใบขอคืนผูกกับการจับคู่ที่ผู้ขอถืออยู่ตอนส่งใบ (กันใบคืนเก่าไปจับกับการจับคู่ครั้งใหม่ของเครื่องเดิม)
    name: 'device_requests_return_assignment',
    run: async () => {
      const added = await addColumnIfMissing(
        'device_requests',
        'return_assignment_id',
        'INT UNSIGNED NULL AFTER upgrade_device_serial',
      );
      if (!added) return;
      // ใบคืนที่มีอยู่แล้ว: ใช้การจับคู่ล่าสุดของเครื่อง+ผู้ขอที่เริ่มก่อนหรือในวันที่ส่งใบ
      await pool.query(`
        UPDATE device_requests r
           SET return_assignment_id = (
                 SELECT a.id FROM device_assignments a
                  WHERE a.device_id = r.upgrade_device_id AND a.employee_id = r.employee_id
                    AND a.assigned_at <= DATE(r.created_at)
                  ORDER BY a.assigned_at DESC, a.id DESC LIMIT 1)
         WHERE r.request_type = 'RETURN' AND r.return_assignment_id IS NULL`);
    },
  },
  {
    // IT ปิดใบเก่าที่เอกสารที่เซ็นไม่ครบ (ยกเว้นเอกสาร) เก็บว่าใคร เมื่อไร เพราะอะไร
    name: 'device_requests_docs_waived',
    run: async () => {
      await addColumnIfMissing('device_requests', 'docs_waived_by', 'INT UNSIGNED NULL');
      await addColumnIfMissing('device_requests', 'docs_waived_by_name', 'VARCHAR(201) NULL');
      await addColumnIfMissing('device_requests', 'docs_waived_at', 'DATETIME NULL');
      await addColumnIfMissing('device_requests', 'docs_waived_note', 'VARCHAR(255) NULL');
    },
  },
  {
    // ประวัติการเปลี่ยนกำหนดคืนของการยืม (ตรงกับ database/init/01-schema.sql)
    name: 'assignment_due_changes',
    sql: `
      CREATE TABLE IF NOT EXISTS assignment_due_changes (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        assignment_id   INT UNSIGNED NOT NULL,
        old_due         DATE NOT NULL,
        new_due         DATE NOT NULL,
        reason          VARCHAR(255) NOT NULL,
        changed_by      INT UNSIGNED NULL,                     -- IT ที่เปลี่ยน (ไม่ทำ FK ลบพนักงานได้โดยประวัติยังอยู่)
        changed_by_name VARCHAR(201) NULL,
        changed_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_due_changes_assignment (assignment_id, id),
        CONSTRAINT fk_due_change_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
      )`,
  },
  {
    // จำนวนครั้งที่กรอกผิดตอนผูก LINE นับต่อบัญชี LINE (ตรงกับ database/init/01-schema.sql)
    name: 'line_link_attempts',
    sql: `
      CREATE TABLE IF NOT EXISTS line_link_attempts (
        line_user_id VARCHAR(64) PRIMARY KEY,
        attempts     TINYINT UNSIGNED NOT NULL,
        last_at      DATETIME NOT NULL                          -- ครั้งล่าสุดที่นับ (ครบแล้วไม่ขยับ = เริ่มนับเวลาพัก)
      )`,
  },
  {
    // ข้อความที่เข้ารหัสยาวกว่าเดิม (lib/crypto.ts) ขยายคอลัมน์ก่อนเข้ารหัสข้อมูลเดิม
    // ชื่ออัตโนมัติที่เป็น TeamViewer ID เปลี่ยนเป็นประเภทอุปกรณ์ ไม่ให้เลขนั้นค้างแบบไม่เข้ารหัส
    name: 'encrypted_columns',
    run: async () => {
      for (const [table, column, type] of [
        ['employees', 'phone', 'varchar(512)'],
        ['device_requests', 'phone', 'varchar(512)'],
        ['devices', 'teamview_id', 'varchar(512)'],
        ['devices', 'notes', 'mediumtext'],
      ]) {
        const info = await columnInfo(table, column);
        if (info && info.COLUMN_TYPE.toLowerCase() !== type) {
          await pool.query(`ALTER TABLE ${table} MODIFY COLUMN ${column} ${type} NULL`);
        }
      }
      await pool.query(
        'UPDATE devices SET device_name = device_type, updated_at = updated_at WHERE device_name = teamview_id',
      );
    },
  },
  {
    // IT ขอให้ผู้ขออัปโหลดใบที่เซ็นใหม่ (ไฟล์ผิด/ไม่ชัด/ไม่ได้เซ็น) เก็บเหตุผลครั้งล่าสุด
    name: 'device_requests_reupload',
    run: async () => {
      await addColumnIfMissing('device_requests', 'reupload_note', 'VARCHAR(255) NULL');
      await addColumnIfMissing('device_requests', 'reupload_by_name', 'VARCHAR(201) NULL');
      await addColumnIfMissing('device_requests', 'reupload_at', 'DATETIME NULL');
    },
  },
  {
    // รหัสทรัพย์สิน (สติกเกอร์ QR) เครื่องเดิมได้รหัสตามลำดับที่เพิ่มเข้าระบบ
    name: 'devices_asset_code',
    run: async () => {
      await addColumnIfMissing('devices', 'asset_code', 'VARCHAR(30) NULL UNIQUE AFTER id');
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, device_type FROM devices WHERE asset_code IS NULL ORDER BY id',
      );
      if (rows.length === 0) return;
      const [codes] = await pool.query<RowDataPacket[]>(
        'SELECT asset_code FROM devices WHERE asset_code IS NOT NULL',
      );
      const used = new Set(codes.map((r) => String(r.asset_code).toUpperCase()));
      const next = new Map<string, number>();
      for (const { id, device_type } of rows) {
        const prefix = assetPrefix(device_type);
        let n = next.get(prefix) ?? 0;
        let code: string;
        do code = `${prefix}-${String(++n).padStart(4, '0')}`;
        while (used.has(code));
        next.set(prefix, n);
        await pool.query('UPDATE devices SET asset_code = ?, updated_at = updated_at WHERE id = ?', [code, id]);
      }
    },
  },
  {
    // แจ้งซ่อม (REPAIR): IT รับเรื่องแล้วเมื่อไร โดยใคร
    // ใบคืนที่ IT ออกแทนพนักงาน (ลาออก / log in ไม่ได้): IT คนไหนเป็นคนสร้าง
    name: 'device_requests_repair_on_behalf',
    run: async () => {
      await addEnumValues(
        'device_requests',
        'request_type',
        ['WITHDRAW', 'UPGRADE', 'BORROW', 'RETURN', 'TRANSFER', 'REPAIR'],
        "NOT NULL DEFAULT 'WITHDRAW'",
      );
      await addColumnIfMissing('device_requests', 'repair_accepted_at', 'DATETIME NULL');
      await addColumnIfMissing('device_requests', 'repair_accepted_by_name', 'VARCHAR(201) NULL');
      await addColumnIfMissing('device_requests', 'on_behalf_by', 'INT UNSIGNED NULL');
      await addColumnIfMissing('device_requests', 'on_behalf_by_name', 'VARCHAR(201) NULL');
    },
  },
  {
    // แจ้งเตือนในเว็บ (ตรงกับ database/init/01-schema.sql)
    name: 'notifications',
    sql: `
      CREATE TABLE IF NOT EXISTS notifications (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        employee_id INT UNSIGNED NOT NULL,
        kind        VARCHAR(30)  NOT NULL,
        title       VARCHAR(200) NOT NULL,
        body        VARCHAR(255) NULL,
        link        VARCHAR(255) NULL,                     -- หน้าที่กดแล้วไป (path ในเว็บ)
        dedupe_key  VARCHAR(100) NULL,
        read_at     DATETIME NULL,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_notification_dedupe (employee_id, dedupe_key),
        KEY idx_notifications_employee (employee_id, id),
        CONSTRAINT fk_notification_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
      )`,
  },
  {
    // พนักงานขอขยายเวลายืม (ตรงกับ database/init/01-schema.sql)
    name: 'due_extension_requests',
    sql: `
      CREATE TABLE IF NOT EXISTS due_extension_requests (
        id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        assignment_id    INT UNSIGNED NOT NULL,
        employee_id      INT UNSIGNED NOT NULL,
        old_due          DATE NOT NULL,
        new_due          DATE NOT NULL,
        reason           VARCHAR(255) NOT NULL,
        status           ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
        reviewed_by      INT UNSIGNED NULL,                -- IT ที่ตรวจ (ไม่ทำ FK)
        reviewed_by_name VARCHAR(201) NULL,
        reviewed_at      DATETIME NULL,
        review_note      VARCHAR(255) NULL,
        created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_extension_assignment (assignment_id, status),
        KEY idx_extension_status (status, id),
        CONSTRAINT fk_extension_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
      )`,
  },
  {
    // created_at ทุกตารางต้องมีค่าเสมอ (ตรงกับ database/init/01-schema.sql)
    name: 'created_at_not_null',
    run: async () => {
      for (const table of ['sessions', 'line_link_requests', 'device_pictures', 'device_requests']) {
        await makeCreatedAtNotNull(table);
      }
    },
  },
  {
    // ใบเบิก/ยืมที่ขอหลายเครื่อง: เครื่องที่ 2 เป็นต้นไป (ตรงกับ database/init/01-schema.sql)
    name: 'device_request_items',
    sql: `
      CREATE TABLE IF NOT EXISTS device_request_items (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_id  INT UNSIGNED NOT NULL,
        item_no     SMALLINT UNSIGNED NOT NULL,
        device_id   INT UNSIGNED NOT NULL,
        device_name VARCHAR(150) NULL,
        brand       VARCHAR(100) NULL,
        model       VARCHAR(100) NULL,
        serial      VARCHAR(100) NULL,
        code        VARCHAR(100) NULL,
        spec        VARCHAR(255) NULL,
        created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_request_item (request_id, item_no),
        KEY idx_request_items_device (device_id),
        CONSTRAINT fk_request_item_request FOREIGN KEY (request_id) REFERENCES device_requests(id) ON DELETE CASCADE
      )`,
    // DB ที่สร้างตารางนี้ก่อนมีคอลัมน์สเปค
    run: async () => {
      await addColumnIfMissing('device_request_items', 'spec', 'VARCHAR(255) NULL AFTER code');
    },
  },
  {
    // ไม่จำกัดจำนวนเครื่องต่อใบแล้ว (เดิมสูงสุด 10) ลำดับเครื่องเกิน 255 ได้
    name: 'request_item_no_smallint',
    run: async () => {
      const info = await columnInfo('device_request_items', 'item_no');
      if (!info || info.COLUMN_TYPE.startsWith('smallint')) return;
      await pool.query('ALTER TABLE device_request_items MODIFY COLUMN item_no SMALLINT UNSIGNED NOT NULL');
    },
  },
  {
    // ใบโอนย้าย: ผู้รับโอน (ค่า ณ วันที่ขอ) เครื่องที่โอนเก็บใน device_request_items
    name: 'transfer_request',
    run: async () => {
      await addColumnIfMissing('device_requests', 'transfer_to_id', 'INT UNSIGNED NULL AFTER return_assignment_id');
      await addColumnIfMissing('device_requests', 'transfer_to_name', 'VARCHAR(201) NULL AFTER transfer_to_id');
      await addColumnIfMissing('device_requests', 'transfer_to_code', 'VARCHAR(20) NULL AFTER transfer_to_name');
      await addColumnIfMissing(
        'device_requests',
        'transfer_to_department',
        'VARCHAR(100) NULL AFTER transfer_to_code',
      );
    },
  },
  {
    // คอมประกอบ (Computer PC) ที่ยี่ห้อ/รุ่นไม่ครบ ใช้เลข TeamViewer เป็นชื่อ (กติกาเดียวกับหน้าเว็บ getDeviceDisplayName)
    // เครื่องที่บันทึกไว้ก่อนเปลี่ยนกติกา ชื่อยังเป็นแบบเดิม · รันซ้ำได้ (แก้เฉพาะชื่อที่ยังไม่ตรง)
    // teamview_id เข้ารหัสอยู่ จึงต้องถอดใน Node ไม่ใช้ UPDATE ตรง ๆ
    name: 'computer_pc_teamviewer_name',
    run: async () => {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT id, device_name, teamview_id FROM devices
          WHERE LOWER(TRIM(device_type)) REGEXP '^computer[[:space:]]+pc$'
            AND teamview_id IS NOT NULL AND teamview_id <> ''
            AND NOT (COALESCE(TRIM(brand), '') <> '' AND COALESCE(TRIM(model), '') <> '')`,
      );
      for (const row of rows) {
        let teamviewer: string;
        try {
          teamviewer = decryptText(row.teamview_id, 'devices.teamview_id').trim();
        } catch {
          continue; // ถอดรหัสไม่ได้ (ข้อมูลเสีย) ข้ามเครื่องนี้ ไม่ให้ API เปิดไม่ขึ้น
        }
        if (!teamviewer || teamviewer === row.device_name) continue;
        await pool.query('UPDATE devices SET device_name = ? WHERE id = ?', [teamviewer.slice(0, 100), row.id]);
      }
    },
  },
  {
    // กลุ่มสเปค: ตัวเลือก CPU/RAM/HDD/VGA/จอ ของคอมกับมือถือแยกกัน (routes/settings.ts)
    // เพิ่มคอลัมน์ครั้งแรก: ประเภทที่ติ๊กมีสเปคอยู่แล้วชื่อคล้ายมือถือ/แท็บเล็ต = MOBILE ที่เหลือ = COMPUTER
    // ตัวเลือกสเปคที่อุปกรณ์ใช้อยู่แค่กลุ่มเดียว = กลุ่มนั้น ใช้หลายกลุ่มหรือยังไม่มีใครใช้ = ทุกกลุ่ม (NULL)
    name: 'setting_options_spec_group',
    run: async () => {
      const added = await addColumnIfMissing(
        'setting_options',
        'spec_group',
        "ENUM('COMPUTER','MOBILE') NULL AFTER has_specs",
      );
      if (!added) return;
      await pool.query(
        `UPDATE setting_options
            SET spec_group = IF(LOWER(value) REGEXP 'mobile|phone|tablet|ipad|โทรศัพท์|มือถือ|แท็บเล็ต', 'MOBILE', 'COMPUTER')
          WHERE category = 'DEVICE_TYPE' AND has_specs`,
      );
      const columns = { CPU: 'cpu', RAM: 'ram', HDD: 'hdd', VGA: 'vga', MONITOR: 'monitor' } as const;
      for (const [category, column] of Object.entries(columns)) {
        await pool.query(
          `UPDATE setting_options o
             JOIN (
               SELECT d.${column} AS value, MIN(t.spec_group) AS spec_group
                 FROM devices d
                 JOIN setting_options t
                   ON t.category = 'DEVICE_TYPE' AND t.value = d.device_type AND t.spec_group IS NOT NULL
                WHERE d.${column} IS NOT NULL
                GROUP BY d.${column}
               HAVING COUNT(DISTINCT t.spec_group) = 1
             ) used ON used.value = o.value
              SET o.spec_group = used.spec_group
            WHERE o.category = ?`,
          [category],
        );
      }
    },
  },
  {
    // สถานะตัวเลือก: ปิดใช้งาน = ไม่แสดงให้เลือก (เช่น สถานที่/ไซต์งานที่โครงการเสร็จแล้ว) ข้อมูลเดิมยังอยู่
    name: 'setting_options_is_active',
    run: async () => {
      await addColumnIfMissing('setting_options', 'is_active', 'BOOLEAN NOT NULL DEFAULT TRUE AFTER is_software');
    },
  },
  {
    // จับคู่กับไซต์งาน (เช่น router ที่ติดตั้งที่ไซต์) แทนพนักงาน: ไม่มีคนเซ็นรับ
    // แถวหนึ่งมีพนักงาน (employee_id) หรือไซต์ (site_location) อย่างใดอย่างหนึ่ง ตรวจใน routes/assignments.ts
    // คืนจากไซต์: เก็บสภาพตอนรับและ IT ที่รับเครื่อง
    name: 'device_assignments_site',
    run: async () => {
      const emp = await columnInfo('device_assignments', 'employee_id');
      if (emp?.IS_NULLABLE === 'NO') {
        await pool.query('ALTER TABLE device_assignments MODIFY COLUMN employee_id INT UNSIGNED NULL');
      }
      if (await addColumnIfMissing('device_assignments', 'site_location', 'VARCHAR(100) NULL AFTER employee_id')) {
        await pool.query('ALTER TABLE device_assignments ADD KEY idx_site_location (site_location)');
      }
      await addColumnIfMissing('device_assignments', 'site_spot', 'VARCHAR(100) NULL AFTER site_location');
      await addColumnIfMissing('device_assignments', 'site_requester', 'VARCHAR(100) NULL AFTER site_spot');
      await addColumnIfMissing(
        'device_assignments',
        'return_condition',
        "ENUM('GOOD','DAMAGED','LOST') NULL AFTER returned_at",
      );
      await addColumnIfMissing('device_assignments', 'returned_by', 'INT UNSIGNED NULL AFTER return_condition');
      await addColumnIfMissing('device_assignments', 'returned_by_name', 'VARCHAR(201) NULL AFTER returned_by');
    },
  },
  {
    // เลขรหัสทรัพย์สินล่าสุดที่เคยออกของแต่ละตัวย่อ (เช่น NB → 12)
    // ลบเครื่องเลขล่าสุดไปแล้ว เครื่องใหม่ต้องไม่ได้เลขเดิม (สติกเกอร์ QR เก่าจะชี้ผิดเครื่อง)
    name: 'asset_code_counters',
    sql: `
      CREATE TABLE IF NOT EXISTS asset_code_counters (
        prefix   VARCHAR(10)  NOT NULL PRIMARY KEY,
        last_no  INT UNSIGNED NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  },
];

/**
 * สร้างตารางที่ยังไม่มี ถ้า DB ยังไม่พร้อม (เช่นยังไม่เปิด) จะ log ไว้แล้วให้ API ทำงานต่อ
 * /health จะบอกว่า DB down และ migration จะรันใหม่ตอน restart API ครั้งถัดไป
 */
export async function runMigrations(log: FastifyBaseLogger) {
  for (const m of MIGRATIONS) {
    try {
      if (m.sql) await pool.query(m.sql);
      if (m.run) await m.run();
    } catch (err) {
      log.error({ err, migration: m.name }, 'migration ไม่สำเร็จ');
      return;
    }
  }
  log.info('migrations ok');
}
