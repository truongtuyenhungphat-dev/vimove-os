import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * `state` của luồng cấp quyền TikTok Shop — chống giả mạo callback (CSRF).
 * Không lưu DB: state tự chứa {org, user, nonce, hạn} và được ký HMAC-SHA256 bằng
 * AUTH_SECRET, nên callback chỉ chấp nhận state do chính server này tạo, còn hạn
 * (10 phút) và đúng người đang đăng nhập. `auth_code` của TikTok vốn dùng 1 lần.
 */
const TTL_MS = 10 * 60 * 1000;

type StatePayload = { o: string; u: string; n: string; e: number };

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("Thiếu AUTH_SECRET để ký state cấp quyền TikTok Shop.");
  return s;
}

function sign(body: string): string {
  return createHmac("sha256", secret()).update(`tiktok-shop-state:${body}`).digest("base64url");
}

export function createAuthState(organizationId: string, userId: string): string {
  const payload: StatePayload = { o: organizationId, u: userId, n: randomBytes(12).toString("base64url"), e: Date.now() + TTL_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export type VerifiedState = { organizationId: string; userId: string };

/** Trả null nếu state sai chữ ký, hết hạn hoặc sai định dạng. */
export function verifyAuthState(state: string | null): VerifiedState | null {
  if (!state) return null;
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StatePayload;
    if (typeof p.o !== "string" || typeof p.u !== "string" || typeof p.e !== "number" || p.e < Date.now()) return null;
    return { organizationId: p.o, userId: p.u };
  } catch {
    return null;
  }
}
