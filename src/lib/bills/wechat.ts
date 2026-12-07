import { findHeaderRow, parseCsv } from './csv';
import { amountToCents, buildHeaderIndex, cleanCell, normalizeDirection, parseBillTime, type BillRow, type ParseResult } from './types';

const ALIASES = {
  time: ['交易时间'],
  typeLabel: ['交易类型'],
  counterparty: ['交易对方'],
  title: ['商品'],
  direction: ['收/支', '收支'],
  amount: ['金额'],
  method: ['支付方式'],
  status: ['当前状态', '交易状态'],
  orderId: ['交易单号', '交易号'],
  altId: ['商户单号'],
};

/** 这些状态下钱并没有真的花出去 */
const FAILED_STATUS = /支付失败|交易失败|已取消|已关闭|已过期|对方已退还|已退回|退回零钱|转账已退回|已收款方退回/;

export function looksLikeWechat(text: string): boolean {
  const head = text.slice(0, 2000);
  return /微信支付账单|微信昵称|wechat/i.test(head) || (head.includes('支付方式') && head.includes('交易单号'));
}

/** 解析微信支付“用于个人对账”导出的 CSV 文本。 */
export function parseWechatCsv(text: string): ParseResult {
  const rows = parseCsv(text);
  const headerAt = findHeaderRow(rows, ['交易对方', '金额']);
  const result: ParseResult = { source: 'wechat', rows: [], skipped: 0, headerFound: headerAt >= 0 };
  if (headerAt < 0) return result;

  const idx = buildHeaderIndex(rows[headerAt].map(cleanCell), ALIASES);
  const pick = (r: string[], k: keyof typeof ALIASES) => cleanCell(r[idx[k]]);

  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 3) continue;
    const time = parseBillTime(pick(r, 'time'));
    if (time === null) continue;

    const status = pick(r, 'status');
    const typeLabel = pick(r, 'typeLabel');
    const title = pick(r, 'title');
    const counterparty = pick(r, 'counterparty');
    const direction = normalizeDirection(pick(r, 'direction'));
    let amount = amountToCents(pick(r, 'amount'));

    if (FAILED_STATUS.test(status)) {
      result.skipped++;
      continue;
    }

    const isRefundType = /退款/.test(typeLabel) || /退款/.test(title) || /^已(全额)?退款/.test(status);
    const refundedInStatus = status.match(/已退款[（(]?¥?\s*([\d.]+)/);
    const refunded = refundedInStatus ? amountToCents(refundedInStatus[1]) : 0;

    if (isRefundType) {
      if (direction === 'expense' || refunded > 0) {
        // 原消费行带有退款状态：全额退款 → 不计；部分退款 → 记净额
        if (refunded > 0 && refunded < amount) {
          amount = amount - refunded;
          result.rows.push(row(r, pick, { time, amount, kind: 'expense', counterparty, title, status, typeLabel }));
        } else {
          result.skipped++;
        }
      } else {
        result.rows.push(row(r, pick, { time, amount: refunded || amount, kind: 'refund', counterparty, title, status, typeLabel }));
      }
      continue;
    }

    if (direction === 'expense') {
      result.rows.push(row(r, pick, { time, amount, kind: 'expense', counterparty, title, status, typeLabel }));
    } else if (direction === 'income') {
      result.rows.push(row(r, pick, { time, amount, kind: 'income', counterparty, title, status, typeLabel }));
    } else {
      result.skipped++;
    }
  }
  return result;
}

function row(
  r: string[],
  pick: (r: string[], k: keyof typeof ALIASES) => string,
  v: { time: number; amount: number; kind: BillRow['kind']; counterparty: string; title: string; status: string; typeLabel: string },
): BillRow {
  return {
    source: 'wechat',
    orderId: pick(r, 'orderId') || `${v.time}-${v.amount}-${v.counterparty}`,
    altId: pick(r, 'altId') || null,
    time: v.time,
    amount: v.amount,
    kind: v.kind,
    counterparty: v.counterparty,
    title: v.title,
    method: pick(r, 'method'),
    status: v.status,
    typeLabel: v.typeLabel,
  };
}
