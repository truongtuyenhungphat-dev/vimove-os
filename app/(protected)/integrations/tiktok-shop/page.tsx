import type { Metadata } from "next";
import { requirePermission, hasPermission } from "@/lib/auth/rbac";
import { listTiktokShopConnections } from "@/services/tiktok-shop/connection";
import { isTiktokShopConfigured, missingTiktokShopEnv } from "@/lib/integrations/tiktok-shop/config";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Kết nối TikTok Shop API — VIMOVE OS" };
export const dynamic = "force-dynamic";

const STATUS_MESSAGES: Record<string, { tone: "ok" | "warn"; text: string }> = {
  ok: { tone: "ok", text: "Đã kết nối TikTok Shop và lấy được danh sách shop." },
  ok_no_shops: { tone: "warn", text: "Đã lưu quyền truy cập nhưng chưa lấy được danh sách shop — thử kết nối lại." },
  denied: { tone: "warn", text: "Chủ shop đã từ chối hoặc huỷ cấp quyền." },
  invalid_state: { tone: "warn", text: "Phiên cấp quyền không hợp lệ hoặc đã hết hạn (10 phút) — bấm kết nối lại." },
  missing_code: { tone: "warn", text: "TikTok không trả mã ủy quyền — bấm kết nối lại." },
  exchange_failed: { tone: "warn", text: "Đổi mã ủy quyền thất bại (mã chỉ dùng 1 lần) — bấm kết nối lại." },
  not_configured: { tone: "warn", text: "Chưa cấu hình App Key/Secret/Service ID trên máy chủ." },
  forbidden: { tone: "warn", text: "Bạn không có quyền quản lý kết nối." },
};

function fmt(d: Date | null) {
  return d ? d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
}

export default async function TiktokShopIntegrationPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await requirePermission("ads.read");
  const canManage = hasPermission(session, "ads.manage");
  const { status } = await searchParams;
  const message = status ? STATUS_MESSAGES[status] : undefined;
  const configured = isTiktokShopConfigured();
  const connections = await listTiktokShopConnections(session.user.organizationId);

  return (
    <>
      <PageHeader
        title="Kết nối TikTok Shop API"
        description="App tùy chỉnh “Vận hành Shop”: lấy đơn hàng, doanh thu thực, hủy/hoàn trực tiếp từ TikTok Shop thay cho tải file thủ công."
        actions={
          canManage && configured ? (
            <a href="/api/tiktok-shop/authorize" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              {connections.length > 0 ? "Kết nối lại / làm mới quyền" : "Kết nối TikTok Shop"}
            </a>
          ) : undefined
        }
      />

      {message && (
        <Card className={message.tone === "ok" ? "border-emerald-300" : "border-amber-300"}>
          <CardContent className="p-4 text-sm">{message.text}</CardContent>
        </Card>
      )}

      {!configured && (
        <Card className="border-amber-300">
          <CardContent className="space-y-1 p-4 text-sm">
            <p className="font-medium">Chưa cấu hình trên máy chủ</p>
            <p className="text-muted-foreground">Thiếu biến môi trường: {missingTiktokShopEnv().join(", ")}. Đặt trong Vercel → Settings → Environment Variables rồi triển khai lại.</p>
          </CardContent>
        </Card>
      )}

      {connections.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">Chưa có kết nối nào. Chủ shop cần bấm “Kết nối TikTok Shop” và đồng ý cấp quyền một lần.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {connections.map((c) => {
            const shops = Array.isArray(c.shops) ? (c.shops as { id: string; name: string | null; region: string | null }[]) : [];
            return (
              <Card key={c.id}>
                <CardContent className="space-y-2 p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{c.sellerName ?? "Người bán TikTok Shop"}{c.sellerRegion ? ` (${c.sellerRegion})` : ""}</p>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs">{c.status}</span>
                  </div>
                  <p className="text-muted-foreground">Shop: {shops.length > 0 ? shops.map((s) => s.name ?? s.id).join(", ") : "chưa có"}</p>
                  <p className="text-muted-foreground">Quyền được cấp: {c.grantedScopes.length} nhóm</p>
                  <p className="text-muted-foreground">Token hết hạn: {fmt(c.accessTokenExpiresAt)} · Quyền hết hạn: {fmt(c.refreshTokenExpiresAt)}</p>
                  {c.lastError && <p className="text-amber-700">Lỗi gần nhất: {c.lastError}</p>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
