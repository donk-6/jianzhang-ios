import * as XLSX from 'xlsx';

import { classify, type TransactionInput } from '../categories';
import { decodeBillBytes } from './decode';
import { parseAlipayCsv, looksLikeAlipay } from './alipay';
import { parseWechatCsv, looksLikeWechat } from './wechat';
import type { BillRow, BillSource, ParseResult } from './types';

export type { BillRow, BillSource, ParseResult };
export { parseBillTime } from './types';

/** 把账单文件（CSV / XLSX）的字节解析成行。ZIP 请先解压。 */
export function parseBillFile(bytes: Uint8Array, fileName: string): ParseResult & { encoding: 'utf-8' | 'gbk' } {
  const lower = fileName.toLowerCase();
  let text: string;
  let encoding: 'utf-8' | 'gbk' = 'utf-8';
  if (/\.(xlsx|xls|et)$/.test(lower)) {
    text = xlsxToCsv(bytes);
  } else {
    const decoded = decodeBillBytes(bytes);
    text = decoded.text;
    encoding = decoded.encoding;
  }
  const source = detectSource(text, fileName);
  const primary = source === 'alipay' ? parseAlipayCsv(text) : parseWechatCsv(text);
  if (primary.headerFound) return { ...primary, encoding };
  const alt = source === 'alipay' ? parseWechatCsv(text) : parseAlipayCsv(text);
  return { ...(alt.headerFound ? alt : primary), encoding };
}

function xlsxToCsv(bytes: Uint8Array): string {
  const wb = XLSX.read(bytes, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_csv(ws, { blankrows: false }) as string;
}

export function detectSource(text: string, fileName: string): BillSource {
  if (/支付宝|alipay/i.test(fileName)) return 'alipay';
  if (/微信|wechat/i.test(fileName)) return 'wechat';
  if (looksLikeAlipay(text)) return 'alipay';
  return 'wechat';
}

/* ---------- 分类与退款关联 ---------- */

export interface PreparedImport {
  /** 消费与收入（可直接入库） */
  entries: TransactionInput[];
  /** 退款行，待消费入库后再关联 */
  refunds: { row: BillRow; accountId: number }[];
  stats: {
    expense: number;
    income: number;
    skipped: number;
    start: number | null;
    end: number | null;
  };
}

function describe(row: BillRow): string {
  return `${row.counterparty} ${row.title} ${row.typeLabel} ${row.method}`.trim();
}

/**
 * 把解析出的账单行整理成可入库的交易：自动分类、剔除 0 元行，退款单独留给 linkRefunds 处理。
 */
export function prepareImport(rows: BillRow[], accountId: number): PreparedImport {
  const entries: TransactionInput[] = [];
  const refunds: PreparedImport['refunds'] = [];
  const stats: PreparedImport['stats'] = { expense: 0, income: 0, skipped: 0, start: null, end: null };

  for (const row of rows) {
    if (row.amount <= 0 || row.kind === 'skip') {
      stats.skipped++;
      continue;
    }
    if (stats.start === null || row.time < stats.start) stats.start = row.time;
    if (stats.end === null || row.time > stats.end) stats.end = row.time;

    const merchant = (row.counterparty || row.title || row.typeLabel).slice(0, 80);
    const note = row.title && row.title !== merchant ? row.title.slice(0, 200) : '';
    const raw = JSON.stringify({ alt: row.altId ?? '', method: row.method, status: row.status, type: row.typeLabel });

    if (row.kind === 'refund') {
      refunds.push({ row, accountId });
      continue;
    }
    const categoryId = classify(describe(row), row.kind === 'income' ? 'income' : 'expense', {
      type: row.typeLabel,
      method: row.method,
    });
    if (row.kind === 'expense') stats.expense += row.amount;
    else stats.income += row.amount;
    entries.push({
      type: row.kind,
      amount: row.amount,
      categoryId,
      accountId,
      happenedAt: row.time,
      merchant,
      note,
      source: row.source,
      sourceId: row.orderId,
      raw,
    });
  }
  return { entries, refunds, stats };
}

/** 消费入库后，为每个退款找原消费；找不到的退款不入库（否则会凭空减少支出）。 */
export async function linkRefunds(
  refunds: PreparedImport['refunds'],
  findRefundTarget: (row: BillRow) => Promise<{ id: number; categoryId: string } | null>,
): Promise<{ inputs: TransactionInput[]; linked: number; unlinked: number }> {
  const inputs: TransactionInput[] = [];
  let unlinked = 0;
  for (const { row, accountId } of refunds) {
    const target = await findRefundTarget(row);
    if (!target) {
      unlinked++;
      continue;
    }
    const merchant = (row.counterparty || row.title || '退款').slice(0, 80);
    inputs.push({
      type: 'refund',
      amount: row.amount,
      categoryId: target.categoryId,
      accountId,
      happenedAt: row.time,
      merchant,
      note: row.title && row.title !== merchant ? row.title.slice(0, 200) : '退款',
      source: row.source,
      sourceId: `refund:${row.orderId}`,
      relatedId: target.id,
    });
  }
  return { inputs, linked: inputs.length, unlinked };
}
