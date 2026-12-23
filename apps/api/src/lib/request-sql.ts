/* ========================================================================== */
/* เงื่อนไข SQL ของเครื่องในใบเบิก/ยืม                                            */
/* ใบหนึ่งมีได้หลายเครื่อง: เครื่องแรกอยู่ที่ device_requests.receipt_device_id          */
/* เครื่องที่ 2 เป็นต้นไปอยู่ที่ device_request_items (มีเฉพาะใบที่ขอมากกว่า 1 เครื่อง)    */
/* ใบโอนย้ายก็เก็บเครื่องใน device_request_items แต่เป็นเครื่องที่ผู้ขอถืออยู่ ไม่ใช่เครื่องจากคลัง */
/* จึงไม่นับในเงื่อนไขการจอง/จับคู่ของใบเบิก/ยืม (REQUEST_DEVICE_SQL)                    */
/* ========================================================================== */

/**
 * เครื่อง devExpr ของใบ (alias r) ถูกจับคู่ให้ผู้ขอแล้ว
 * = การจับคู่ที่อ้างใบนี้ หรือ (ใบก่อนมี request_id) จับคู่เครื่อง+คนเดียวกันตั้งแต่วันอนุมัติ
 * devExpr / r เป็นชื่อคอลัมน์คงที่ในโค้ดเท่านั้น ไม่รับจากผู้ใช้
 */
export const devicePairedSql = (devExpr: string, r = 'device_requests') => `EXISTS (
  SELECT 1 FROM device_assignments a
   WHERE a.device_id = ${devExpr} AND a.employee_id = ${r}.employee_id
     AND (a.request_id = ${r}.id
          OR a.assigned_at >= DATE(COALESCE(${r}.reviewed_at, ${r}.created_at))))`;

/** ใบเบิก/ยืม (แถวปัจจุบันของ device_requests) จับคู่ครบทุกเครื่องแล้ว */
export const PAIRED_SQL = `(${devicePairedSql('device_requests.receipt_device_id')}
  AND NOT EXISTS (SELECT 1 FROM device_request_items i
                   WHERE i.request_id = device_requests.id AND NOT ${devicePairedSql('i.device_id')}))`;

/** ใบเบิก/ยืม (แถวปัจจุบันของ device_requests) จับคู่ไปแล้วอย่างน้อย 1 เครื่อง */
export const ANY_PAIRED_SQL = `(${devicePairedSql('device_requests.receipt_device_id')}
  OR EXISTS (SELECT 1 FROM device_request_items i
              WHERE i.request_id = device_requests.id AND ${devicePairedSql('i.device_id')}))`;

/**
 * ใบเบิก/ยืมที่มีเครื่องนี้อยู่ (เครื่องแรกหรือเครื่องเพิ่ม) ใช้เป็นตาราง x (request_id, device_id)
 * ต้องส่ง device_id เป็นพารามิเตอร์ 2 ตัวติดกัน (ไม่รวมใบโอนย้าย)
 */
export const REQUEST_DEVICE_SQL = `(
  SELECT id AS request_id, receipt_device_id AS device_id FROM device_requests WHERE receipt_device_id = ?
  UNION ALL
  SELECT i.request_id, i.device_id FROM device_request_items i
    JOIN device_requests t ON t.id = i.request_id AND t.request_type <> 'TRANSFER'
   WHERE i.device_id = ?)`;
