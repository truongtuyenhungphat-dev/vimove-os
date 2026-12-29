import "server-only";
import { prisma } from "@/lib/db/client";
import { encryptToken } from "@/lib/integrations/encryption";
import { writeAuditLog } from "@/services/core/audit";
import { getTiktokShopConfig } from "@/lib/integrations/tiktok-shop/config";
import { exchangeAuthCode, getAuthorizedShops, type TiktokAuthorizedShop } from "@/lib/integrations/tiktok-shop/client";

/**
 * Hoàn tất cấp quyền: đổi auth_code → token, lấy danh sách shop, MÃ HOÁ rồi lưu DB.
 * Trả về chỉ thông tin hiển thị (không token/cipher). Nếu lưu thất bại thì ném lỗi,
 * không báo "đã kết nối" (token đã đổi xong nhưng mất → phải cấp quyền lại).
 */
export async function completeAuthorization(params: { organizationId: string; userId: string; authCode: string }) {
  const { appKey } = getTiktokShopConfig();
  const tokens = await exchangeAuthCode(params.authCode);

  // Lấy shop ngay; lỗi ở bước này không làm mất token — vẫn lưu kèm lastError để thử lại.
  let shops: TiktokAuthorizedShop[] = [];
  let shopsError: string | null = null;
  try {
    shops = await getAuthorizedShops(tokens.accessToken);
  } catch (e) {
    shopsError = e instanceof Error ? e.message : "Không lấy được danh sách shop";
  }

  const sellerKey = tokens.openId ?? "primary";
  const ciphers = Object.fromEntries(shops.map((s) => [s.id, s.cipher]));
  const data = {
    sellerName: tokens.sellerName,
    sellerRegion: tokens.sellerRegion,
    status: "ACTIVE" as const,
    grantedScopes: tokens.grantedScopes,
    encryptedAccessToken: encryptToken(tokens.accessToken),
    encryptedRefreshToken: encryptToken(tokens.refreshToken),
    accessTokenExpiresAt: tokens.accessTokenExpiresAt,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
    shops: shops.map((s) => ({ id: s.id, name: s.name, region: s.region, sellerType: s.sellerType })),
    encryptedShopCiphers: shops.length > 0 ? encryptToken(JSON.stringify(ciphers)) : null,
    connectedById: params.userId,
    lastError: shopsError,
  };

  const saved = await prisma.tiktokShopConnection.upsert({
    where: { organizationId_appKey_sellerKey: { organizationId: params.organizationId, appKey, sellerKey } },
    create: { organizationId: params.organizationId, appKey, sellerKey, ...data },
    update: data,
    select: { id: true, sellerName: true },
  });

  await writeAuditLog({
    organizationId: params.organizationId,
    actorId: params.userId,
    action: "tiktok_shop.authorize",
    entityType: "TiktokShopConnection",
    entityId: saved.id,
    after: { sellerName: saved.sellerName, shopCount: shops.length, scopes: tokens.grantedScopes.length },
  });

  return { id: saved.id, sellerName: saved.sellerName, shopCount: shops.length, shopsError };
}

/** Danh sách kết nối cho trang quản trị — KHÔNG trả token/cipher. */
export async function listTiktokShopConnections(organizationId: string) {
  return prisma.tiktokShopConnection.findMany({
    where: { organizationId },
    select: {
      id: true,
      sellerName: true,
      sellerRegion: true,
      status: true,
      grantedScopes: true,
      accessTokenExpiresAt: true,
      refreshTokenExpiresAt: true,
      shops: true,
      lastError: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
  });
}
