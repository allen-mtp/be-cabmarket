import type { FilterQuery, PipelineStage, UpdateQuery } from 'mongoose';
import { Types } from 'mongoose';
import { TransactionModel } from '../models/Transaction.model.js';
import type { ITransaction, TransactionDocument, Category } from '../types/index.js';

export interface TransactionFilter {
  userId: string;
  dateStart?: Date;
  dateEnd?: Date; // exclusive
  category?: Category; // undefined => không lọc theo category
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
}

export interface CategoryBucket {
  _id: Category;
  total: number;
}

export interface MonthCategoryBucket {
  _id: { year: number; month: number; category: Category };
  total: number;
}

/**
 * TransactionRepository — lớp truy xuất dữ liệu cho Transaction.
 * Bao gồm cả aggregation pipeline phục vụ dashboard (biểu đồ theo tháng/danh mục).
 *
 * Nguyên tắc bảo mật: mọi thao tác update/delete đều gắn điều kiện `userId`
 * để user A không thể đụng vào transaction của user B (vertical access control).
 */
export const transactionRepository = {
  async create(data: Omit<ITransaction, 'createdAt' | 'updatedAt'>): Promise<TransactionDocument> {
    return TransactionModel.create(data);
  },

  /**
   * Trả về danh sách + tổng số (cho phân trang) trong 2 query song song.
   * Sắp xếp `date` giảm dần (mới nhất trước) — đúng kỳ vọng frontend history.
   */
  async findMany(
    filter: TransactionFilter,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<TransactionDocument>> {
    const query = buildQuery(filter);

    const [items, total] = await Promise.all([
      TransactionModel.find(query)
        .sort({ date: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      TransactionModel.countDocuments(query).exec(),
    ]);

    return { items, total };
  },

  async findByIdForUser(id: string, userId: string): Promise<TransactionDocument | null> {
    return TransactionModel.findOne({ _id: id, userId }).exec();
  },

  /** Cập nhật giao dịch theo id, giới hạn trong userId của người gọi. */
  async updateByIdForUser(
    id: string,
    userId: string,
    update: UpdateQuery<ITransaction>,
  ): Promise<TransactionDocument | null> {
    return TransactionModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
    }).exec();
  },

  /**
   * Xóa theo id NHƯNG giới hạn trong userId của người gọi.
   * Trả về document đã xóa hoặc null (nếu không thuộc user / không tồn tại).
   */
  async deleteByIdForUser(id: string, userId: string): Promise<TransactionDocument | null> {
    return TransactionModel.findOneAndDelete({ _id: id, userId }).exec();
  },

  /** Xóa nhiều giao dịch cùng lúc, giới hạn trong userId. */
  async deleteManyByIds(ids: string[], userId: string): Promise<number> {
    const result = await TransactionModel.deleteMany({ _id: { $in: ids }, userId }).exec();
    return result.deletedCount ?? 0;
  },

  /**
   * Lấy gọn tất cả giao dịch của user (chỉ field cần để tính công nợ).
   * Dùng cho tổng hợp tiền mỗi thành viên cần trả.
   */
  async findAllForBalances(
    userId: string,
  ): Promise<{ amount: number; payer: string; participants: string[] }[]> {
    return TransactionModel.find({ userId })
      .select('amount payer participants')
      .lean()
      .exec() as Promise<{ amount: number; payer: string; participants: string[] }[]>;
  },

  /**
   * Giao dịch trong khoảng [start, end) — dùng tính chi tiêu mỗi người theo tháng.
   */
  async findInRange(
    userId: string,
    start: Date,
    end: Date,
  ): Promise<{ amount: number; participants: string[] }[]> {
    return TransactionModel.find({ userId, date: { $gte: start, $lt: end } })
      .select('amount participants')
      .lean()
      .exec() as Promise<{ amount: number; participants: string[] }[]>;
  },

  /** Tất cả giao dịch của user (chỉ field cần để tính chi tiêu). */
  async findAllForSpending(userId: string): Promise<{ amount: number; participants: string[] }[]> {
    return TransactionModel.find({ userId }).select('amount participants').lean().exec() as Promise<
      { amount: number; participants: string[] }[]
    >;
  },

  /** Tất cả giao dịch của user trong 1 năm (chỉ field cần để tính chi tiêu). */
  async findAllForSpendingInYear(
    userId: string,
    year: number,
  ): Promise<{ amount: number; participants: string[] }[]> {
    const start = new Date(year, 0, 1, 0, 0, 0, 0);
    const end = new Date(year + 1, 0, 1, 0, 0, 0, 0);
    return TransactionModel.find({ userId, date: { $gte: start, $lt: end } })
      .select('amount participants')
      .lean()
      .exec() as Promise<{ amount: number; participants: string[] }[]>;
  },

  /**
   * Aggregation: tổng amount theo category trong khoảng [dateStart, dateEnd).
   * Kết quả: [{ _id: 'taxi', total: 120000 }, { _id: 'market', total: 50000 }]
   */
  async sumByCategory(filter: TransactionFilter): Promise<CategoryBucket[]> {
    const pipeline = buildBasePipeline(filter);
    pipeline.push({
      $group: { _id: '$category', total: { $sum: '$amount' } },
    });
    return TransactionModel.aggregate(pipeline).exec() as Promise<CategoryBucket[]>;
  },

  /**
   * Aggregation: tổng amount theo (năm, tháng, category).
   * Dùng $dateToParts để lấy year/month theo giờ local — quan trọng để tháng
   * không bị lệch giữa frontend và backend do UTC offset.
   */
  async sumByMonthAndCategory(filter: TransactionFilter): Promise<MonthCategoryBucket[]> {
    const pipeline = buildBasePipeline(filter);
    pipeline.push(
      {
        $project: {
          category: 1,
          amount: 1,
          parts: { $dateToParts: { timezone: 'Asia/Ho_Chi_Minh', date: '$date' } },
        },
      },
      {
        $group: {
          _id: { year: '$parts.year', month: '$parts.month', category: '$category' },
          total: { $sum: '$amount' },
        },
      },
    );
    return TransactionModel.aggregate(pipeline).exec() as Promise<MonthCategoryBucket[]>;
  },
};

/**
 * Build FilterQuery Mongoose từ TransactionFilter nội bộ.
 * Service đã lọc bỏ 'all' trước khi gán category, nên ở đây chỉ cần check tồn tại.
 */
function buildQuery(filter: TransactionFilter): FilterQuery<ITransaction> {
  const q: FilterQuery<ITransaction> = { userId: filter.userId };
  if (filter.category) {
    q.category = filter.category;
  }
  if (filter.dateStart || filter.dateEnd) {
    q.date = {};
    if (filter.dateStart) (q.date as Record<string, unknown>).$gte = filter.dateStart;
    if (filter.dateEnd) (q.date as Record<string, unknown>).$lt = filter.dateEnd;
  }
  return q;
}

/**
 * Build phần đầu của aggregation pipeline (match giai đoạn chung).
 * Tách riêng vì cả 2 hàm sum đều cần cùng logic filter.
 *
 * QUAN TRỌNG: Mongoose KHÔNG auto-cast string -> ObjectId trong aggregation
 * (chỉ `find` mới cast). Nên phải cast thủ công bằng `new Types.ObjectId(...)`,
 * nếu không $match trên userId sẽ không khớp tài liệu nào.
 */
function buildBasePipeline(filter: TransactionFilter): PipelineStage[] {
  const match: Record<string, unknown> = { userId: new Types.ObjectId(filter.userId) };
  if (filter.category) {
    match.category = filter.category;
  }
  if (filter.dateStart || filter.dateEnd) {
    const dateCond: Record<string, unknown> = {};
    if (filter.dateStart) dateCond.$gte = filter.dateStart;
    if (filter.dateEnd) dateCond.$lt = filter.dateEnd;
    match.date = dateCond;
  }
  return [{ $match: match }] as PipelineStage[];
}
