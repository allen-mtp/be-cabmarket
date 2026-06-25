/**
 * Các helper xử lý tháng/năm dùng chung cho filter & dashboard.
 * Tất cả tính theo giờ địa phương (Asia/Ho_Chi_Minh) thay vì UTC để tránh
 * lệch ngày giữa frontend và backend khi query theo tháng.
 */

export const MONTH_LABELS_VI = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

/**
 * Tạo [start, end) Date cho một tháng/năm (local time).
 * Dùng để filter Mongo theo trường `date` nằm trong khoảng tháng đó.
 */
export function getMonthRange(year: number, month1Based: number): { start: Date; end: Date } {
  const month = Math.min(Math.max(month1Based, 1), 12);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 1, 0, 0, 0, 0); // ngày đầu tháng sau (exclusive)
  return { start, end };
}

/** Tháng/năm hiện tại (local). */
export function currentMonthYear(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Tháng trước (local), tự đảo năm nếu đang ở tháng 1. */
export function previousMonthYear(year: number, month: number): { year: number; month: number } {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

/** Key dạng "YYYY-MM" để group dữ liệu theo tháng. */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Nhãn tiếng Việt cho biểu đồ: "Tháng 6". */
export function monthLabel(month: number): string {
  return MONTH_LABELS_VI[(month - 1 + 12) % 12] ?? `Tháng ${month}`;
}

/** Tạo [start, end) Date cho cả năm (local time). */
export function getYearRange(year: number): { start: Date; end: Date } {
  return { start: new Date(year, 0, 1, 0, 0, 0, 0), end: new Date(year + 1, 0, 1, 0, 0, 0, 0) };
}
