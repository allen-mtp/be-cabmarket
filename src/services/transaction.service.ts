import { Types } from 'mongoose';
import type { UpdateQuery } from 'mongoose';
import {
  transactionRepository,
  type TransactionFilter,
} from '../repositories/transaction.repository.js';
import { ApiError } from '../utils/ApiError.js';
import {
  getMonthRange,
  currentMonthYear,
  previousMonthYear,
  monthKey,
  monthLabel,
} from '../utils/date.js';
import type { Category, DashboardData, ITransaction, MonthlyComparison } from '../types/index.js';
import type { CreateTransactionInput } from '../schemas/transaction.schema.js';
import type { ListTransactionsQuery } from '../schemas/query.schema.js';

/**
 * TransactionService — logic nghiệp vụ cho chi tiêu.
 *
 * Tại đây xử lý:
 *  - Chuyển đổi query params (month/year/category/page/limit) thành filter cho repo.
 *  - Tính toán dashboard (tổng tháng này, so tháng trước, 6 tháng gần nhất).
 *  - Quyền: mọi thao tác đều gắn userId từ token (không tin userId từ client).
 */
export const transactionService = {
  async create(userId: string, input: CreateTransactionInput) {
    const doc = await transactionRepository.create({
      userId: new Types.ObjectId(userId),
      amount: input.amount,
      category: input.category,
      date: new Date(input.date),
      payer: input.payer.trim(),
      participants: input.participants.map((p) => p.trim()).filter(Boolean),
      // session chỉ lưu cho taxi (market bỏ qua kể cả client lỡ gửi).
      session: input.category === 'taxi' ? input.session : undefined,
      // note chỉ áp dụng cho sinh hoạt (market).
      note: input.category === 'market' ? (input.note?.trim() ?? '') : '',
    });
    return doc;
  },

  async update(userId: string, id: string, input: CreateTransactionInput) {
    const set: Partial<ITransaction> = {
      amount: input.amount,
      category: input.category,
      date: new Date(input.date),
      payer: input.payer.trim(),
      participants: input.participants.map((p) => p.trim()).filter(Boolean),
      note: input.category === 'market' ? (input.note?.trim() ?? '') : '',
    };
    const update: UpdateQuery<ITransaction> = { $set: set };

    if (input.category === 'taxi') {
      set.session = input.session;
    } else {
      // Đổi sang sinh hoạt -> bỏ trường session cũ (nếu có).
      update.$unset = { session: 1 };
    }

    const updated = await transactionRepository.updateByIdForUser(id, userId, update);
    if (!updated) {
      throw ApiError.notFound('Không tìm thấy giao dịch');
    }
    return updated;
  },

  async list(userId: string, query: ListTransactionsQuery) {
    const filter = buildFilter(userId, query);

    const { items, total } = await transactionRepository.findMany(filter, query.page, query.limit);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: items,
      meta: { page: query.page, limit: query.limit, total, totalPages },
    };
  },

  async delete(userId: string, id: string): Promise<void> {
    const deleted = await transactionRepository.deleteByIdForUser(id, userId);
    if (!deleted) {
      throw ApiError.notFound('Không tìm thấy giao dịch');
    }
  },

  async deleteMany(userId: string, ids: string[]): Promise<{ deleted: number }> {
    const count = await transactionRepository.deleteManyByIds(ids, userId);
    return { deleted: count };
  },

  /**
   * Dashboard: dữ liệu cho biểu đồ & thẻ tổng quan.
   *  - summary: tổng tháng này, chia taxi/market, so tháng trước, % tỉ trọng.
   *  - monthlyComparison: 6 tháng gần nhất (bao gồm tháng hiện tại), mỗi tháng
   *    có taxi/market/total để frontend vẽ stacked bar chart.
   */
  async getDashboard(userId: string, selMonth?: number, selYear?: number): Promise<DashboardData> {
    const now = currentMonthYear();
    const year = selYear ?? now.year;
    const month = selMonth ?? now.month;
    const prev = previousMonthYear(year, month);

    const currentRange = getMonthRange(year, month);
    const prevRange = getMonthRange(prev.year, prev.month);

    // Chạy song song các aggregation để giảm thời gian phản hồi.
    // Lưu ý: phải map `start/end` của getMonthRange sang `dateStart/dateEnd`
    // của TransactionFilter (khác key -> nếu spread nhầm sẽ bị bỏ qua date filter).
    const [currentBuckets, prevBuckets, sixMonthBuckets] = await Promise.all([
      transactionRepository.sumByCategory({
        userId,
        dateStart: currentRange.start,
        dateEnd: currentRange.end,
      }),
      transactionRepository.sumByCategory({
        userId,
        dateStart: prevRange.start,
        dateEnd: prevRange.end,
      }),
      transactionRepository.sumByMonthAndCategory({ userId, ...lastNMonthsRange(6, year, month) }),
    ]);

    // ── Summary ──────────────────────────────────────────────
    const taxiThisMonth = pickTotal(currentBuckets, 'taxi');
    const marketThisMonth = pickTotal(currentBuckets, 'market');
    const totalThisMonth = taxiThisMonth + marketThisMonth;
    const lastMonthTotal = prevBuckets.reduce((sum, b) => sum + b.total, 0);

    // % tỉ trọng — cẩn thận chia 0 khi tháng chưa có chi tiêu.
    const taxiPercentage = totalThisMonth > 0 ? round2((taxiThisMonth / totalThisMonth) * 100) : 0;
    const marketPercentage =
      totalThisMonth > 0 ? round2((marketThisMonth / totalThisMonth) * 100) : 0;

    // ── Monthly comparison (6 tháng gần nhất) ────────────────
    const monthlyComparison = buildMonthlyComparison(sixMonthBuckets, 6, year, month);

    return {
      summary: {
        totalThisMonth,
        taxiThisMonth,
        marketThisMonth,
        lastMonthTotal,
        taxiPercentage,
        marketPercentage,
      },
      monthlyComparison,
    };
  },
};

// ── Helpers nội bộ ──────────────────────────────────────────

function buildFilter(userId: string, q: ListTransactionsQuery): TransactionFilter {
  const filter: TransactionFilter = { userId };

  if (q.category && q.category !== 'all') {
    filter.category = q.category;
  }

  // Lọc theo khoảng ngày tuỳ theo month/year client gửi:
  //  - có cả month + year  -> đúng tháng đó.
  //  - chỉ year (tất cả tháng) -> cả năm đó.
  //  - chỉ month (tất cả năm)  -> tháng đó của năm hiện tại.
  //  - không có gì            -> không lọc theo ngày (tất cả).
  if (q.month && q.year) {
    const range = getMonthRange(q.year, q.month);
    filter.dateStart = range.start;
    filter.dateEnd = range.end;
  } else if (q.year) {
    filter.dateStart = new Date(q.year, 0, 1, 0, 0, 0, 0);
    filter.dateEnd = new Date(q.year + 1, 0, 1, 0, 0, 0, 0);
  } else if (q.month) {
    const now = currentMonthYear();
    const range = getMonthRange(now.year, q.month);
    filter.dateStart = range.start;
    filter.dateEnd = range.end;
  }

  return filter;
}

/** Lấy total của 1 category từ bucket list (trả 0 nếu không có). */
function pickTotal(buckets: { _id: Category; total: number }[], cat: Category): number {
  return buckets.find((b) => b._id === cat)?.total ?? 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Tính range [start, end) bao gồm `n` tháng kết thúc ở (year, month) cho trước.
 * Ví dụ month=06/2026, n=6 -> từ 01/2026 đến 07/2026 (exclusive).
 */
function lastNMonthsRange(
  n: number,
  year: number,
  month: number,
): { dateStart: Date; dateEnd: Date } {
  const startMonth = month - (n - 1);
  // Dùng Date với month có thể âm/luôn >12: JS tự roll năm (month là 0-based).
  const start = new Date(year, startMonth - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 1, 0, 0, 0, 0); // đầu tháng sau (exclusive)
  return { dateStart: start, dateEnd: end };
}

/**
 * Pivot dữ liệu aggregation thô thành mảng 6 tháng liên tiếp, điền 0 cho tháng
 * không có giao dịch. Trả về đúng thứ tự cũ -> mới để frontend vẽ biểu đồ.
 */
function buildMonthlyComparison(
  buckets: {
    _id: { year: number; month: number; category: Category };
    total: number;
  }[],
  n: number,
  currentYear: number,
  currentMonth: number,
): MonthlyComparison[] {
  // Map key "YYYY-MM" -> { taxi, market } để tra nhanh.
  const map = new Map<string, { taxi: number; market: number }>();
  for (const b of buckets) {
    const key = `${b._id.year}-${String(b._id.month).padStart(2, '0')}`;
    const entry = map.get(key) ?? { taxi: 0, market: 0 };
    entry[b._id.category] = b.total;
    map.set(key, entry);
  }

  const result: MonthlyComparison[] = [];
  for (let i = n - 1; i >= 0; i--) {
    // Lùi `i` tháng từ tháng hiện tại. Dùng Date roll để xử lý qua năm.
    const d = new Date(currentYear, currentMonth - 1 - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const key = monthKey(y, m);
    const entry = map.get(key) ?? { taxi: 0, market: 0 };
    result.push({
      month: key,
      monthLabel: monthLabel(m),
      taxi: entry.taxi,
      market: entry.market,
      total: entry.taxi + entry.market,
    });
  }
  return result;
}
