/** Đổi dấu mốc chấp để hiển thị theo góc nhìn đội chủ: iSports +0.5 (chủ chấp) → -0.5. */
export function displayHandicap(line: number | null): number | null {
  if (line === null) return null;
  return line === 0 ? 0 : -line;
}

/** Chuyển mốc chấp hiển thị về quy ước iSports. Phép đổi dấu là đối xứng. */
export const toIsportsHandicap = displayHandicap;

/** Viết mốc kiểu "0.5/1" cho mốc phần tư, giữ dấu. */
export function formatLine(line: number | null): string {
  if (line === null) return "—";
  const q = Math.round(Math.abs(line) * 4);
  const sign = line < 0 ? "-" : line > 0 ? "+" : "";
  if (q % 2 === 1) return `${sign}${(q - 1) / 4}/${(q + 1) / 4}`;
  return `${sign}${q / 4}`;
}

/** Mốc tài xỉu: không có dấu. */
export function formatTotal(line: number | null): string {
  if (line === null) return "—";
  const q = Math.round(line * 4);
  if (q % 2 === 1) return `${(q - 1) / 4}/${(q + 1) / 4}`;
  return `${q / 4}`;
}

export function formatPrice(p: number | null | undefined): string {
  return p === null || p === undefined ? "—" : p.toFixed(2);
}
