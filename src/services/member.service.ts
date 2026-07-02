import { memberRepository } from '../repositories/member.repository.js';
import { settlementRepository } from '../repositories/settlement.repository.js';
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
    return memberRepository.getNames(userId);
  },

  async update(userId: string, input: UpdateMembersInput): Promise<string[]> {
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
    return memberRepository.setNames(userId, cleaned);
  },

  /** Tổng hợp công nợ của tất cả thành viên trong roster. */
  async getBalances(userId: string): Promise<MemberBalance[]> {
    const [members, settlements, balanceMap] = await Promise.all([
      memberRepository.getNames(userId),
      settlementRepository.getAll(userId),
      computeBalances(userId),
    ]);

    const settledMap = new Map(settlements.map((s) => [s.name, s.amount]));

    const names = new Set<string>(members);
    for (const name of balanceMap.keys()) names.add(name);

    const raw: Array<{ name: string; lent: number; loan: number; settled: number }> =
      [...names].map((name) => {
        const b = balanceMap.get(name);
        return {
          name,
          lent: b?.lent ?? 0,
          loan: b?.loan ?? 0,
          settled: settledMap.get(name) ?? 0,
        };
      });

    const totalSettled = raw.reduce((s, r) => s + r.settled, 0);
    if (totalSettled > 0) {
      const totalLent = raw.reduce((s, r) => s + r.lent, 0);
      for (const r of raw) {
        if (r.lent > 0 && totalLent > 0) {
          const share = totalSettled * (r.lent / totalLent);
          r.lent = Math.max(0, r.lent - share);
        }
      }
    }

    const balances: MemberBalance[] = raw.map((r) => ({
      ...r,
      balance: r.lent - r.loan + r.settled,
    }));
    balances.sort((a, b) => a.balance - b.balance || a.name.localeCompare(b.name, 'vi'));
    return balances;
  },

  /**
   * Đánh dấu 1 thành viên đã trả: gạt toàn bộ số đang nợ về 0
   * (settled = owed hiện tại). Không hỗ trợ hoàn tác.
   */
  async markPaid(userId: string, name: string): Promise<MemberBalance[]> {
    const map = await computeBalances(userId);
    const b = map.get(name);
    const owed = b ? b.loan : 0;
    await settlementRepository.set(userId, name, owed);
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
 * Tính lent và loan cho tất cả thành viên.
 * lent  = tổng phần của người khác trong các chuyến mình là payer.
 * loan  = tổng phần của mình trong các chuyến mình không phải payer.
 */
interface BalanceEntry {
  lent: number;
  loan: number;
}

async function computeBalances(userId: string): Promise<Map<string, BalanceEntry>> {
  const txs = await transactionRepository.findAllForBalances(userId);
  const map = new Map<string, BalanceEntry>();

  for (const tx of txs) {
    const shares = splitShares(tx.amount, tx.participants ?? []);
    for (const s of shares) {
      const entry = map.get(s.name) ?? { lent: 0, loan: 0 };
      if (s.name === tx.payer) {
        entry.lent += tx.amount - s.amount;
      } else {
        entry.loan += s.amount;
      }
      map.set(s.name, entry);
    }
  }
  return map;
}

/**
 * Chia số tiền đều cho người đi, bỏ phần dư (không rải cho ai).
 */
function splitShares(amount: number, participants: string[]): { name: string; amount: number }[] {
  const people = participants.filter((p) => p && p.trim());
  const n = people.length;
  if (n === 0 || amount <= 0) return [];

  const base = Math.floor(amount / n);
  return people.map((name) => ({ name, amount: base }));
}
