/**
 * Cấp / thu hồi quyền Platform Admin (người vận hành nền tảng) cho 1 tài khoản.
 * Không có API nào làm việc này — chỉ chạy tay bởi người có DATABASE_URL.
 *
 *   npm run platform:admin -- owner@example.com           (cấp)
 *   npm run platform:admin -- owner@example.com --revoke  (thu hồi)
 *
 * Lưu ý: KHÔNG cấp cho tài khoản demo công khai (admin@gmail.com).
 */
import { PrismaClient } from '@prisma/client';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const revoke = process.argv.includes('--revoke');
  if (!email || email.startsWith('--')) {
    console.error('Usage: npm run platform:admin -- <email> [--revoke]');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, email: true },
    });
    if (!user) {
      console.error(`No user with email ${email}`);
      process.exit(1);
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { isPlatformAdmin: !revoke },
    });
    // Token cũ mang isPlatformAdmin cũ → buộc đăng nhập lại
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    console.log(
      `${revoke ? 'Revoked' : 'Granted'} platform admin for ${user.email}. They must log in again.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main();
