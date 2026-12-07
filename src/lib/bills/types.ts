import { toCents } from '../money';

export type BillSource = 'alipay' | 'wechat';
export type BillKind = 'expense' | 'income' | 'refund' | 'skip';

/** 从原始账单解析出的一行（尚未分类、未关联退款）。 */
export interface BillRow {
  source: BillSource;
  orderId: string;
  /** 商户单号（微信退款匹配用） */
  altId?: string | null;
  time: number;
  amount: number; // 分
  kind: BillKind;
  counterparty: string;
  title: string;
  method: string;
  status: string;
  typeLabel: string;
}

export interface ParseResult {
  source: BillSource;
  rows: BillRow[];
  skipped: number;
  headerFound: boolean;
}

/** "2024-01-02 13:45:56" / "2024-01-02 13:45" / "2024/1/2 13:45:56" → 时间戳（本地时区） */
export function parseBillTime(text: string): number | null {
  const m = text.trim().match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : null;
}

export function normalizeDirection(text: string): BillKind | null {
  const t = text.trim();
  if (t.includes('收入') || t === '收') return 'income';
  if (t.includes('支出') || t === '支') return 'expense';
  return 'skip'; // 不计收支 / "/" / 空
}

/** 去掉表头里的空格、全角括号差异，方便按名字找列。 */
function normHeader(s: string): string {
  return s.replace(/\s+/g, '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[：:]/g, '');
}

export function buildHeaderIndex(header: string[], aliases: Record<string, string[]>): Record<string, number> {
  const idx: Record<string, number> = {};
  const normalized = header.map(normHeader);
  for (const [field, names] of Object.entries(aliases)) {
    let i = normalized.findIndex((h) => names.some((n) => h === n));
    if (i < 0) i = normalized.findIndex((h) => names.some((n) => h.includes(n)));
    if (i >= 0) idx[field] = i;
  }
  return idx;
}

export function amountToCents(text: string | undefined): number {
  if (!text) return 0;
  return Math.abs(toCents(text));
}

export function cleanCell(s: string | undefined): string {
  return (s ?? '').replace(/^\uFEFF/, '').trim();
}
