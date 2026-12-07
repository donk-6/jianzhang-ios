/** 金额统一用“分”的整数保存，避免浮点误差。 */

export function toCents(value: string | number): number {
  if (typeof value === 'number') return Math.round(value * 100);
  const cleaned = value.replace(/[¥￥,\s元]/g, '').replace(/[−–—]/g, '-');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatMoney(cents: number, opts: { sign?: boolean; decimals?: boolean } = {}): string {
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const body = `${whole.toLocaleString('en-US')}${opts.decimals === false ? '' : `.${String(frac).padStart(2, '0')}`}`;
  if (cents < 0) return `-${body}`;
  return opts.sign && cents > 0 ? `+${body}` : body;
}

export function formatYuan(cents: number): string {
  return `¥${formatMoney(cents)}`;
}

/** 紧凑显示：12500 元 → 1.25万 */
export function formatCompact(cents: number): string {
  const yuan = Math.abs(fromCents(cents));
  const sign = cents < 0 ? '-' : '';
  if (yuan >= 10000) return `${sign}${(yuan / 10000).toFixed(yuan >= 100000 ? 0 : 2).replace(/\.?0+$/, '')}万`;
  return `${sign}${formatMoney(Math.abs(Math.round(cents)))}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthRange(key: string): { start: number; end: number } {
  const [y, m] = key.split('-').map(Number);
  const start = new Date(y, m - 1, 1).getTime();
  return { start, end: new Date(y, m, 1).getTime() };
}

export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function formatDayHeader(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const that = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((today - that) / 86400000);
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  return `${d.getMonth() + 1}月${d.getDate()}日 周${week}`;
}

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${dayKey(ms)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function labelOfMonth(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const now = new Date();
  if (y === now.getFullYear()) return `${m}月`;
  return `${y}年${m}月`;
}
