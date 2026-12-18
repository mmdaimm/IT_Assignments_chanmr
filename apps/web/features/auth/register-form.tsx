"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  LINE_LOGIN_URL,
  getPendingLink,
  linkLineAccount,
  type PendingLink,
} from "@/lib/api";
import { AuthNotice, LineLoginButton } from "@/components/layout/auth-shell";
import { Field, FormError, TextInput } from "@/components/ui/form-fields";
import { HashIcon, PhoneIcon, UserIcon } from "@/components/ui/icons";

export function RegisterForm() {
  // undefined = กำลังโหลด, null = หมดเวลา/ไม่ได้มาจากหน้า LINE
  const [pending, setPending] = useState<PendingLink | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPendingLink().then(setPending, () => setPending(null));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await linkLineAccount({ employee_code: code.trim(), phone: phone.trim() });
      // log in แล้ว (API ตั้ง cookie ให้) โหลดหน้าใหม่ทั้งหน้าให้ cookie มีผล
      window.location.replace("/");
    } catch (err) {
      const e = err as Error & { restart?: boolean };
      if (e.restart) setPending(null);
      setError(e.message);
      setSaving(false);
    }
  };

  if (pending === undefined) {
    return <p className="text-center text-xs text-muted-foreground">กำลังโหลด...</p>;
  }

  if (pending === null) {
    return (
      <>
        <AuthNotice>
          {error ?? "หมดเวลาผูกบัญชี หรือยังไม่ได้เข้าสู่ระบบด้วย LINE"}
        </AuthNotice>
        <LineLoginButton href={LINE_LOGIN_URL} label="เข้าสู่ระบบด้วย LINE อีกครั้ง" />
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* บัญชี LINE ที่กำลังจะผูก */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
        {pending.picture_url ? (
          // รูปโปรไฟล์จาก LINE (โดเมนภายนอก) ใช้ img ธรรมดา
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={pending.picture_url}
            alt=""
            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-border"
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#06C755]/10 text-[#06C755]">
            <UserIcon size={18} />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">บัญชี LINE</p>
          <p className="truncate text-sm font-semibold text-foreground">
            {pending.display_name ?? "-"}
          </p>
        </div>
      </div>

      <Field label="รหัสพนักงาน" required>
        <div className="relative">
          <HashIcon
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <TextInput
            required
            autoFocus
            autoComplete="off"
            maxLength={20}
            placeholder="เช่น E012"
            className="pl-9 uppercase placeholder:normal-case"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>
      </Field>

      <Field label="เบอร์โทร" required>
        <div className="relative">
          <PhoneIcon
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <TextInput
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            placeholder="081-234-5678"
            className="pl-9"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      </Field>

      <FormError>{error}</FormError>

      <button
        type="submit"
        disabled={saving || !code.trim() || !phone.trim()}
        className="h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? "กำลังตรวจสอบ..." : "ยืนยันและเข้าสู่ระบบ"}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        ไม่มีเบอร์โทรในระบบ หรือข้อมูลไม่ตรง กรุณาติดต่อทีม IT
      </p>
    </form>
  );
}
