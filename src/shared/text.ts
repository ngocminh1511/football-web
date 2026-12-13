/**
 * Chuẩn hóa để tìm kiếm: bỏ dấu tiếng Việt (đ → d), chữ thường, bỏ khoảng trắng và ký tự không phải chữ/số.
 * "Công An Hà Nội" → "conganhanoi", khớp tên iSports "Cong An Ha Noi"; "ha noi" cũng khớp "Hanoi FC".
 */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Có chuỗi nào trong `fields` chứa `query` (đã chuẩn hóa) không. Query rỗng thì luôn khớp. */
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = fold(query);
  return !q || fields.some((f) => !!f && fold(f).includes(q));
}
