-- Đăng ký công khai không còn tạo tài khoản ADMIN
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'STAFF';
