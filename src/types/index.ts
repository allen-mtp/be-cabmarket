/** Các type dùng chung toàn app. */
import type { Document, Model, Types } from 'mongoose';

export type Category = 'taxi' | 'market';

/** Buổi đi (chỉ áp dụng cho taxi). */
export type Session = 'sang' | 'chieu';

/** Interface cho document User (chứa method comparePassword). */
export interface IUser {
  email: string;
  password: string;
  name: string;
  loginAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

/** Chi tiêu của 1 thành viên trong 1 tháng (tổng phần chia của họ). */
export interface MemberSpending {
  name: string;
  amount: number;
}

/** Kết quả chi tiêu theo tháng + tổng toàn thời gian. */
export interface SpendingSummary {
  year: number;
  month: number;
  total: number;
  items: MemberSpending[];
  allTimeTotal: number;
  allTimeItems: MemberSpending[];
}

/** Công nợ tổng hợp của 1 thành viên trả về frontend. */
export interface MemberBalance {
  name: string;
  /** Tổng tiền người này đã trả hộ người khác (= sum của các participants khi mình là payer). */
  lent: number;
  /** Tổng tiền người này phải trả cho người khác (= sum khi mình là participant ≠ payer). */
  loan: number;
  /** Số đã đánh dấu thanh toán. */
  settled: number;
  /** Số dư = lent - loan - settled. Dương = người khác nợ mình, Âm = mình nợ người khác. */
  balance: number;
}

export type UserDocument = IUser & Document;

/** Interface cho document Transaction. */
export interface ITransaction {
  userId: Types.ObjectId;
  amount: number;
  category: Category;
  date: Date;
  /** Người đứng ra trả tiền (tên trong roster). */
  payer: string;
  /** Tên những người đã đi (được chia tiền). Người không đi không nằm ở đây. */
  participants: string[];
  /** Buổi đi — chỉ có với taxi. */
  session?: Session;
  /** Ghi chú — bắt buộc với 'market' (sinh hoạt cho mục đích gì). */
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type TransactionDocument = ITransaction & Document;

/** Kết quả trả về khi tạo/gọi auth. */
export interface AuthResult {
  user: { id: string; email: string; name: string };
  token: string;
}

/** Shape dashboard trả về frontend (khớp contract frontend/types). */
export interface DashboardSummary {
  totalThisMonth: number;
  taxiThisMonth: number;
  marketThisMonth: number;
  lastMonthTotal: number;
  taxiPercentage: number;
  marketPercentage: number;
}

export interface MonthlyComparison {
  month: string;
  monthLabel: string;
  taxi: number;
  market: number;
  total: number;
}

export interface DashboardData {
  summary: DashboardSummary;
  monthlyComparison: MonthlyComparison[];
}

/** Helper generic cho Mongoose model typing trong repository. */
export type IModel<T> = Model<T>;
