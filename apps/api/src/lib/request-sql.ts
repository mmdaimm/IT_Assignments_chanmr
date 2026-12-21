/**
 * ใบเบิก/ยืม (แถวปัจจุบันของ device_requests) ถูกจับคู่แล้ว
 * ใบก่อนมี request_id ดูจากเครื่อง+คนเดียวกันตั้งแต่วันอนุมัติ (เงื่อนไขเดียวกับหน้าจับคู่)
 */
export const PAIRED_SQL = `EXISTS (
  SELECT 1 FROM device_assignments a
   WHERE a.request_id = device_requests.id
      OR (a.device_id = device_requests.receipt_device_id
          AND a.employee_id = device_requests.employee_id
          AND a.assigned_at >= DATE(COALESCE(device_requests.reviewed_at, device_requests.created_at))))`;
