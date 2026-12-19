"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/* ========================================================================== */
/* useTableList: ค้นหา + กรอง 2 ตัว + แบ่งหน้า ของตารางในทุกหน้า                  */
/* ========================================================================== */

/** ค่า "all" ของ dropdown กรอง = ไม่กรอง */
export const ALL = "all";

type FilterFn<T> = (item: T, value: string) => boolean;

/** ค่าที่ใช้เรียง "ใหม่ -> เก่า": ตัวเลขหรือข้อความ (เช่น id หรือวันที่ YYYY-MM-DD) */
type SortValue = number | string;

const compare = (a: SortValue[], b: SortValue[]) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
};

/**
 * state ทั้งหมดของ FilterToolbarCard + TableCardShell
 * ใช้: <FilterToolbarCard {...list.toolbar} .../> และ <TableCardShell {...list.table}>
 *
 * - ช่องค้นหา/ตัวกรองด้านบน มีผลเมื่อกดปุ่มค้นหา
 * - ช่อง "กรองในตาราง" มีผลทันทีที่พิมพ์
 */
export function useTableList<T>(
  items: T[],
  {
    searchText,
    filter1,
    filter2,
    filter3,
    sortBy,
    groupBy,
  }: {
    /** ข้อความของแต่ละแถวที่ใช้ค้นหา */
    searchText: (item: T) => (string | null | undefined)[];
    filter1?: FilterFn<T>;
    filter2?: FilterFn<T>;
    /** ตัวกรองที่ 3 (ไม่บังคับ แสดงเมื่อส่ง filter3Options ให้ FilterToolbarCard) */
    filter3?: FilterFn<T>;
    /**
     * ค่าที่บอกว่าแถวไหนใหม่กว่า (ค่ามาก = ใหม่) เทียบทีละตัวตามลำดับ เช่น [วันที่, id]
     * ไม่ส่งมา = ไม่มีปุ่มเรียง ใช้ลำดับจาก API
     */
    sortBy?: (item: T) => SortValue[];
    /**
     * ลำดับกลุ่มที่ต้องมาก่อนเสมอ (ค่าน้อยขึ้นก่อน) ไม่ว่าจะเรียงใหม่/เก่า
     * เช่น กำลังใช้งาน = 0, คืนแล้ว = 1
     */
    groupBy?: (item: T) => number;
  },
) {
  const [newestFirst, setNewestFirst] = useState(true);
  // ค่าที่กำลังพิมพ์/เลือกในแถบค้นหา (ยังไม่มีผลจนกดค้นหา)
  const [draft, setDraft] = useState({ query: "", f1: ALL, f2: ALL, f3: ALL });
  const [applied, setApplied] = useState(draft);
  const [quickSearch, setQuickSearch] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const filtered = useMemo(() => {
    const qs = [applied.query, quickSearch]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const rows = items.filter((item) => {
      if (filter1 && applied.f1 !== ALL && !filter1(item, applied.f1)) return false;
      if (filter2 && applied.f2 !== ALL && !filter2(item, applied.f2)) return false;
      if (filter3 && applied.f3 !== ALL && !filter3(item, applied.f3)) return false;
      if (qs.length === 0) return true;
      const text = searchText(item).filter(Boolean).join(" ").toLowerCase();
      return qs.every((q) => text.includes(q));
    });
    if (!sortBy && !groupBy) return rows;
    const dir = newestFirst ? -1 : 1;
    return rows.sort(
      (a, b) =>
        (groupBy ? groupBy(a) - groupBy(b) : 0) ||
        (sortBy ? dir * compare(sortBy(a), sortBy(b)) : 0),
    );
    // searchText/filter/sortBy เป็นฟังก์ชันที่สร้างใหม่ทุก render แต่ logic ไม่เปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, applied, quickSearch, newestFirst]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(currentPage, totalPages);
  const offset = (page - 1) * pageSize;

  return {
    /** แถวของหน้าปัจจุบัน */
    rows: filtered.slice(offset, offset + pageSize),
    /** ทุกแถวที่ผ่านตัวกรอง/การเรียง (ทุกหน้า) ใช้ export */
    allRows: filtered,
    /** เลขลำดับของแถว (นับต่อจากหน้าก่อน) */
    rowNumber: (index: number) => offset + index + 1,
    /** กลับไปหน้าแรก เช่น หลังเพิ่มข้อมูลใหม่ */
    resetPage: () => setCurrentPage(1),
    /** ตัวกรองที่ 2 ที่ใช้อยู่ตอนนี้ (ALL = ไม่กรอง) */
    appliedFilter2: applied.f2,
    /** ตั้งตัวกรองที่ 2 แล้วกรองทันทีไม่ต้องกดค้นหา (เช่น กดการ์ดสรุปด้านบน) */
    applyFilter2: (f2: string) => {
      setDraft((d) => ({ ...d, f2 }));
      setApplied((a) => ({ ...a, f2 }));
      setCurrentPage(1);
    },
    toolbar: {
      query: draft.query,
      onQueryChange: (query: string) => setDraft((d) => ({ ...d, query })),
      filter1: draft.f1,
      onFilter1Change: (f1: string) => setDraft((d) => ({ ...d, f1 })),
      filter2: draft.f2,
      onFilter2Change: (f2: string) => setDraft((d) => ({ ...d, f2 })),
      filter3: draft.f3,
      onFilter3Change: (f3: string) => setDraft((d) => ({ ...d, f3 })),
      onSearchSubmit: (e: FormEvent) => {
        e.preventDefault();
        setApplied(draft);
        setCurrentPage(1);
      },
    },
    table: {
      pageSize,
      onPageSizeChange: (size: number) => {
        setPageSize(size);
        setCurrentPage(1);
      },
      quickSearch,
      onQuickSearchChange: (v: string) => {
        setQuickSearch(v);
        setCurrentPage(1);
      },
      currentPage: page,
      totalPages,
      totalCount: filtered.length,
      onPageChange: setCurrentPage,
      ...(sortBy && {
        newestFirst,
        onToggleSort: () => {
          setNewestFirst((v) => !v);
          setCurrentPage(1);
        },
      }),
    },
  };
}

/* ========================================================================== */
/* useLoader: โหลดข้อมูลประกอบหน้าต่าง (เช่น รายละเอียด) แบบไม่ให้ผลเก่ามาทับ    */
/* ========================================================================== */

/** null = กำลังโหลด, "error" = โหลดไม่สำเร็จ */
export type Loaded<T> = T | "error" | null;

/**
 * ถ้าผู้ใช้เปิดรายการหนึ่งแล้วรีบเปิดอีกรายการ ผลของรายการแรกที่ตอบกลับช้าจะถูกทิ้ง
 * คืน [ข้อมูล, load(fn), set(ค่า)]
 */
export function useLoader<T>(initial: Loaded<T> = null) {
  const [data, setData] = useState<Loaded<T>>(initial);
  const request = useRef(0);

  const load = async (fetcher: () => Promise<T>) => {
    const id = ++request.current;
    setData(null);
    try {
      const result = await fetcher();
      if (id === request.current) setData(result);
    } catch {
      if (id === request.current) setData("error");
    }
  };

  // ตั้งค่าตรง ๆ และยกเลิกการโหลดที่ค้างอยู่
  const set = (value: Loaded<T>) => {
    ++request.current;
    setData(value);
  };

  return [data, load, set] as const;
}

/**
 * state ที่ตั้งต้นจาก props ของ server และตามค่าใหม่เมื่อ server ส่งข้อมูลใหม่มา
 * cacheComponents ใช้ <Activity> เก็บ state ของหน้าไว้ตอนเปลี่ยนหน้า กลับมาหน้าเดิม
 * server ส่งข้อมูลใหม่มา แต่ useState(props) ธรรมดาจะยังถือข้อมูลเก่าอยู่
 */
export function useServerState<T>(value: T) {
  const [state, setState] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setState(value);
  }
  return [state, setState] as const;
}

/**
 * โหลดข้อมูลจาก server ใหม่ทุกครั้งที่กลับมาหน้านี้ (ไม่รวมครั้งแรกที่เปิด)
 * Activity ซ่อนหน้าไว้แทนการ unmount effect จะถูกสร้างใหม่ตอนหน้ากลับมาแสดง
 * ใช้คู่กับ useServerState ให้ตารางเห็นข้อมูลที่เพิ่งเปลี่ยนจากหน้าอื่น
 */
export function useRefreshOnReturn() {
  const router = useRouter();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) router.refresh();
    shown.current = true;
  }, [router]);
}
