/**
 * โลโก้บริษัท ใช้ที่ sidebar หน้า log in และหน้าสแกน QR
 * วาดเป็น SVG จากรูปเดิม (public/logo) ตัดขอบขาวออก คมทุกขนาด พื้นโปร่งใส
 * ตัวหนังสือสีเทาเปลี่ยนเป็นสีอ่อนใน dark mode · height = ความสูงของโลโก้ (px)
 */

// พิกัดใน viewBox (เท่ากับพิกเซลของรูปเดิม 179x90)
const CX = 41.5;
const CY = 45.5;
const R = 34.5;
const r = 17.5;

const at = (radius: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + radius * Math.cos(rad)).toFixed(2)} ${(CY + radius * Math.sin(rad)).toFixed(2)}`;
};

/** ส่วนของวงแหวนจากมุม from ถึง to (องศา วนตามเข็มนาฬิกา 0 = ขวา) */
const ring = (from: number, to: number) => {
  const large = to - from > 180 ? 1 : 0;
  return `M${at(R, from)}A${R} ${R} 0 ${large} 1 ${at(R, to)}L${at(r, to)}A${r} ${r} 0 ${large} 0 ${at(r, from)}Z`;
};

const BLUE = "#0459aa";
const GREEN = "#3caf50";

export function BrandLogo({ height = 50 }: { height?: number }) {
  return (
    <svg
      viewBox="6 10 166 72"
      role="img"
      aria-label="Chan MR Group"
      style={{ height, width: "auto" }}
      className="shrink-0 fill-[#58595b] dark:fill-slate-300"
    >
      <path d={ring(96, 330)} fill={BLUE} />
      <path d={ring(30, 86)} fill={GREEN} />
      <text
        x="40"
        y="56"
        fontSize="26"
        fontWeight="800"
        fill={BLUE}
        textLength="70"
        lengthAdjust="spacingAndGlyphs"
      >
        MR
      </text>
      <rect x="123.5" y="34" width="1" height="21" fill={GREEN} />
      <g fontSize="6.4" fontWeight="500">
        <text x="136" y="41.7" textLength="21.5" lengthAdjust="spacingAndGlyphs">
          YOUR
        </text>
        <text x="136" y="47.5" textLength="34" lengthAdjust="spacingAndGlyphs">
          RELIABLE
        </text>
        <text x="136" y="53.3" textLength="34" lengthAdjust="spacingAndGlyphs">
          PARTNER
        </text>
      </g>
      <text
        x="74"
        y="71"
        fontSize="12.6"
        fontWeight="600"
        textLength="95"
        lengthAdjust="spacingAndGlyphs"
      >
        CHAN MR GROUP
      </text>
    </svg>
  );
}
