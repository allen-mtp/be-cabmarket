import { userRepository } from '../repositories/user.repository.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import { currentMonthYear, getMonthRange } from '../utils/date.js';
import type { UpdateMembersInput } from '../schemas/member.schema.js';
import type { MemberBalance, SpendingSummary } from '../types/index.js';

/**
 * MemberService — quản lý roster thành viên và công nợ.
 * Roster dùng để chọn nhanh "người trả" và "người đi" khi chia tiền.
 * Công nợ = tổng các phần 1 người phải trả ở những chuyến họ KHÔNG phải người trả.
 */
export const memberService = {
  async list(userId: string): Promise<string[]> {
    return userRepository.getMembers(userId);
  },

  async update(userId: string, input: UpdateMembersInput): Promise<string[]> {
    // Chuẩn hoá: trim, bỏ rỗng, loại trùng (không phân biệt hoa/thường,
    // giữ lại bản viết đầu tiên người dùng nhập).
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const raw of input.members) {
      const name = raw.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(name);
    }
    return userRepository.updateMembers(userId, cleaned);
  },

  /** Tổng hợp công nợ của tất cả thành viên trong roster. */
  async getBalances(userId: string): Promise<MemberBalance[]> {
    const [members, settlements, owedMap] = await Promise.all([
      userRepository.getMembers(userId),
      userRepository.getSettlements(userId),
      computeOwedByMember(userId),
    ]);

    const settledMap = new Map(settlements.map((s) => [s.name, s.amount]));

    // Hiển thị mọi thành viên trong roster, kèm cả người có tên trong giao dịch
    // nhưng đã bị xoá khỏi roster (để không "mất nợ").
    const names = new Set<string>(members);
    for (const name of owedMap.keys()) names.add(name);

    const balances: MemberBalance[] = [...names].map((name) => {
      const owed = owedMap.get(name) ?? 0;
      const settled = settledMap.get(name) ?? 0;
      const outstanding = Math.max(0, owed - settled);
      return {
        name,
        owed,
        settled: Math.min(settled, owed),
        outstanding,
        paid: owed > 0 && outstanding === 0,
      };
    });

    // Sắp xếp: còn nợ nhiều nhất lên đầu, rồi theo tên.
    balances.sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name, 'vi'));
    return balances;
  },

  /**
   * Đánh dấu 1 thành viên đã trả: gạt toàn bộ số đang nợ về 0
   * (settled = owed hiện tại). Không hỗ trợ hoàn tác.
   */
  async markPaid(userId: string, name: string): Promise<MemberBalance[]> {
    const owedMap = await computeOwedByMember(userId);
    const owed = owedMap.get(name) ?? 0;
    await userRepository.setSettlement(userId, name, owed);
    return this.getBalances(userId);
  },

  /**
   * Chi tiêu mỗi người trong 1 tháng = tổng phần chia của họ ở mọi giao dịch
   * tháng đó (tính cả phần của người trả — đó là tiền họ đã tiêu).
   * Kèm theo allTimeTotal = tổng chi tiêu toàn thời gian.
   */
  async getSpending(
    userId: string,
    month?: number,
    year?: number,
    mode?: string,
  ): Promise<SpendingSummary> {
    const now = currentMonthYear();
    const y = year ?? now.year;
    const isAll = mode === 'all';

    if (isAll) {
      const allYearTxs = await transactionRepository.findAllForSpendingInYear(userId, y);
      const allSpent = buildSpendingMap(allYearTxs);
      const allItems = [...allSpent.entries()]
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'vi'));

      return {
        year: y,
        month: 0,
        total: allItems.reduce((s, i) => s + i.amount, 0),
        items: allItems,
        allTimeTotal: allItems.reduce((s, i) => s + i.amount, 0),
        allTimeItems: allItems,
      };
    }

    const m = month ?? now.month;
    const { start, end } = getMonthRange(y, m);

    const [monthTxs, allYearTxs] = await Promise.all([
      transactionRepository.findInRange(userId, start, end),
      transactionRepository.findAllForSpendingInYear(userId, y),
    ]);

    const monthSpent = buildSpendingMap(monthTxs);
    const allSpent = buildSpendingMap(allYearTxs);

    const items = [...monthSpent.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'vi'));

    const allTimeItems = [...allSpent.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'vi'));

    return {
      year: y,
      month: m,
      total: items.reduce((s, i) => s + i.amount, 0),
      items,
      allTimeTotal: allTimeItems.reduce((s, i) => s + i.amount, 0),
      allTimeItems,
    };
  },
};

function buildSpendingMap(txs: { amount: number; participants: string[] }[]): Map<string, number> {
  const spent = new Map<string, number>();
  for (const tx of txs) {
    for (const s of splitShares(tx.amount, tx.participants ?? [])) {
      spent.set(s.name, (spent.get(s.name) ?? 0) + s.amount);
    }
  }
  return spent;
}

/**
 * Tính tổng tiền mỗi thành viên CẦN TRẢ qua tất cả giao dịch.
 * Chỉ cộng phần của người đi mà KHÔNG phải người trả ở chuyến đó.
 */
async function computeOwedByMember(userId: string): Promise<Map<string, number>> {
  const txs = await transactionRepository.findAllForBalances(userId);
  const owed = new Map<string, number>();

  for (const tx of txs) {
    const shares = splitShares(tx.amount, tx.participants ?? []);
    for (const s of shares) {
      if (s.name === tx.payer) continue; // người trả không tự nợ
      owed.set(s.name, (owed.get(s.name) ?? 0) + s.amount);
    }
  }
  return owed;
}

/**
 * Chia số tiền đều cho người đi, rải phần dư (+1) cho những người đầu danh sách
 * để tổng các phần đúng bằng số tiền. Khớp logic hiển thị ở frontend.
 */
function splitShares(amount: number, participants: string[]): { name: string; amount: number }[] {
  const people = participants.filter((p) => p && p.trim());
  const n = people.length;
  if (n === 0 || amount <= 0) return [];

  const base = Math.floor(amount / n);
  let remainder = amount - base * n;

  return people.map((name) => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    return { name, amount: base + extra };
  });
}
