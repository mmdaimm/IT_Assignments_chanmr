"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { getSetupAvailable, setupFirstManager } from "@/lib/api";
import { AuthNotice } from "@/components/layout/auth-shell";
import { Field, FormError, TextInput } from "@/components/ui/form-fields";

const EMPTY = { setup_code: "", employee_code: "", first_name: "", last_name: "", phone: "" };

export function SetupForm() {
  // undefined = กำลังโหลด
  const [available, setAvailable] = useState<boolean | undefined>(undefined);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSetupAvailable().then(setAvailable, () => setAvailable(false));
  }, []);

  const set = (key: keyof typeof EMPTY, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await setupFirstManager(form);
      // log in แล้ว (API ตั้ง cookie ให้) โหลดหน้าใหม่ทั้งหน้าให้ cookie มีผล
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ตั้งค่าไม่สำเร็จ");
      setSaving(false);
    }
  };

  if (available === undefined) {
    return <p className="text-center text-xs text-muted-foreground">กำลังโหลด...</p>;
  }

  if (!available) {
    return (
      <>
        <AuthNotice>
          ตั้งค่าครั้งแรกไม่ได้: มีพนักงาน IT ในระบบแล้ว หรือยังไม่ได้ตั้งรหัสติดตั้ง (SETUP_CODE) บน server
        </AuthNotice>
        <BackToLogin />
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="รหัสติดตั้ง" required>
        <TextInput
          required
          autoFocus
          type="password"
          autoComplete="off"
          maxLength={200}
          placeholder="ค่า SETUP_CODE บน server"
          value={form.setup_code}
          onChange={(e) => set("setup_code", e.target.value)}
        />
      </Field>
      <Field label="รหัสพนักงาน" required>
        <TextInput
          required
          autoComplete="off"
          maxLength={20}
          placeholder="เช่น E012"
          className="uppercase placeholder:normal-case"
          value={form.employee_code}
          onChange={(e) => set("employee_code", e.target.value.toUpperCase())}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="ชื่อ" required>
          <TextInput
            required
            autoComplete="given-name"
            maxLength={100}
            value={form.first_name}
            onChange={(e) => set("first_name", e.target.value)}
          />
        </Field>
        <Field label="นามสกุล" required>
          <TextInput
            required
            autoComplete="family-name"
            maxLength={100}
            value={form.last_name}
            onChange={(e) => set("last_name", e.target.value)}
          />
        </Field>
      </div>
      <Field label="เบอร์โทร" required>
        <TextInput
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          placeholder="081-234-5678"
          value={form.phone}
          onChange={(e) => set("phone", e.target.value)}
        />
      </Field>

      <FormError>{error}</FormError>

      <button
        type="submit"
        disabled={saving || Object.values(form).some((v) => !v.trim())}
        className="h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? "กำลังบันทึก..." : "สร้างและเข้าสู่ระบบ"}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        เข้าใช้งานได้ 8 ชั่วโมง ครั้งถัดไปเข้าด้วย LINE
        <br />
        แล้วผูกบัญชีด้วยรหัสพนักงานและเบอร์โทรนี้
      </p>
      <BackToLogin />
    </form>
  );
}

function BackToLogin() {
  return (
    <Link
      href="/login"
      className="block text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      กลับหน้าเข้าสู่ระบบ
    </Link>
  );
}
