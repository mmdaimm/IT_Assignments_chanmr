"use client";

// TinyMCE แบบ self-hosted: bundle ทุกไฟล์ไปกับแอป ไม่ต้องใช้ API key หรือ CDN
// โมดูลนี้อ่าน window ตอน import ต้องโหลดผ่าน next/dynamic({ ssr: false }) เท่านั้น
// ให้ใช้ RichTextEditor จาก ./rich-text-editor แทนการ import ไฟล์นี้ตรงๆ
//
// ลำดับ import สำคัญ: ต้อง import "tinymce" ก่อน (ตั้ง window.tinymce)
// ไฟล์ skin, ภาษา, emoji ที่ตามมาจะลงทะเบียนเข้ากับ window.tinymce
import "tinymce";
import "tinymce/models/dom";
import "tinymce/themes/silver";
import "tinymce/icons/default";
import "tinymce/skins/ui/oxide/skin.js";
import "tinymce/skins/ui/oxide/content.js";
import "tinymce/skins/content/default/content.js";
import "tinymce/plugins/advlist";
import "tinymce/plugins/autolink";
import "tinymce/plugins/code";
import "tinymce/plugins/emoticons";
import "tinymce/plugins/emoticons/js/emojis";
import "tinymce/plugins/link";
import "tinymce/plugins/lists";
import "tinymce/plugins/searchreplace";
import "tinymce/plugins/table";
import "tinymce/plugins/wordcount";
import "tinymce-i18n/langs8/th-TH.js";
import { Editor } from "@tinymce/tinymce-react";

export default function TinyEditor({
  value,
  onChange,
  height = 300,
}: {
  value: string;
  onChange: (html: string) => void;
  height?: number;
}) {
  return (
    <Editor
      // TinyMCE 8 ใช้ได้ฟรีภายใต้ GPLv2+ (ดู node_modules/tinymce/license.md)
      licenseKey="gpl"
      value={value}
      onEditorChange={(html) => onChange(html)}
      init={{
        height,
        language: "th-TH",
        skin: "oxide",
        content_css: "default",
        menubar: "file edit view insert format tools table",
        plugins:
          "advlist autolink code emoticons link lists searchreplace table wordcount",
        toolbar:
          "undo redo | blocks | bold italic | alignleft aligncenter alignright alignjustify | " +
          "bullist numlist outdent indent | forecolor backcolor | emoticons",
        promotion: false,
        content_style:
          "body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 14px; }",
      }}
    />
  );
}
