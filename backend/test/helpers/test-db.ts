/**
 * Test cần DB thật chỉ chạy khi DATABASE_URL trỏ tới một schema test
 * (?schema=... khác "public"). Bảo vệ production khỏi dữ liệu test.
 */
export function isTestDatabase(): boolean {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  try {
    const schema = new URL(url).searchParams.get('schema');
    return !!schema && schema !== 'public';
  } catch {
    return false;
  }
}

export const describeWithTestDb: jest.Describe = isTestDatabase()
  ? describe
  : describe.skip;
