// แสดงแทนเนื้อหาของหน้าที่ใช้ได้เฉพาะแผนก IT (กรณีพิมพ์ URL เข้ามาตรง ๆ เพราะเมนูถูกซ่อนไว้แล้ว)
export function NoPermission({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-amber-500/40 bg-amber-50 p-6 text-sm text-amber-800 shadow-card dark:bg-amber-500/10 dark:text-amber-300">
      <h1 className="text-base font-semibold">{title}</h1>
      <p className="mt-1.5">{children ?? "หน้านี้ใช้ได้เฉพาะแผนก IT เท่านั้น"}</p>
    </section>
  );
}
