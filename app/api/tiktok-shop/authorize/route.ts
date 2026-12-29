import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/auth/rbac";
import { getTiktokShopConfig, missingTiktokShopEnv, TIKTOK_SHOP_AUTHORIZE_URL } from "@/lib/integrations/tiktok-shop/config";
import { createAuthState } from "@/lib/integrations/tiktok-shop/state";

export const dynamic = "force-dynamic";

/**
 * Bắt đầu cấp quyền TikTok Shop: chỉ người đang đăng nhập có quyền `ads.manage`.
 * Chuyển sang trang cấp quyền của TikTok kèm `state` đã ký; sau khi chủ shop đồng ý,
 * TikTok đưa về Redirect URL của App (xem ./callback).
 */
export async function GET(req: Request) {
  const session = await auth();
  const back = (status: string) => NextResponse.redirect(new URL(`/integrations/tiktok-shop?status=${status}`, req.url));
  if (!session?.user) return NextResponse.redirect(new URL("/login?callbackUrl=/integrations/tiktok-shop", req.url));
  if (!hasPermission(session, "ads.manage")) return back("forbidden");
  if (missingTiktokShopEnv().length > 0) return back("not_configured");

  const { serviceId } = getTiktokShopConfig();
  const url = new URL(TIKTOK_SHOP_AUTHORIZE_URL);
  url.searchParams.set("service_id", serviceId);
  url.searchParams.set("state", createAuthState(session.user.organizationId, session.user.id));
  return NextResponse.redirect(url);
}
