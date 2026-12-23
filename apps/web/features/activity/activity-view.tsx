"use client";
import React, { useRef, useState } from "react";
import { ExportButton, TableCardShell } from "@/components/ui/management-views";
import { SearchIcon } from "@/components/ui/icons";
import {
  getActivityLogs,
  getAllActivityLogs,
  type ActivityAction,
  type ActivityFilter,
  type ActivityPage,
} from "@/lib/api";
import {
  ACTIVITY_ACTION_LABEL,
  ACTIVITY_ACTION_STYLE,
  ACTIVITY_PAGE_SIZE,
} from "@/lib/constants";
import { ACTIVITY_EXPORT_COLUMNS } from "@/lib/export-columns";
import { downloadXlsx, oldestFirst } from "@/lib/xlsx";

const ACTIONS = Object.keys(ACTIVITY_ACTION_LABEL) as ActivityAction[];

const EMPTY_FILTER: Required<Pick<ActivityFilter, "q" | "from" | "to">> & {
  action: ActivityAction | "";
  failed: boolean;
} = { q: "", action: "", from: "", to: "", failed: false };

type Draft = typeof EMPTY_FILTER;

const toFilter = (d: Draft): ActivityFilter => ({
  q: d.q,
  action: d.action || undefined,
  from: d.from || undefined,
  to: d.to || undefined,
  failed: d.failed || undefined,
});

/** browser/ระบบปฏิบัติการแบบย่อจาก user agent (ตัวเต็มดูได้จาก tooltip) */
function deviceOf(ua: string | null) {
  if (!ua) return "-";
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iOS/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "";
  const browser = /\bLine\//i.test(ua)
    ? "LINE"
    : /Edg\//.test(ua)
      ? "Edge"
      : /OPR\//.test(ua)
        ? "Opera"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : /Safari\//.test(ua)
              ? "Safari"
              : "";
  return [browser, os].filter(Boolean).join(" · ") || ua.slice(0, 30);
}

const inputClass =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary";

export function ActivityView({ initial }: { initial: ActivityPage }) {
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<Draft>(EMPTY_FILTER);
  const [applied, setApplied] = useState<Draft>(EMPTY_FILTER);
  const [pageSize, setPageSize] = useState(ACTIVITY_PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // กดเปลี่ยนหน้าเร็ว ๆ: ใช้ผลของคำขอล่าสุดเท่านั้น
  const seq = useRef(0);

  const load = async (filter: Draft, page: number, size: number) => {
    const mine = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const res = await getActivityLogs(toFilter(filter), page, size);
      if (mine === seq.current) setData(res);
    } catch {
      if (mine === seq.current) setError("โหลดบันทึกการใช้งานไม่สำเร็จ");
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.from && draft.to && draft.to < draft.from) {
      setError("วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่มต้น");
      return;
    }
    setApplied(draft);
    setNotice("");
    void load(draft, 1, pageSize);
  };

  const onReset = () => {
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
    setNotice("");
    void load(EMPTY_FILTER, 1, pageSize);
  };

  const onExport = async () => {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const all = await getAllActivityLogs(toFilter(applied));
      downloadXlsx("บันทึกการใช้งาน", ACTIVITY_EXPORT_COLUMNS, oldestFirst(all.rows));
      if (all.truncated) {
        setNotice(
          `ส่งออกเฉพาะ ${all.rows.length.toLocaleString()} รายการล่าสุด จากทั้งหมด ${all.total.toLocaleString()} รายการ เลือกช่วงวันที่ให้แคบลงเพื่อส่งออกส่วนที่เหลือ`,
        );
      }
    } catch {
      setError("ส่งออก Excel ไม่สำเร็จ");
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  const offset = (data.page - 1) * pageSize;

  return (
    <>
      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="mb-3.5 text-sm font-semibold text-foreground">
          เครื่องมือค้นหา
        </h2>
        <form onSubmit={onSearch} className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <input
              type="text"
              value={draft.q}
              maxLength={100}
              onChange={(e) => setDraft((d) => ({ ...d, q: e.target.value }))}
              placeholder="ค้นหา ชื่อ รหัสพนักงาน รายละเอียด หรือ IP"
              className={inputClass}
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={draft.action}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  action: e.target.value as Draft["action"],
                }))
              }
              aria-label="การกระทำ"
              className={inputClass}
            >
              <option value="">- การกระทำ -</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {ACTIVITY_ACTION_LABEL[a]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <input
              type="date"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(e) =>
                setDraft((d) => ({ ...d, from: e.target.value }))
              }
              aria-label="ตั้งแต่วันที่"
              title="ตั้งแต่วันที่"
              className={inputClass}
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
              aria-label="ถึงวันที่"
              title="ถึงวันที่"
              className={inputClass}
            />
          </div>
          <label className="flex h-10 items-center gap-2 text-[13px] text-foreground md:col-span-2">
            <input
              type="checkbox"
              checked={draft.failed}
              onChange={(e) =>
                setDraft((d) => ({ ...d, failed: e.target.checked }))
              }
              className="h-4 w-4 accent-rose-600"
            />
            เฉพาะที่ไม่สำเร็จ
          </label>

          <div className="flex flex-wrap items-center gap-2 md:col-span-12">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              <span>ค้นหา</span>
              <SearchIcon size={14} />
            </button>
            <button
              type="button"
              onClick={onReset}
              disabled={loading}
              className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
            >
              ล้างตัวกรอง
            </button>
            <ExportButton
              onClick={onExport}
              disabled={exporting || data.total === 0}
              label={exporting ? "กำลังส่งออก..." : "Export Excel"}
            />
          </div>
        </form>
        {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
        {notice && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
            {notice}
          </p>
        )}
      </section>

      <TableCardShell
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size);
          void load(applied, 1, size);
        }}
        currentPage={data.page}
        totalPages={totalPages}
        totalCount={data.total}
        onPageChange={(page) => void load(applied, page, pageSize)}
      >
        <table
          className={`w-full border-collapse text-left transition-opacity ${loading ? "opacity-60" : ""}`}
        >
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-14 px-4 py-3 text-center">No.</th>
              <th className="w-40 px-4 py-3">วันที่-เวลา</th>
              <th className="px-4 py-3">ผู้ใช้</th>
              <th className="w-28 px-4 py-3 text-center">การกระทำ</th>
              <th className="px-4 py-3">รายละเอียด</th>
              <th className="w-36 px-4 py-3">IP / อุปกรณ์</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {data.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-muted-foreground"
                >
                  ไม่พบบันทึกการใช้งาน
                </td>
              </tr>
            ) : (
              data.rows.map((l, i) => {
                const failed = l.status_code !== null && l.status_code >= 400;
                return (
                  <tr
                    key={l.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-2.5 text-center tabular-nums text-muted-foreground">
                      {(offset + i + 1).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{l.created_at}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-foreground">
                        {l.employee_name ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {l.employee_code ?? ""}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ACTIVITY_ACTION_STYLE[l.action]}`}
                      >
                        {ACTIVITY_ACTION_LABEL[l.action] ?? l.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          failed ? "text-rose-600 dark:text-rose-400" : ""
                        }
                      >
                        {l.description}
                      </span>
                      {failed && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({l.status_code})
                        </span>
                      )}
                    </td>
                    <td
                      className="px-4 py-2.5"
                      title={l.user_agent ?? undefined}
                    >
                      <div className="tabular-nums">{l.ip ?? "-"}</div>
                      <div className="text-xs text-muted-foreground">
                        {deviceOf(l.user_agent)}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableCardShell>
    </>
  );
}
