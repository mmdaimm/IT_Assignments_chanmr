/** "2026-09-29" → "29/09/2026", "2026-09-28 13:16" → "28/09/2026 13:16", ว่าง → "-" */
export function formatDate(value: string | null): string {
  if (!value) return "-";
  const [date, time] = value.split(" ");
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}${time ? ` ${time}` : ""}`;
}
