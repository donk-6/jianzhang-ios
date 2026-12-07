import { categoryByKey, classify, type CategoryKind, type Source, type TransactionInput, type TransactionType } from './categories';
import { getDb } from './db';
import { dayKey, monthKey, monthRange } from './money';

export interface TxRow {
  id: number;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: number;
  happenedAt: number;
  merchant: string;
  note: string;
  source: Source;
  sourceId: string | null;
  relatedId: number | null;
  accountKey: string;
  accountName: string;
}

export interface AccountRow {
  id: number;
  key: string;
  name: string;
  icon: string;
  color: string;
  archived: boolean;
}

export interface BudgetRow {
  month: string;
  categoryId: string;
  amount: number;
}

export interface ImportRow {
  id: number;
  source: Source;
  fileName: string;
  rangeStart: number | null;
  rangeEnd: number | null;
  imported: number;
  skipped: number;
  createdAt: number;
}

/* ---------- 变更通知（很轻量的刷新机制） ---------- */

const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyChanged(): void {
  listeners.forEach((l) => l());
}

/* ---------- 行映射 ---------- */

interface RawTxRow {
  id: number;
  type: TransactionType;
  amount: number;
  category_id: string;
  account_id: number;
  happened_at: number;
  merchant: string;
  note: string;
  source: Source;
  source_id: string | null;
  related_id: number | null;
  account_key: string;
  account_name: string;
}

const TX_SELECT = `
SELECT t.id, t.type, t.amount, t.category_id, t.account_id, t.happened_at, t.merchant, t.note,
       t.source, t.source_id, t.related_id, a.key AS account_key, a.name AS account_name
FROM transactions t JOIN accounts a ON a.id = t.account_id`;

function mapTx(r: RawTxRow): TxRow {
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    categoryId: r.category_id,
    accountId: r.account_id,
    happenedAt: r.happened_at,
    merchant: r.merchant,
    note: r.note,
    source: r.source,
    sourceId: r.source_id,
    relatedId: r.related_id,
    accountKey: r.account_key,
    accountName: r.account_name,
  };
}

/* ---------- 账户 ---------- */

export async function listAccounts(): Promise<AccountRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    key: string;
    name: string;
    icon: string;
    color: string;
    archived: number;
  }>('SELECT * FROM accounts WHERE archived = 0 ORDER BY sort, id');
  return rows.map((r) => ({ ...r, archived: r.archived === 1 }));
}

export async function accountByKey(key: string): Promise<AccountRow> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: number; key: string; name: string; icon: string; color: string; archived: number }>(
    'SELECT * FROM accounts WHERE key = ?',
    key,
  );
  if (!row) throw new Error(`账户不存在: ${key}`);
  return { ...row, archived: row.archived === 1 };
}

/* ---------- 交易 ---------- */

export interface ListOptions {
  start?: number;
  end?: number;
  accountId?: number;
  type?: TransactionType;
  categoryId?: string;
  q?: string;
  limit?: number;
}

export async function listTransactions(opts: ListOptions = {}): Promise<TxRow[]> {
  const db = await getDb();
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.start !== undefined) {
    where.push('t.happened_at >= ?');
    args.push(opts.start);
  }
  if (opts.end !== undefined) {
    where.push('t.happened_at < ?');
    args.push(opts.end);
  }
  if (opts.accountId !== undefined) {
    where.push('t.account_id = ?');
    args.push(opts.accountId);
  }
  if (opts.type) {
    where.push('t.type = ?');
    args.push(opts.type);
  }
  if (opts.categoryId) {
    where.push('t.category_id = ?');
    args.push(opts.categoryId);
  }
  if (opts.q) {
    where.push('(t.merchant LIKE ? OR t.note LIKE ?)');
    const like = `%${opts.q}%`;
    args.push(like, like);
  }
  const sql = `${TX_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY t.happened_at DESC, t.id DESC ${
    opts.limit ? `LIMIT ${opts.limit}` : ''
  }`;
  const rows = await db.getAllAsync<RawTxRow>(sql, ...args);
  return rows.map(mapTx);
}

export async function getTransaction(id: number): Promise<TxRow | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RawTxRow>(`${TX_SELECT} WHERE t.id = ?`, id);
  return row ? mapTx(row) : null;
}

export async function insertTransaction(input: TransactionInput, options: { silent?: boolean } = {}): Promise<number | null> {
  const db = await getDb();
  const now = Date.now();
  const res = await db.runAsync(
    `INSERT OR IGNORE INTO transactions
      (type, amount, category_id, account_id, happened_at, merchant, note, source, source_id, related_id, raw, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    input.type,
    input.amount,
    input.categoryId,
    input.accountId,
    input.happenedAt,
    input.merchant ?? '',
    input.note ?? '',
    input.source ?? 'manual',
    input.sourceId ?? null,
    input.relatedId ?? null,
    now,
    now,
  );
  if (res.changes === 0) return null;
  if (!options.silent) notifyChanged();
  return res.lastInsertRowId;
}

export async function updateTransaction(
  id: number,
  patch: Partial<Pick<TransactionInput, 'type' | 'amount' | 'categoryId' | 'accountId' | 'happenedAt' | 'merchant' | 'note'>>,
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const args: (string | number)[] = [];
  const map: Record<string, string> = {
    type: 'type',
    amount: 'amount',
    categoryId: 'category_id',
    accountId: 'account_id',
    happenedAt: 'happened_at',
    merchant: 'merchant',
    note: 'note',
  };
  for (const [k, column] of Object.entries(map)) {
    const v = patch[k as keyof typeof patch];
    if (v !== undefined) {
      sets.push(`${column} = ?`);
      args.push(v as string | number);
    }
  }
  if (!sets.length) return;
  sets.push('updated_at = ?');
  args.push(Date.now(), id);
  await db.runAsync(`UPDATE transactions SET ${sets.join(', ')} WHERE id = ?`, ...args);
  notifyChanged();
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE transactions SET related_id = NULL WHERE related_id = ?', id);
  await db.runAsync('DELETE FROM transactions WHERE id = ? OR related_id = ?', id, id);
  notifyChanged();
}

/** 找出可能重复的截图记账（同一账户、同金额、5 分钟内），用于账单导入时合并。 */
async function findOcrDuplicate(input: TransactionInput): Promise<number | null> {
  if (!input.sourceId || (input.source !== 'alipay' && input.source !== 'wechat')) return null;
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM transactions
     WHERE source = 'ocr' AND account_id = ? AND amount = ? AND type = ? AND ABS(happened_at - ?) <= 5 * 60 * 1000
     ORDER BY ABS(happened_at - ?) LIMIT 1`,
    input.accountId,
    input.amount,
    input.type,
    input.happenedAt,
    input.happenedAt,
  );
  return row?.id ?? null;
}

export interface ImportResult {
  inserted: number;
  skipped: number;
  mergedOcr: number;
}

/** 批量导入账单行；按 (source, source_id) 去重，并合并已有的截图记账。 */
export async function insertImported(rows: TransactionInput[]): Promise<ImportResult> {
  if (!rows.length) return { inserted: 0, skipped: 0, mergedOcr: 0 };
  const db = await getDb();
  const result: ImportResult = { inserted: 0, skipped: 0, mergedOcr: 0 };
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const r of rows) {
      const dup = await findOcrDuplicate(r);
      const res = await db.runAsync(
        `INSERT OR IGNORE INTO transactions
          (type, amount, category_id, account_id, happened_at, merchant, note, source, source_id, related_id, raw, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        r.type,
        r.amount,
        r.categoryId,
        r.accountId,
        r.happenedAt,
        r.merchant ?? '',
        r.note ?? '',
        r.source ?? 'manual',
        r.sourceId ?? null,
        r.relatedId ?? null,
        r.raw ?? null,
        now,
        now,
      );
      if (res.changes === 0) {
        result.skipped++;
      } else {
        result.inserted++;
        if (dup) {
          await db.runAsync('DELETE FROM transactions WHERE id = ?', dup);
          result.mergedOcr++;
        }
      }
    }
  });
  notifyChanged();
  return result;
}

export async function recordImport(row: Omit<ImportRow, 'id' | 'createdAt'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO imports (source, file_name, range_start, range_end, imported, skipped, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    row.source,
    row.fileName,
    row.rangeStart,
    row.rangeEnd,
    row.imported,
    row.skipped,
    Date.now(),
  );
}

export async function listImports(): Promise<ImportRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    source: Source;
    file_name: string;
    range_start: number | null;
    range_end: number | null;
    imported: number;
    skipped: number;
    created_at: number;
  }>('SELECT * FROM imports ORDER BY id DESC LIMIT 50');
  return rows.map((r) => ({
    id: r.id,
    source: r.source,
    fileName: r.file_name,
    rangeStart: r.range_start,
    rangeEnd: r.range_end,
    imported: r.imported,
    skipped: r.skipped,
    createdAt: r.created_at,
  }));
}

/* ---------- 统计 ---------- */

export interface MonthSummary {
  expense: number; // 已扣减退款
  income: number;
  refund: number;
  byCategory: { categoryId: string; amount: number; count: number }[];
  byAccount: { accountId: number; accountKey: string; accountName: string; amount: number }[];
}

export async function getMonthSummary(month: string): Promise<MonthSummary> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const typeRows = await db.getAllAsync<{ type: TransactionType; total: number }>(
    'SELECT type, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE happened_at >= ? AND happened_at < ? GROUP BY type',
    start,
    end,
  );
  const totals: Record<string, number> = { expense: 0, income: 0, refund: 0 };
  for (const r of typeRows) totals[r.type] = r.total;

  const catRows = await db.getAllAsync<{ category_id: string; type: TransactionType; total: number; count: number }>(
    'SELECT category_id, type, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM transactions WHERE happened_at >= ? AND happened_at < ? GROUP BY category_id, type',
    start,
    end,
  );
  const catMap = new Map<string, { amount: number; count: number }>();
  for (const r of catRows) {
    const cur = catMap.get(r.category_id) ?? { amount: 0, count: 0 };
    if (r.type === 'expense') {
      cur.amount += r.total;
      cur.count += r.count;
    } else if (r.type === 'refund') {
      cur.amount -= r.total;
    }
    catMap.set(r.category_id, cur);
  }
  const byCategory = [...catMap.entries()]
    .map(([categoryId, v]) => ({ categoryId, amount: v.amount, count: v.count }))
    .filter((c) => c.amount > 0 || c.count > 0)
    .sort((a, b) => b.amount - a.amount);

  const accRows = await db.getAllAsync<{
    account_id: number;
    account_key: string;
    account_name: string;
    expense: number;
    refund: number;
  }>(
    `SELECT t.account_id, a.key AS account_key, a.name AS account_name,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expense,
            COALESCE(SUM(CASE WHEN t.type = 'refund' THEN t.amount ELSE 0 END), 0) AS refund
     FROM transactions t JOIN accounts a ON a.id = t.account_id
     WHERE t.happened_at >= ? AND t.happened_at < ? GROUP BY t.account_id`,
    start,
    end,
  );
  const byAccount = accRows
    .map((r) => ({ accountId: r.account_id, accountKey: r.account_key, accountName: r.account_name, amount: r.expense - r.refund }))
    .filter((a) => a.amount !== 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    expense: totals.expense - totals.refund,
    income: totals.income,
    refund: totals.refund,
    byCategory,
    byAccount,
  };
}

export async function getDailySeries(month: string): Promise<{ day: number; expense: number; income: number }[]> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const rows = await db.getAllAsync<{ happened_at: number; type: TransactionType; amount: number }>(
    'SELECT happened_at, type, amount FROM transactions WHERE happened_at >= ? AND happened_at < ?',
    start,
    end,
  );
  const days = new Date(end).getDate();
  const series = Array.from({ length: days }, (_, i) => ({ day: i + 1, expense: 0, income: 0 }));
  for (const r of rows) {
    const idx = Math.floor((r.happened_at - start) / 86400000);
    const bucket = series[idx];
    if (!bucket) continue;
    if (r.type === 'expense') bucket.expense += r.amount;
    if (r.type === 'refund') bucket.expense -= r.amount;
    if (r.type === 'income') bucket.income += r.amount;
  }
  return series;
}

export async function getMonthlySeries(count: number): Promise<{ month: string; expense: number; income: number }[]> {
  const db = await getDb();
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (count - 1), 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const rows = await db.getAllAsync<{ happened_at: number; type: TransactionType; amount: number }>(
    'SELECT happened_at, type, amount FROM transactions WHERE happened_at >= ? AND happened_at < ?',
    start,
    end,
  );
  const buckets: { month: string; expense: number; income: number }[] = [];
  const map = new Map<string, { month: string; expense: number; income: number }>();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
    const key = monthKey(d.getTime());
    const bucket = { month: key, expense: 0, income: 0 };
    buckets.push(bucket);
    map.set(key, bucket);
  }
  for (const r of rows) {
    const bucket = map.get(monthKey(r.happened_at));
    if (!bucket) continue;
    if (r.type === 'expense') bucket.expense += r.amount;
    if (r.type === 'refund') bucket.expense -= r.amount;
    if (r.type === 'income') bucket.income += r.amount;
  }
  return buckets;
}

/** 最近 N 个月各分类月均支出（用于生成预算建议）。 */
export async function categoryAverage(months: number): Promise<Map<string, number>> {
  const db = await getDb();
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - months, 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const rows = await db.getAllAsync<{ category_id: string; type: TransactionType; total: number }>(
    'SELECT category_id, type, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE happened_at >= ? AND happened_at < ? GROUP BY category_id, type',
    start,
    end,
  );
  const map = new Map<string, number>();
  for (const r of rows) {
    if (r.type === 'expense') map.set(r.category_id, (map.get(r.category_id) ?? 0) + r.total / months);
    if (r.type === 'refund') map.set(r.category_id, (map.get(r.category_id) ?? 0) - r.total / months);
  }
  return map;
}

/* ---------- 预算 ---------- */

export async function listBudgets(month: string): Promise<BudgetRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ category_id: string; amount: number }>(
    'SELECT category_id, amount FROM budgets WHERE month = ?',
    month,
  );
  return rows.map((r) => ({ month, categoryId: r.category_id, amount: r.amount }));
}

export async function setBudget(month: string, categoryId: string, amount: number | null): Promise<void> {
  const db = await getDb();
  if (amount === null) {
    await db.runAsync('DELETE FROM budgets WHERE month = ? AND category_id = ?', month, categoryId);
  } else {
    await db.runAsync(
      'INSERT INTO budgets (month, category_id, amount) VALUES (?, ?, ?) ON CONFLICT(month, category_id) DO UPDATE SET amount = excluded.amount',
      month,
      categoryId,
      amount,
    );
  }
  notifyChanged();
}

/* ---------- 设置 ---------- */

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    JSON.stringify(value),
  );
}

/* ---------- 其它 ---------- */

export async function findRefundTarget(params: {
  source: Source;
  amount: number;
  before: number;
  counterparty: string;
  altId?: string | null;
}): Promise<{ id: number; categoryId: string } | null> {
  const db = await getDb();
  if (params.altId) {
    const byAlt = await db.getFirstAsync<{ id: number; category_id: string }>(
      `SELECT id, category_id FROM transactions
       WHERE source = ? AND type = 'expense' AND raw LIKE ? AND happened_at <= ? ORDER BY happened_at DESC LIMIT 1`,
      params.source,
      `%"alt":"${params.altId}"%`,
      params.before,
    );
    if (byAlt) return { id: byAlt.id, categoryId: byAlt.category_id };
  }
  const row = await db.getFirstAsync<{ id: number; category_id: string }>(
    `SELECT id, category_id FROM transactions
     WHERE source = ? AND type = 'expense' AND amount = ? AND merchant = ? AND happened_at <= ? AND happened_at >= ?
     ORDER BY happened_at DESC LIMIT 1`,
    params.source,
    params.amount,
    params.counterparty,
    params.before,
    params.before - 120 * 86400000,
  );
  return row ? { id: row.id, categoryId: row.category_id } : null;
}

export async function allTransactionsCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions');
  return row?.n ?? 0;
}

export async function sourceTotals(): Promise<{ source: Source; n: number; min: number | null; max: number | null }[]> {
  const db = await getDb();
  return db.getAllAsync(
    'SELECT source, COUNT(*) AS n, MIN(happened_at) AS min, MAX(happened_at) AS max FROM transactions GROUP BY source',
  );
}

export { dayKey, classify, categoryByKey, monthRange };
export type { CategoryKind };
