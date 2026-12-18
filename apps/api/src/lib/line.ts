/* ========================================================================== */
/* LINE Login (OAuth 2.1 / OpenID Connect)                                    */
/* https://developers.line.biz/en/docs/line-login/integrate-line-login/      */
/*                                                                            */
/* ต้องตั้งใน .env:                                                            */
/*   LINE_CHANNEL_ID       Channel ID ของ LINE Login channel                  */
/*   LINE_CHANNEL_SECRET   Channel secret (ห้ามส่งไปหน้าเว็บ)                   */
/*   LINE_CALLBACK_URL     ต้องตรงกับที่ลงทะเบียนใน LINE Developers ทุกตัวอักษร   */
/*                         เช่น http://localhost:3000/api/auth/line/callback   */
/* ========================================================================== */

const AUTHORIZE_URL = 'https://access.line.me/oauth2/v2.1/authorize';
const TOKEN_URL = 'https://api.line.me/oauth2/v2.1/token';
const VERIFY_URL = 'https://api.line.me/oauth2/v2.1/verify';

type LineConfig = { channelId: string; channelSecret: string; callbackUrl: string };

/** คืน config หรือ null ถ้ายังตั้ง .env ไม่ครบ */
export function lineConfig(): LineConfig | null {
  const channelId = process.env.LINE_CHANNEL_ID;
  const channelSecret = process.env.LINE_CHANNEL_SECRET;
  const callbackUrl = process.env.LINE_CALLBACK_URL;
  if (!channelId || !channelSecret || !callbackUrl) return null;
  return { channelId, channelSecret, callbackUrl };
}

/** URL หน้า log in ของ LINE (บนคอมจะมีตัวเลือกสแกน QR) */
export function authorizeUrl(cfg: LineConfig, state: string, nonce: string) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: cfg.channelId,
    redirect_uri: cfg.callbackUrl,
    state,
    nonce,
    // openid = ได้ id_token ที่มี user ID / profile = ชื่อและรูปที่แสดงใน LINE
    scope: 'openid profile',
  });
  return `${AUTHORIZE_URL}?${params}`;
}

export type LineProfile = {
  /** LINE user ID (ค่าเดียวกันทุก channel ใน Provider เดียวกัน) */
  userId: string;
  displayName: string | null;
  pictureUrl: string | null;
};

async function postForm<T>(url: string, body: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || !data) {
    throw new Error(`LINE ${url} ตอบ ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

/**
 * แลก code เป็น token แล้วให้ LINE ตรวจ id_token (ลายเซ็น, ผู้รับ, วันหมดอายุ, nonce)
 * การตรวจผ่าน endpoint verify ของ LINE ทำให้ไม่ต้องตรวจ JWT เอง
 */
export async function fetchLineProfile(
  cfg: LineConfig,
  code: string,
  nonce: string,
): Promise<LineProfile> {
  const token = await postForm<{ id_token?: string }>(TOKEN_URL, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: cfg.callbackUrl,
    client_id: cfg.channelId,
    client_secret: cfg.channelSecret,
  });
  if (!token.id_token) throw new Error('LINE ไม่ได้ส่ง id_token (ตรวจว่าเปิด scope openid)');

  const claims = await postForm<{ sub?: string; name?: string; picture?: string }>(VERIFY_URL, {
    id_token: token.id_token,
    client_id: cfg.channelId,
    nonce,
  });
  if (!claims.sub) throw new Error('id_token ไม่มี user ID');
  return {
    userId: claims.sub,
    displayName: claims.name ?? null,
    pictureUrl: claims.picture ?? null,
  };
}
