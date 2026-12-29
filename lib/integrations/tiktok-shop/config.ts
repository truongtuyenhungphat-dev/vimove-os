import "server-only";

/**
 * Cấu hình TikTok Shop OpenAPI (kết nối API Shop của chính VIMOVE — App tùy chỉnh
 * "Vận hành Shop" trong Partner Center). KHÁC `TIKTOK_APP_ID/SECRET` của TikTok Ads
 * (Marketing API, host & token riêng — xem lib/integrations/ads/provider.ts).
 *
 * Biến môi trường (đặt ở Vercel → Settings → Environment Variables, KHÔNG commit):
 *  - TIKTOK_SHOP_APP_KEY      App Key của App trong Partner Center
 *  - TIKTOK_SHOP_APP_SECRET   App Secret (bí mật — chỉ server dùng)
 *  - TIKTOK_SHOP_SERVICE_ID   Service ID của App (Partner Center → Ứng dụng & Dịch vụ)
 *
 * Endpoint theo tài liệu chính thức (đọc 29/12/2026): trang cấp quyền người bán ROW
 * services.tiktokshop.com/open/authorize; đổi/làm mới token tại auth.tiktok-shops.com;
 * gọi API nghiệp vụ tại open-api.tiktokglobalshop.com.
 */
export const TIKTOK_SHOP_AUTHORIZE_URL = "https://services.tiktokshop.com/open/authorize";
export const TIKTOK_SHOP_AUTH_HOST = "https://auth.tiktok-shops.com";
export const TIKTOK_SHOP_API_HOST = "https://open-api.tiktokglobalshop.com";

export type TiktokShopConfig = { appKey: string; appSecret: string; serviceId: string };

const ENV_KEYS = ["TIKTOK_SHOP_APP_KEY", "TIKTOK_SHOP_APP_SECRET", "TIKTOK_SHOP_SERVICE_ID"] as const;

export function missingTiktokShopEnv(): string[] {
  return ENV_KEYS.filter((k) => !process.env[k]);
}

export function isTiktokShopConfigured(): boolean {
  return missingTiktokShopEnv().length === 0;
}

export function getTiktokShopConfig(): TiktokShopConfig {
  const missing = missingTiktokShopEnv();
  if (missing.length > 0) {
    throw new Error(`TikTok Shop: chưa cấu hình — thiếu biến môi trường ${missing.join(", ")}`);
  }
  return {
    appKey: process.env.TIKTOK_SHOP_APP_KEY!,
    appSecret: process.env.TIKTOK_SHOP_APP_SECRET!,
    serviceId: process.env.TIKTOK_SHOP_SERVICE_ID!,
  };
}
