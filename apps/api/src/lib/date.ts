/** วันนี้ตามเวลาไทย (YYYY-MM-DD) container อาจตั้งเป็น UTC */
export const todayThai = () => dayThai(0);

/** วันที่ห่างจากวันนี้ n วันตามเวลาไทย (YYYY-MM-DD) */
export const dayThai = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
