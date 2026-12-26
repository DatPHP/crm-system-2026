-- Phase C · Bước 3/3: bắt buộc tenantId + đổi ràng buộc unique sang theo tenant.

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
