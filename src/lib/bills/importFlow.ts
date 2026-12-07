import { type TransactionInput, type Source } from '../categories';
import { parseBillTime } from './types';
import { parseBillFile, prepareImport, linkRefunds, type BillRow } from './parse';

export type { BillRow };

export interface PickedFile {
  uri: string;
  name: string;
}

export interface ExtractedFile {
  path: string;
  name: string;
}

export interface ExtractResult {
  files: ExtractedFile[];
  needsPassword: boolean;
}

const stripFileScheme = (p: string) => p.replace(/^file:\/\//, '');

/**
 * 处理用户选中的文件：zip 就解压到缓存目录并列出其中的账单文件，其它原样返回。
 * nativeFs 由调用方注入，方便在非原生环境里替换。
 */
export async function extractBillFiles(
  file: PickedFile,
  password: string | null,
  deps: {
    cacheDir: string;
    isPasswordProtected: (path: string) => Promise<boolean>;
    unzip: (path: string, outDir: string, password: string | null) => Promise<void>;
    listFiles: (dir: string) => Promise<ExtractedFile[]>;
    copyToCache: (uri: string, name: string) => Promise<string>;
  },
): Promise<ExtractResult> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.zip')) return { files: [{ path: file.uri, name: file.name }], needsPassword: false };
  const zipPath = await deps.copyToCache(file.uri, `bill-${Date.now()}.zip`);
  const protectedZip = await deps.isPasswordProtected(zipPath);
  if (protectedZip && !password) return { files: [], needsPassword: true };
  const outDir = `${deps.cacheDir.replace(/\/$/, '')}/unzipped-${Date.now()}`;
  await deps.unzip(zipPath, outDir, protectedZip ? password : null);
  const files = await deps.listFiles(outDir);
  if (!files.length) throw new Error('压缩包里没有找到账单文件（支持 CSV / Excel）。');
  return { files, needsPassword: false };
}

export interface ImportSummary {
  source: Source;
  files: string[];
  encoding: string;
  totalRows: number;
  expense: number;
  income: number;
  refundsLinked: number;
  refundsUnlinked: number;
  skippedRows: number;
  inserted: number;
  skippedDuplicates: number;
  mergedOcr: number;
  rangeStart: number | null;
  rangeEnd: number | null;
}

/**
 * 解析并入库。每个来源（支付宝/微信）单独处理，退款在消费入库后再关联。
 */
export async function runImport(
  files: ExtractedFile[],
  deps: {
    readBytes: (path: string) => Promise<Uint8Array>;
    accountId: (source: 'alipay' | 'wechat') => Promise<number>;
    insert: (rows: TransactionInput[]) => Promise<{ inserted: number; skipped: number; mergedOcr: number }>;
    findRefundTarget: (row: BillRow) => Promise<{ id: number; categoryId: string } | null>;
    record: (s: { source: Source; fileName: string; rangeStart: number | null; rangeEnd: number | null; imported: number; skipped: number }) => Promise<void>;
  },
): Promise<ImportSummary> {
  const groups = new Map<'alipay' | 'wechat', { rows: BillRow[]; files: string[]; skipped: number; encoding: string }>();
  let recognized = 0;
  for (const f of files) {
    const bytes = await deps.readBytes(f.path);
    const parsed = parseBillFile(bytes, f.name);
    if (!parsed.headerFound) continue;
    recognized++;
    const g = groups.get(parsed.source) ?? { rows: [], files: [], skipped: 0, encoding: parsed.encoding };
    g.rows.push(...parsed.rows);
    g.files.push(f.name);
    g.skipped += parsed.skipped;
    groups.set(parsed.source, g);
  }
  if (!recognized) throw new Error('无法识别账单内容。请确认选择的是“用于个人对账”导出的 CSV 或 Excel 文件。');

  // 多个文件合并成一个汇总；来源不同则分别统计后相加
  const summary: ImportSummary = {
    source: [...groups.keys()][0],
    files: [],
    encoding: '',
    totalRows: 0,
    expense: 0,
    income: 0,
    refundsLinked: 0,
    refundsUnlinked: 0,
    skippedRows: 0,
    inserted: 0,
    skippedDuplicates: 0,
    mergedOcr: 0,
    rangeStart: null,
    rangeEnd: null,
  };
  for (const [source, g] of groups) {
    const accountId = await deps.accountId(source);
    const prepared = prepareImport(g.rows, accountId);
    const first = await deps.insert(prepared.entries);
    const linked = await linkRefunds(prepared.refunds, deps.findRefundTarget);
    const second = await deps.insert(linked.inputs);
    summary.files.push(...g.files);
    summary.encoding = summary.encoding || g.encoding;
    summary.totalRows += g.rows.length;
    summary.expense += prepared.stats.expense;
    summary.income += prepared.stats.income;
    summary.refundsLinked += linked.linked;
    summary.refundsUnlinked += linked.unlinked;
    summary.skippedRows += g.skipped + prepared.stats.skipped;
    summary.inserted += first.inserted + second.inserted;
    summary.skippedDuplicates += first.skipped + second.skipped;
    summary.mergedOcr += first.mergedOcr + second.mergedOcr;
    summary.rangeStart = minOrNull(summary.rangeStart, prepared.stats.start);
    summary.rangeEnd = maxOrNull(summary.rangeEnd, prepared.stats.end);
    await deps.record({
      source,
      fileName: g.files.join('、'),
      rangeStart: prepared.stats.start,
      rangeEnd: prepared.stats.end,
      imported: first.inserted + second.inserted,
      skipped: first.skipped + second.skipped,
    });
  }
  return summary;
}

function minOrNull(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

function maxOrNull(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}
