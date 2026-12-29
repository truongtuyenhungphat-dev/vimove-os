import "server-only";
import { createHmac } from "crypto";
import { getTiktokShopConfig, TIKTOK_SHOP_API_HOST, TIKTOK_SHOP_AUTH_HOST } from "./config";

/**
 * Adapter TikTok Shop OpenAPI (đúng §3 rule 10: route/service không gọi thẳng host
 * ngoài). Giao thức theo tài liệu chính thức đọc 29/12/2026:
 *  - GET {auth}/api/v2/token/get?app_key&app_secret&auth_code&grant_type=authorized_code
 *  - GET {auth}/api/v2/token/refresh?app_key&app_secret&refresh_token&grant_type=refresh_token
 *  - GET {api}/authorization/202309/shops (ký HMAC-SHA256, header x-tts-access-token)
 * Mọi response thô (có token/secret) chỉ được xử lý trong module này — không log.
 */

export type TiktokShopTokens = {
  accessToken: string;
  accessTokenExpiresAt: Date | null;
  refreshToken: string;
  refreshTokenExpiresAt: Date | null;
  openId: string | null;
  sellerName: string | null;
  sellerRegion: string | null;
  grantedScopes: string[];
};

export type TiktokAuthorizedShop = { id: string; name: string | null; region: string | null; sellerType: string | null; cipher: string };

type TokenResponse = {
  code?: number;
  message?: string;
  data?: {
    access_token?: string;
    access_token_expire_in?: number;
    refresh_token?: string;
    refresh_token_expire_in?: number;
    open_id?: string;
    seller_name?: string;
    seller_base_region?: string;
    granted_scopes?: string[];
  };
};

/** Tài liệu: *_expire_in là Unix timestamp (giây). */
function unixToDate(v: number | undefined): Date | null {
  return typeof v === "number" && v > 0 ? new Date(v * 1000) : null;
}

async function callTokenEndpoint(path: string, params: Record<string, string>): Promise<TiktokShopTokens> {
  const url = new URL(path, TIKTOK_SHOP_AUTH_HOST);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(15_000) });
  let body: TokenResponse;
  try {
    body = (await res.json()) as TokenResponse;
  } catch {
    throw new Error(`TikTok Shop token: phản hồi không phải JSON (HTTP ${res.status})`);
  }
  // Chỉ đưa code/message của TikTok vào lỗi — KHÔNG kèm URL/params (chứa app_secret).
  if (!res.ok || body.code !== 0 || !body.data?.access_token || !body.data.refresh_token) {
    throw new Error(`TikTok Shop token: thất bại (HTTP ${res.status}, code ${body.code ?? "?"}: ${body.message ?? "không rõ"})`);
  }
  const d = body.data;
  return {
    accessToken: d.access_token!,
    accessTokenExpiresAt: unixToDate(d.access_token_expire_in),
    refreshToken: d.refresh_token!,
    refreshTokenExpiresAt: unixToDate(d.refresh_token_expire_in),
    openId: d.open_id ?? null,
    sellerName: d.seller_name ?? null,
    sellerRegion: d.seller_base_region ?? null,
    grantedScopes: d.granted_scopes ?? [],
  };
}

/** Đổi auth_code (ngắn hạn, dùng 1 lần) lấy access/refresh token. */
export async function exchangeAuthCode(authCode: string): Promise<TiktokShopTokens> {
  const { appKey, appSecret } = getTiktokShopConfig();
  return callTokenEndpoint("/api/v2/token/get", { app_key: appKey, app_secret: appSecret, auth_code: authCode, grant_type: "authorized_code" });
}

/** Làm mới access token bằng refresh token (refresh token có thể xoay vòng — lưu lại bản mới). */
export async function refreshAccessToken(refreshToken: string): Promise<TiktokShopTokens> {
  const { appKey, appSecret } = getTiktokShopConfig();
  return callTokenEndpoint("/api/v2/token/refresh", { app_key: appKey, app_secret: appSecret, refresh_token: refreshToken, grant_type: "refresh_token" });
}

/**
 * Chữ ký HMAC-SHA256 theo "Sign your API request": bỏ `sign` và `access_token` khỏi
 * query, sắp xếp theo tên, nối {key}{value}, thêm path, thêm body JSON (nếu có và
 * không phải multipart), bọc bằng app_secret ở hai đầu, HMAC bằng app_secret → hex.
 */
export function signRequest(path: string, query: Record<string, string>, body: string | null, appSecret: string): string {
  const paramString = Object.keys(query)
    .filter((k) => k !== "sign" && k !== "access_token")
    .sort()
    .map((k) => `${k}${query[k]}`)
    .join("");
  const plain = `${appSecret}${path}${paramString}${body ?? ""}${appSecret}`;
  return createHmac("sha256", appSecret).update(plain).digest("hex");
}

/** Danh sách shop mà token này được cấp quyền (kèm shop_cipher dùng cho các API sau). */
export async function getAuthorizedShops(accessToken: string): Promise<TiktokAuthorizedShop[]> {
  const { appKey, appSecret } = getTiktokShopConfig();
  const path = "/authorization/202309/shops";
  const query: Record<string, string> = { app_key: appKey, timestamp: String(Math.floor(Date.now() / 1000)) };
  query.sign = signRequest(path, query, null, appSecret);
  const url = new URL(path, TIKTOK_SHOP_API_HOST);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: "GET",
    headers: { "x-tts-access-token": accessToken, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => null)) as {
    code?: number;
    message?: string;
    data?: { shops?: { id?: string; name?: string; region?: string; seller_type?: string; cipher?: string }[] };
  } | null;
  if (!res.ok || !body || body.code !== 0) {
    throw new Error(`TikTok Shop shops: thất bại (HTTP ${res.status}, code ${body?.code ?? "?"}: ${body?.message ?? "không rõ"})`);
  }
  return (body.data?.shops ?? [])
    .filter((s): s is { id: string; cipher: string; name?: string; region?: string; seller_type?: string } => !!s.id && !!s.cipher)
    .map((s) => ({ id: s.id, name: s.name ?? null, region: s.region ?? null, sellerType: s.seller_type ?? null, cipher: s.cipher }));
}
