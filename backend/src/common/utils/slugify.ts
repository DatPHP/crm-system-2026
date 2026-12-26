/**
 * "Công ty TNHH Đức Anh" → "cong-ty-tnhh-duc-anh". Bỏ dấu tiếng Việt,
 * chỉ giữ a-z 0-9 và dấu gạch, tối đa 50 ký tự.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}
