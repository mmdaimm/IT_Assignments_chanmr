"use client";

import { useRef, useState } from "react";
import { DownloadIcon, UploadIcon } from "@/components/ui/icons";
import { FormError } from "@/components/ui/form-fields";
import { ModalShell } from "@/components/ui/management-views";
import type { ImportSummary } from "@/lib/api";
import type { ImportResult, ImportRow } from "@/lib/import";
import { errorMessage } from "@/lib/utils";
import { downloadXlsx } from "@/lib/xlsx";
import { readXlsx, type SheetRow } from "@/lib/xlsx-read";

const PREVIEW_ROWS = 200;

const SECONDARY =
  "inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50";
const PRIMARY =
  "inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";

// แถวผิดขึ้นก่อน แล้วแถวที่มีข้อสังเกต จะได้ไม่ต้องไล่หาในตารางยาว
const weight = (r: ImportRow<unknown>) =>
  r.errors.length > 0 ? 0 : r.notes.length > 0 ? 1 : 2;

/**
 * นำเข้าจาก Excel: เลือกไฟล์ → ตรวจทุกแถวและแสดงตัวอย่าง → ยืนยันจึงบันทึก
 * มีแถวผิดแม้แถวเดียว = ยังนำเข้าไม่ได้ (แก้ในไฟล์แล้วเลือกใหม่)
 */
export function ImportDialog<T>({
  noun,
  unit,
  columns,
  parse,
  save,
  onClose,
}: {
  /** เช่น "พนักงาน" */
  noun: string;
  /** ลักษณนาม เช่น "คน" */
  unit: string;
  columns: { header: string; required?: boolean }[];
  parse: (sheet: SheetRow[]) => ImportResult<T>;
  /** บันทึกแถวใหม่ทั้งหมดในครั้งเดียว (สำเร็จทั้งหมด หรือไม่บันทึกเลย) */
  save: (rows: T[]) => Promise<ImportSummary>;
  onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<ImportSummary | null>(null);
  // กันกดยืนยันซ้ำก่อนปุ่มถูกปิด (อุปกรณ์ที่ไม่มี Serial จะเพิ่มซ้ำสองชุด)
  const sending = useRef(false);

  const rows = result?.rows ?? [];
  const bad = rows.filter((r) => r.errors.length > 0).length;
  const exists = rows.filter((r) => r.errors.length === 0 && r.exists).length;
  const fresh = rows.filter((r) => r.errors.length === 0 && !r.exists);
  const ordered = [...rows].sort((a, b) => weight(a) - weight(b) || a.number - b.number);
  const count = (n: number) => `${n.toLocaleString()} ${unit}`;

  const close = () => {
    if (!busy) onClose();
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);
    setBusy(true);
    try {
      setResult(parse(await readXlsx(file)));
    } catch (err) {
      setError(errorMessage(err, "อ่านไฟล์ไม่สำเร็จ"));
    } finally {
      setBusy(false);
      // ล้างค่า ให้เลือกไฟล์ชื่อเดิมที่แก้แล้วซ้ำได้
      if (input.current) input.current.value = "";
    }
  };

  const confirm = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const done = await save(fresh.map((r) => r.data));
      setSaved({ created: done.created, skipped: done.skipped + exists });
    } catch (err) {
      setError(errorMessage(err, "นำเข้าไม่สำเร็จ"));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const downloadTemplate = () =>
    downloadXlsx(
      `ต้นแบบนำเข้า${noun}`,
      columns.map((c) => ({ header: c.header, value: () => "", width: 18 })),
      [],
      { textColumns: true },
    );

  if (saved) {
    return (
      <ModalShell title={`นำเข้า${noun}จาก Excel`} onClose={close}>
        <p role="status" className="text-sm text-foreground">
          เพิ่ม{noun}แล้ว {count(saved.created)}
          {saved.skipped > 0 && ` · ข้าม ${count(saved.skipped)}ที่มีในระบบแล้ว`}
        </p>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={close} className={PRIMARY}>
            เสร็จสิ้น
          </button>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title={`นำเข้า${noun}จาก Excel`} onClose={close} maxWidth="max-w-3xl">
      <div className="space-y-4 text-[13px] text-foreground">
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>
            ต้องมีคอลัมน์{" "}
            <b className="text-foreground">
              {columns
                .filter((c) => c.required)
                .map((c) => c.header)
                .join(", ")}
            </b>{" "}
            คอลัมน์อื่นเว้นว่างได้
          </li>
          <li>เพิ่มรายการใหม่เท่านั้น รายการที่มีในระบบแล้วจะข้าม ไม่แก้ข้อมูลเดิม</li>
          <li>เลือกไฟล์แล้วยังไม่บันทึก จะแสดงผลตรวจให้ดูก่อน</li>
        </ul>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className={result ? SECONDARY : PRIMARY}
          >
            <UploadIcon size={14} />
            {fileName ? "เลือกไฟล์ใหม่" : "เลือกไฟล์ Excel (.xlsx)"}
          </button>
          <button type="button" disabled={busy} onClick={downloadTemplate} className={SECONDARY}>
            <DownloadIcon size={14} />
            ดาวน์โหลดไฟล์ต้นแบบ
          </button>
          <span className="min-w-0 truncate text-xs text-muted-foreground">{fileName}</span>
          <input
            ref={input}
            type="file"
            accept=".xlsx"
            hidden
            onChange={(e) => void pick(e.target.files?.[0])}
          />
        </div>

        {result && (
          <>
            <p className="font-medium">
              จะเพิ่มใหม่ {count(fresh.length)}
              {exists > 0 && ` · มีในระบบแล้ว จะข้าม ${count(exists)}`}
              {bad > 0 && (
                <span className="text-rose-600 dark:text-rose-400">
                  {" "}
                  · ต้องแก้ {bad.toLocaleString()} แถว
                </span>
              )}
            </p>
            {(result.warnings.length > 0 || result.ignored.length > 0) && (
              <ul className="list-disc space-y-1 rounded-lg border border-amber-500/40 bg-amber-50 py-2.5 pl-8 pr-4 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {result.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
                {result.ignored.length > 0 && (
                  <li>คอลัมน์ที่ไม่ได้ใช้: {result.ignored.join(", ")}</li>
                )}
              </ul>
            )}
            <div className="max-h-72 overflow-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted font-semibold">
                  <tr>
                    <th className="w-16 px-3 py-2 text-center">แถว</th>
                    <th className="px-3 py-2">{noun}</th>
                    <th className="px-3 py-2">ผลตรวจ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {ordered.slice(0, PREVIEW_ROWS).map((r) => (
                    <PreviewRow key={r.number} row={r} />
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > PREVIEW_ROWS && (
              <p className="text-xs text-muted-foreground">
                แสดง {PREVIEW_ROWS} จาก {rows.length.toLocaleString()} แถว
                (แถวที่ต้องแก้แสดงก่อน)
              </p>
            )}
            {bad > 0 && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                แก้แถวที่ผิดในไฟล์ Excel แล้วเลือกไฟล์ใหม่ ยังไม่มีข้อมูลถูกบันทึก
              </p>
            )}
          </>
        )}

        <FormError>{error}</FormError>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={close} disabled={busy} className={SECONDARY}>
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={busy || bad > 0 || fresh.length === 0}
            className={PRIMARY}
          >
            {busy ? "กำลังทำงาน..." : `นำเข้า ${count(fresh.length)}`}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function PreviewRow({ row }: { row: ImportRow<unknown> }) {
  return (
    <tr>
      <td className="px-3 py-2 text-center text-muted-foreground">{row.number}</td>
      <td className="px-3 py-2">
        {row.label || "-"}
        {row.detail && <span className="block text-muted-foreground">{row.detail}</span>}
      </td>
      <td className="px-3 py-2">
        {row.errors.length > 0 ? (
          <span className="text-rose-600 dark:text-rose-400">{row.errors.join(" / ")}</span>
        ) : row.exists ? (
          <span className="text-muted-foreground">มีในระบบแล้ว (ข้าม)</span>
        ) : (
          <span className="text-emerald-700 dark:text-emerald-400">เพิ่มใหม่</span>
        )}
        {row.notes.map((n) => (
          <span key={n} className="block text-amber-700 dark:text-amber-300">
            {n}
          </span>
        ))}
      </td>
    </tr>
  );
}
