import { findHeaderRow, parseCsv } from './csv';
import { amountToCents, buildHeaderIndex, cleanCell, normalizeDirection, parseBillTime, type BillRow, type ParseResult } from './types';

const ALIASES = {
  time: ['交易创建时间', '交易时间', '付款时间'],
  orderId: ['交易号', '交易订单号'],
  typeLabel: ['类型', '交易分类'],
  counterparty: ['交易对方'],
  title: ['商品名称', '商品说明'],
  amount: ['金额'],
  direction: ['收/支', '收支'],
  status: ['交易状态'],
  method: ['收/付款方式', '支付方式'],
  refunded: ['成功退款'],
  altId: ['商家订单号'],
};

export function looksLikeAlipay(text: string): boolean {
  const head = text.slice(0, 2000);
  return /支付宝|Alipay|交易流水|alipay/i.test(head) || (head.includes('收/支') && head.includes('交易对方') && !head.includes('微信支付'));
}

/**
 * 解析支付宝“用于个人对账”导出的 CSV 文本。
 * 兼容两种表头：旧版（交易时间,交易分类,…,金额,收/付款方式,…）与新版（交易号,商家订单号,交易创建时间,…,金额（元）,收/支,交易状态,…）。
 */
export function parseAlipayCsv(text: string): ParseResult {
  const rows = parseCsv(text);
  const headerAt = findHeaderRow(rows, ['交易对方', '金额']);
  const result: ParseResult = { source: 'alipay', rows: [], skipped: 0, headerFound: headerAt >= 0 };
  if (headerAt < 0) return result;

  const idx = buildHeaderIndex(rows[headerAt].map(cleanCell), ALIASES);
  const pick = (r: string[], k: keyof typeof ALIASES) => cleanCell(r[idx[k]]);

  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 3) continue;
    const time = parseBillTime(pick(r, 'time'));
    if (time === null) continue;

    const status = pick(r, 'status');
    const title = pick(r, 'title');
    const counterparty = pick(r, 'counterparty');
    const direction = normalizeDirection(pick(r, 'direction'));
    const refunded = amountToCents(pick(r, 'refunded'));
    let amount = amountToCents(pick(r, 'amount'));

    if (/交易关闭|已关闭|等待付款|付款失败|交易失败|已失败/.test(status)) {
      result.skipped++;
      continue;
    }

    const isRefundRow = /退款/.test(status) || /退款/.test(title);
    if (direction === 'expense') {
      if (/退款成功|全额退款|已退款/.test(status) && !isPartialRefund(refunded, amount)) {
        // 整笔退款：钱已经原路退回，不计支出（退款行由导出文件另行提供）
        result.skipped++;
        continue;
      }
      if (refunded > 0) amount = Math.max(0, amount - refunded);
      result.rows.push(makeRow(r, pick, { time, amount, kind: 'expense', counterparty, title, status, method: pick(r, 'method') }));
      continue;
    }
    if (direction === 'income') {
      if (isRefundRow) {
        result.rows.push(makeRow(r, pick, { time, amount, kind: 'refund', counterparty, title, status, method: pick(r, 'method') }));
      } else {
        result.rows.push(makeRow(r, pick, { time, amount, kind: 'income', counterparty, title, status, method: pick(r, 'method') }));
      }
      continue;
    }
    // 不计收支
    if (isRefundRow) {
      result.rows.push(makeRow(r, pick, { time, amount, kind: 'refund', counterparty, title, status, method: pick(r, 'method') }));
    } else {
      result.skipped++;
    }
  }
  return result;
}

function isPartialRefund(refunded: number, amount: number): boolean {
  return refunded > 0 && refunded < amount;
}

function makeRow(
  r: string[],
  pick: (r: string[], k: keyof typeof ALIASES) => string,
  v: { time: number; amount: number; kind: BillRow['kind']; counterparty: string; title: string; status: string; method: string },
): BillRow {
  return {
    source: 'alipay',
    orderId: pick(r, 'orderId') || `${v.time}-${v.amount}-${v.counterparty}`,
    altId: pick(r, 'altId') || null,
    time: v.time,
    amount: v.amount,
    kind: v.kind,
    counterparty: v.counterparty,
    title: v.title,
    method: v.method,
    status: v.status,
    typeLabel: pick(r, 'typeLabel'),
  };
}
