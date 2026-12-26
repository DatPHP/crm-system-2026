-- Phase C · Bước 2/3: gán toàn bộ dữ liệu cũ vào tenant "Default Company".
-- Idempotent: chạy lại không tạo trùng, chỉ cập nhật dòng còn NULL.
-- (Script tương đương để chạy tay/kiểm tra: prisma/seed-tenant-migration.ts)

INSERT INTO "tenants" ("name", "slug", "plan", "isActive", "updatedAt")
VALUES ('Default Company', 'default-company', 'ENTERPRISE', true, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

UPDATE "users"          SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "customers"      SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "categories"     SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "products"       SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "orders"         SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "notifications"  SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "audit_logs"     SET "tenantId" = (SELECT "id" FROM "tenants" WHERE "slug" = 'default-company') WHERE "tenantId" IS NULL;
UPDATE "refresh_tokens" SET "tenantId" = u."tenantId" FROM "users" u WHERE u."id" = "refresh_tokens"."userId" AND "refresh_tokens"."tenantId" IS NULL;

-- Khởi tạo bộ đếm mã đơn: lấy max(số đơn, hậu tố số lớn nhất của orderCode cũ)
-- để mã sinh ra sau migration không bao giờ trùng mã đã có.
INSERT INTO "tenant_sequences" ("tenantId", "name", "value")
SELECT t."id", 'order', GREATEST(
    (SELECT COUNT(*) FROM "orders" o WHERE o."tenantId" = t."id"),
    (SELECT COALESCE(MAX(CAST(substring(o."orderCode" from '-([0-9]+)$') AS INTEGER)), 0)
       FROM "orders" o WHERE o."tenantId" = t."id")
)
FROM "tenants" t
WHERE t."slug" = 'default-company'
ON CONFLICT ("tenantId", "name") DO NOTHING;
