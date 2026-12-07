import type { Source, TransactionType } from '../categories';
import { parseBillTime } from '../bills/types';

export interface OcrCandidate {
  amount: number; // 分
  type: TransactionType;
  time: number | null;
  merchant: string;
  account: Source | null;
  method: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

const AMOUNT_RE = /^\s*[-−–+]?\s*[¥￥]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*元?\s*$/;
const LABEL_AMOUNT_RE = /(支付金额|付款金额|实付金额|实付款|实付|支付总价|总计|合计|交易金额|退款金额|金额)\s*[:：]?\s*([-−–+]?\s*[¥￥]?\s*[\d,]+(?:\.\d{1,2})?)/;
const NEGATIVE_HINTS = /优惠|红包|立减|抵扣|折扣|原价|会员价|优惠券|积分|返现|节省|立省|免单|余额|零钱|账户余额|钱包余额|客服电话|订单号|单号/;
const EXPENSE_TITLE = /付款成功|支付成功|付款详情|支付详情|账单详情|交易详情|支出|付款码|已支付|支付完成/;
const INCOME_TITLE = /收款成功|已收钱|已收款|已存入零钱|转账时间|已转账|收款金额|已到账|退款成功/;
const MERCHANT_LABELS = ['商户全称', '商家', '商户', '收款方', '付款方', '交易对象', '对方', '商品说明', '商品名', '商品', '收款人', '付款对象', '店铺名称', '店铺'];
const TIME_LABELS = ['付款时间', '支付时间', '转账时间', '收款时间', '创建时间', '交易时间', '退款时间', '时间', '日期'];

function toCents(s: string): number {
  const n = Number(s.replace(/[¥￥,\s元]/g, '').replace(/[−–]/g, '-'));
  return Number.isFinite(n) ? Math.abs(Math.round(n * 100)) : 0;
}

function signOf(s: string): '+' | '-' | '' {
  if (/^\s*[-−–]/.test(s)) return '-';
  if (/^\s*\+/.test(s)) return '+';
  return '';
}

function afterLabel(line: string, label: string, lines: string[], i: number): string | null {
  if (!line.startsWith(label)) return null;
  const rest = line.slice(label.length);
  // 标签后面必须是分隔符或直接结束，避免把“付款方式”当成“付款方”+“式”
  if (rest && !/^[\s:：]/.test(rest)) return null;
  const value = rest.replace(/^[\s:：]+/, '').trim();
  if (value) return value;
  const next = (lines[i + 1] ?? '').trim();
  return next && !NEGATIVE_HINTS.test(next) ? next : null;
}

/**
 * 从付款截图识别出的文字行里提取金额、商户、时间。
 * 付款成功页 / 账单详情页 版式各异，这里用“打分”选最可能的金额行，
 * 并尽量避开优惠、红包、原价等干扰数字。
 */
export function parseOcrLines(rawLines: string[]): OcrCandidate | null {
  const lines = rawLines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!lines.length) return null;
  const joined = lines.join('\n');

  type Best = { cents: number; sign: '+' | '-' | ''; score: number; index: number };
  let best = null as Best | null;
  lines.forEach((line, i) => {
    if (/优惠|红包|折扣|立减|抵扣|原价|积分|返现|节省|免单|立省/.test(line)) return;
    const labeled = line.match(LABEL_AMOUNT_RE);
    const negative = NEGATIVE_HINTS.test(line);
    let cents = 0;
    let sign: '+' | '-' | '' = '';
    let score = 0;
    if (labeled) {
      if (/原价|优惠|红包|折扣|立减/.test(labeled[1])) return;
      cents = toCents(labeled[2]);
      sign = signOf(labeled[2]);
      score = 6 + (line.includes('实付') ? 1 : 0);
    } else if (AMOUNT_RE.test(line)) {
      if (negative) return;
      cents = toCents(line);
      sign = signOf(line);
      score = line.includes('¥') || line.includes('￥') ? 3 : 2;
      if (sign === '-') score += 2;
    } else {
      return;
    }
    if (cents <= 0 || cents > 100_000_000) return;
    // 标题附近（前后 4 行）更可信
    for (let d = -4; d <= 4; d++) {
      const other = lines[i + d];
      if (other !== undefined && EXPENSE_TITLE.test(other)) score += 1.5;
    }
    // 金额行后面紧跟“商户/商品/付款方式”等标签 → 典型的账单详情页
    for (let d = 1; d <= 3; d++) {
      const other = lines[i + d];
      if (other !== undefined && MERCHANT_LABELS.some((l) => other.startsWith(l))) {
        score += 1;
        break;
      }
    }
    if (!best || score > best.score) best = { cents, sign, score, index: i };
  });
  if (!best) return null;

  const hasExpenseTitle = EXPENSE_TITLE.test(joined);
  const hasIncomeTitle = INCOME_TITLE.test(joined);
  let type: TransactionType = 'expense';
  if (best.sign === '-') type = 'expense';
  else if (best.sign === '+') type = 'income';
  else if (hasIncomeTitle && !hasExpenseTitle) type = 'income';
  else if (/退款/.test(joined) && !hasExpenseTitle) type = 'refund';

  let merchant = '';
  for (const label of MERCHANT_LABELS) {
    for (let i = 0; i < lines.length; i++) {
      const v = afterLabel(lines[i], label, lines, i);
      if (v && !AMOUNT_RE.test(v) && !parseTime(v)) {
        merchant = v.replace(/^[¥￥]\s*/, '').slice(0, 60);
        break;
      }
    }
    if (merchant) break;
  }
  if (!merchant) {
    // 没有标签时，取标题后第一行不像数字/时间的文字
    const titleIdx = lines.findIndex((l) => EXPENSE_TITLE.test(l) || INCOME_TITLE.test(l));
    for (let i = (titleIdx >= 0 ? titleIdx : 0) + 1; i < Math.min(lines.length, (titleIdx >= 0 ? titleIdx : 0) + 6); i++) {
      const l = lines[i];
      if (!AMOUNT_RE.test(l) && !parseTime(l) && !/^(付款方式|支付方式|支付状态|交易状态|当前状态|订单号)/.test(l) && l.length >= 2) {
        merchant = l.slice(0, 60);
        break;
      }
    }
  }

  let time: number | null = null;
  for (const label of TIME_LABELS) {
    for (let i = 0; i < lines.length && time === null; i++) {
      const v = afterLabel(lines[i], label, lines, i);
      if (v) time = parseTime(v);
    }
    if (time !== null) break;
  }
  if (time === null) {
    for (const l of lines) {
      time = parseTime(l);
      if (time !== null) break;
    }
  }

  let method = '';
  for (const label of ['付款方式', '支付方式', '支付渠道', '付款渠道']) {
    for (let i = 0; i < lines.length; i++) {
      const v = afterLabel(lines[i], label, lines, i);
      if (v) {
        method = v.slice(0, 40);
        break;
      }
    }
    if (method) break;
  }

  let account: Source | null = null;
  if (/支付宝|alipay|蚂蚁财富|余额宝|花呗/i.test(joined)) account = 'alipay';
  else if (/微信支付|wechat|零钱支付|微信钱包/i.test(joined)) account = 'wechat';

  const confidence: OcrCandidate['confidence'] = best.score >= 7 ? 'high' : best.score >= 4 ? 'medium' : 'low';
  return { amount: best.cents, type, time, merchant, account, method, confidence, reason: lines[best.index] };
}

function parseTime(text: string): number | null {
  return parseBillTime(text);
}
