import Link from "next/link";
import { signedDocumentUrl, type DeviceRequest } from "@/lib/api";
import { docName, hasReceipt } from "@/lib/constants";
import { EyeIcon, FileTextIcon, PrinterIcon } from "@/components/ui/icons";

/**
 * ปุ่มดูเอกสารของใบเบิก: ใบเบิก / ใบเบิกที่เซ็น
 * ใบรับ / ใบรับที่เซ็น แสดงเฉพาะใบเก่าที่ใช้ใบรับแยก (ใบเบิกแบบใหม่รวมส่วนรับมอบแล้ว)
 * เอกสารที่ยังไม่มีจะแสดงเป็นปุ่มจางกดไม่ได้
 * newTab = เปิดทุกปุ่มในแท็บใหม่ (ใช้ในหน้าที่ไม่อยากให้ผู้ใช้หลุดออกจากหน้า)
 * signedOnly = แสดงเฉพาะเอกสารที่ผู้ขอเซ็นแล้วอัปโหลด (ใบเบิกที่เซ็น / ใบรับที่เซ็น)
 */
export function RequestDocLinks({
  request: r,
  newTab,
  signedOnly,
}: {
  request: Pick<DeviceRequest, "id" | "request_type" | "status" | "issued_at" | "has_signed" | "has_receipt">;
  newTab?: boolean;
  signedOnly?: boolean;
}) {
  const legacyReceipt = hasReceipt(r) || r.has_receipt;
  return (
    <>
      {!signedOnly && (
        <ActionLink href={`/request/${r.id}`} icon={FileTextIcon} external={newTab}>
          {docName(r)}
        </ActionLink>
      )}
      <ActionLink
        href={r.has_signed ? signedDocumentUrl(r.id, "signed") : undefined}
        icon={EyeIcon}
        external
        disabledTitle="ผู้ขอยังไม่ได้อัปโหลดใบที่เซ็นแล้ว"
      >
        ใบที่เซ็นแล้ว
      </ActionLink>
      {legacyReceipt && !signedOnly && (
        <ActionLink href={`/request/${r.id}/receipt`} icon={PrinterIcon} external={newTab}>
          ใบรับ
        </ActionLink>
      )}
      {legacyReceipt && (
        <ActionLink
          href={r.has_receipt ? signedDocumentUrl(r.id, "receipt") : undefined}
          icon={EyeIcon}
          external
          disabledTitle="ผู้ขอยังไม่ได้อัปโหลดใบรับที่เซ็นแล้ว"
        >
          ใบรับที่เซ็น
        </ActionLink>
      )}
    </>
  );
}

function ActionLink({
  href,
  icon: Icon,
  external,
  disabledTitle,
  children,
}: {
  /** ไม่มี href = ปุ่มกดไม่ได้ (แสดงจาง) */
  href?: string;
  icon: typeof EyeIcon;
  external?: boolean;
  /** ข้อความบอกเหตุผลตอนชี้ที่ปุ่มที่กดไม่ได้ */
  disabledTitle?: string;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-border px-1.5 text-2xs font-medium text-foreground transition-colors hover:bg-muted";
  if (!href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        title={disabledTitle}
        className={`${className} cursor-not-allowed opacity-40 hover:bg-transparent`}
      >
        <Icon size={12} className="shrink-0" />
        {children}
      </span>
    );
  }
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        <Icon size={12} className="shrink-0" />
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      <Icon size={12} className="shrink-0" />
      {children}
    </Link>
  );
}
