import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/auth/rbac";
import { missingTiktokShopEnv } from "@/lib/integrations/tiktok-shop/config";
import { verifyAuthState } from "@/lib/integrations/tiktok-shop/state";
import { completeAuthorization } from "@/services/tiktok-shop/connection";

export const dynamic = "force-dynamic";

/**
 * Redirect URL của App TikTok Shop: https://vimove.com.vn/api/tiktok-shop/callback
 * TikTok chuyển chủ shop về đây kèm `code` (= auth_code) và `state` sau khi đồng ý.
 * Không bao giờ đưa code/token ra URL, log hay trang trả về — chỉ chuyển hướng về
 * trang quản trị với một mã trạng thái ngắn.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const done = (status: string, extra?: Record<string, string>) => {
    const u = new URL("/integrations/tiktok-shop", req.url);
    u.searchParams.set("status", status);
    for (const [k, v] of Object.entries(extra ?? {})) u.searchParams.set(k, v);
    return NextResponse.redirect(u);
  };

  if (missingTiktokShopEnv().length > 0) return done("not_configured");
  if (sp.get("error")) return done("denied");

  const state = verifyAuthState(sp.get("state"));
  if (!state) return done("invalid_state");

  // Người hoàn tất phải chính là người đã bắt đầu và còn quyền quản lý.
  const session = await auth();
  if (!session?.user) return NextResponse.redirect(new URL("/login?callbackUrl=/integrations/tiktok-shop", req.url));
  if (session.user.id !== state.userId || session.user.organizationId !== state.organizationId) return done("invalid_state");
  if (!hasPermission(session, "ads.manage")) return done("forbidden");

  const code = sp.get("code");
  if (!code) return done("missing_code");

  try {
    const r = await completeAuthorization({ organizationId: state.organizationId, userId: state.userId, authCode: code });
    return done(r.shopsError ? "ok_no_shops" : "ok", { shops: String(r.shopCount) });
  } catch (e) {
    console.error("[tiktok-shop/callback]", e instanceof Error ? e.message : "lỗi không rõ");
    return done("exchange_failed");
  }
}
