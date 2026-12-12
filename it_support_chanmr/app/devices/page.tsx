import { Suspense } from 'react';
import { getDevices } from '@/lib/api';

// 1. แยกส่วนดึงข้อมูลออกมาเป็น Component ย่อย
async function DevicesContent() {
  const devices = await getDevices();
  return (
    <div>
      {/* นำคอมโพเนนต์ตาราง devices ของคุณมาวางตรงนี้ */}
    </div>
  );
}

// 2. หน้าหลักห่อด้วย <Suspense>
export default function DevicesPage() {
  return (
    <Suspense fallback={<div className="p-6">กำลังโหลดข้อมูลอุปกรณ์...</div>}>
      <DevicesContent />
    </Suspense>
  );
}
