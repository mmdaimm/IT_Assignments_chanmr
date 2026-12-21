import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

/* ========================================================================== */
/* ช่องกรอกข้อมูลที่ใช้ร่วมกันทุกฟอร์ม: แก้หน้าตาที่นี่ที่เดียว                       */
/* ========================================================================== */

type Size = "sm" | "md";

const BASE =
  "w-full rounded-lg border border-border bg-background text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary disabled:opacity-60";

const SIZES: Record<Size, string> = {
  md: "h-10 px-3.5 text-[13px]", // ฟอร์มเต็มหน้า
  sm: "h-9 px-3 text-xs", // ฟอร์มในหน้าต่าง (modal)
};

/** className ของ input/select ใช้ตรง ๆ ได้กับช่องที่หน้าตาพิเศษ */
export const inputClass = (size: Size = "md") => `${BASE} ${SIZES[size]}`;

/** ป้ายชื่อ + ช่องกรอก (ห่อด้วย <label> คลิกที่ชื่อแล้วโฟกัสช่องได้) */
export function Field({
  label,
  required,
  hint,
  className,
  children,
}: {
  label: ReactNode;
  required?: boolean;
  /** ข้อความแนะนำใต้ช่อง */
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold text-foreground">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </span>
        {children}
      </label>
      {hint && (
        <p className="mt-1 inline-block rounded bg-rose-50 px-2 py-0.5 text-[11px] text-rose-500 dark:bg-rose-500/10">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  size = "md",
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: Size }) {
  return <input type="text" {...props} className={`${inputClass(size)} ${className}`} />;
}

type Option = string | { value: string; label: string; disabled?: boolean };

/** dropdown จากรายการตัวเลือก placeholder = ตัวเลือกแรกค่าว่าง */
export function SelectInput({
  options,
  placeholder,
  size = "md",
  className = "",
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  options: readonly Option[];
  placeholder?: string;
  size?: Size;
}) {
  return (
    <select {...props} className={`${inputClass(size)} ${className}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const { value, label, disabled } =
          typeof o === "string" ? { value: o, label: o, disabled: false } : o;
        return (
          <option key={value} value={value} disabled={disabled}>
            {label}
          </option>
        );
      })}
    </select>
  );
}

/** กล่องข้อความ error ของฟอร์ม */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
    >
      {children}
    </p>
  );
}
