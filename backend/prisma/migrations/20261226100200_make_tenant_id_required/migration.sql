-- Phase C · Bước 3/3: bắt buộc tenantId + đổi ràng buộc unique sang theo tenant.

-- Bắt kịp (idempotent): khi deploy, instance cũ vẫn phục vụ request trong lúc
-- migrate chạy → có thể vừa ghi dòng mới (không có tenantId) sau bước 2.
-- Gán nốt các dòng đó vào Default Company và đẩy bộ đếm mã đơn vượt mã lớn nhất.
UPDATE "users"          SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "customers"      SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "categories"     SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "products"       SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "orders"         SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "notifications"  SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "audit_logs"     SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "refresh_tokens" SET "tenantId" = u."tenantId" FROM "users" u WHERE u."id" = "refresh_tokens"."userId" AND "refresh_tokens"."tenantId" IS NULL;
UPDATE "tenant_sequences" s SET "value" = GREATEST(s."value",
    (SELECT COUNT(*) FROM "orders" o WHERE o."tenantId" = s."tenantId"),
    (SELECT COALESCE(MAX(CAST(substring(o."orderCode" from '-([0-9]+)$') AS INTEGER)), 0)
       FROM "orders" o WHERE o."tenantId" = s."tenantId"))
WHERE s."name" = 'order';

-- Chốt an toàn: dừng hẳn nếu còn dòng chưa được backfill.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "customers" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "categories" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "products" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "orders" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "notifications" WHERE "tenantId" IS NULL)
     OR EXISTS (SELECT 1 FROM "audit_logs" WHERE "tenantId" IS NULL) THEN
    RAISE EXCEPTION 'Phase C: still rows with NULL tenantId — run the backfill step first';
  END IF;
END $$;

-- NOT NULL + DEFAULT fail-closed: biến session app.tenant_id không được set
-- → DEFAULT trả NULL → INSERT nào quên tenantId sẽ bị DB từ chối.
ALTER TABLE "users"         ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "customers"     ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "categories"    ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "products"      ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "orders"        ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "notifications" ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;
ALTER TABLE "audit_logs"    ALTER COLUMN "tenantId" SET NOT NULL, ALTER COLUMN "tenantId" SET DEFAULT (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer;

-- Unique toàn cục → unique theo tenant
DROP INDEX "products_sku_key";
CREATE UNIQUE INDEX "products_tenantId_sku_key" ON "products"("tenantId", "sku");
DROP INDEX "categories_slug_key";
CREATE UNIQUE INDEX "categories_tenantId_slug_key" ON "categories"("tenantId", "slug");
DROP INDEX "orders_orderCode_key";
CREATE UNIQUE INDEX "orders_tenantId_orderCode_key" ON "orders"("tenantId", "orderCode");
