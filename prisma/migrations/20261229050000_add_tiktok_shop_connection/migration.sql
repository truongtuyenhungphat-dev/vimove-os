-- CreateEnum
CREATE TYPE "TiktokShopConnectionStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');

-- CreateTable
CREATE TABLE "tiktok_shop_connections" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "appKey" TEXT NOT NULL,
    "sellerKey" TEXT NOT NULL,
    "sellerName" TEXT,
    "sellerRegion" TEXT,
    "status" "TiktokShopConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "grantedScopes" TEXT[],
    "encryptedAccessToken" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "shops" JSONB,
    "encryptedShopCiphers" TEXT,
    "connectedById" TEXT NOT NULL,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tiktok_shop_connections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tiktok_shop_connections_organizationId_idx" ON "tiktok_shop_connections"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "tiktok_shop_connections_organizationId_appKey_sellerKey_key" ON "tiktok_shop_connections"("organizationId", "appKey", "sellerKey");

-- AddForeignKey
ALTER TABLE "tiktok_shop_connections" ADD CONSTRAINT "tiktok_shop_connections_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tiktok_shop_connections" ADD CONSTRAINT "tiktok_shop_connections_connectedById_fkey" FOREIGN KEY ("connectedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
