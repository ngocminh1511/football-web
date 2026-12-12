/** Giờ Việt Nam = UTC+7, không có giờ mùa hè. Lưu UTC, hiển thị giờ Việt Nam. */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Chuỗi ngày YYYY-MM-DD theo giờ Việt Nam của một thời điểm. */
export function vnDate(d: Date = new Date()): string {
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Cộng ngày vào chuỗi YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const t = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Khoảng UTC [from, to) của một ngày theo giờ Việt Nam. */
export function vnDayRangeUtc(date: string): { from: string; to: string } {
  const start = Date.parse(`${date}T00:00:00Z`) - VN_OFFSET_MS;
  return { from: new Date(start).toISOString(), to: new Date(start + 86_400_000).toISOString() };
}

/** "HH:mm" giờ Việt Nam. */
export function vnTime(iso: string): string {
  return new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString().slice(11, 16);
}

/** "dd/MM HH:mm" giờ Việt Nam. */
export function vnDateTime(iso: string): string {
  const s = new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString();
  return `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}`;
}

/** Giờ Việt Nam (0-23) của một thời điểm. */
export function vnHour(iso: string): number {
  return new Date(Date.parse(iso) + VN_OFFSET_MS).getUTCHours();
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
/** Nhãn ngắn cho dải chọn ngày, ví dụ "T7 13/12". */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
