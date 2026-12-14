import type { Device, DeviceType, Employee } from './api';


/////////////////////////DEVICE/////////////////////////
export const DEVICE_TYPES: DeviceType[] = [
  'LAPTOP', 'DESKTOP', 'MONITOR', 'PRINTER', 'NETWORK', 'PHONE',
];

// ชนิดที่มีสเปคคอม (CPU/RAM/VGA/Monitor)
export const COMPUTER_TYPES: DeviceType[] = ['LAPTOP', 'DESKTOP'];

export const DEVICE_STATUS_DOT: Record<Device['status'], string> = {
  AVAILABLE: 'bg-emerald-500 ring-emerald-500/20',
  REPAIR: 'bg-amber-500 ring-amber-500/20',
  RETIRED: 'bg-rose-500 ring-rose-500/20',
};

export const DEVICE_STATUS_LABEL: Record<Device['status'], string> = {
  AVAILABLE: 'พร้อมใช้งาน',
  REPAIR: 'ส่งซ่อม',
  RETIRED: 'ปลดระวาง',
};

/////////////////////////EMPLOYEE/////////////////////////
export const EMPLOYEE_STATUS_DOT: Record<Employee['status'], string> = {
  ACTIVE: 'bg-emerald-500 ring-emerald-500/20',
  INACTIVE: 'bg-rose-500 ring-rose-500/20',
};

export const EMPLOYEE_STATUS_LABEL: Record<Employee['status'], string> = {
  ACTIVE: 'ทำงานอยู่',
  INACTIVE: 'ออกแล้ว',
};