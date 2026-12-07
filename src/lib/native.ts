import Constants from 'expo-constants';
import { openDatabaseAsync } from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { extractBillFiles, type ExtractedFile } from './bills/importFlow';
import { DB_NAME, getDb, resetDbConnection } from './db';
import { parseOcrLines, type OcrCandidate } from './ocr/parse';

export const isNative = Platform.OS !== 'web';
export const isIOS = Platform.OS === 'ios';

const strip = (p: string) => p.replace(/^file:\/\//, '');

// 以下原生模块只存在于 iPhone。require 只会写在 iOS 分支里，网页预览时不会执行
const iCloud = isNative
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@oleg_svetlichnyi/expo-icloud-storage') as typeof import('@oleg_svetlichnyi/expo-icloud-storage'))
  : null;
const TextReader = isNative
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('react-native-text-reader') as { default: typeof import('react-native-text-reader').default }).default
  : null;
const Zip = isNative
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('react-native-zip-archive') as typeof import('react-native-zip-archive'))
  : null;

/* ---------- 读文件 / 解压 ---------- */

export async function readBytes(path: string): Promise<Uint8Array> {
  return new File(path).bytes();
}

export async function readText(path: string): Promise<string> {
  return new File(path).text();
}

async function listBillFiles(dir: Directory): Promise<ExtractedFile[]> {
  const out: ExtractedFile[] = [];
  for (const item of dir.list()) {
    if (item instanceof Directory) out.push(...(await listBillFiles(item)));
    else if (/\.(csv|xlsx|xls|et)$/i.test(item.uri)) out.push({ path: item.uri, name: item.uri.split('/').pop() ?? 'bill.csv' });
  }
  return out;
}

export async function copyToCache(uri: string, name: string): Promise<string> {
  const src = new File(uri);
  const dst = new File(Paths.cache, name);
  if (dst.exists) dst.delete();
  dst.create();
  await dst.write(await src.bytes());
  return dst.uri;
}

/** 用户选中的账单文件（可能是带密码的 zip）→ 可解析的文件列表 */
export async function extractFiles(file: { uri: string; name: string }, password: string | null) {
  if (file.name.toLowerCase().endsWith('.zip') && !Zip) throw new Error('解压账单压缩包需要在 iPhone 上进行。');
  return extractBillFiles(file, password, {
    cacheDir: Paths.cache.uri,
    isPasswordProtected: (path) => Zip!.isPasswordProtected(strip(path)),
    unzip: async (path, outDir, pw) => {
      if (pw) await Zip!.unzipWithPassword(strip(path), strip(outDir), pw);
      else await Zip!.unzip(strip(path), strip(outDir), 'GBK');
    },
    listFiles: async (dir) => listBillFiles(new Directory(dir)),
    copyToCache,
  });
}

export async function cleanCacheDir(path: string) {
  try {
    const d = new Directory(path);
    if (d.exists) d.delete();
  } catch {
    // ignore
  }
}

/* ---------- 截图文字识别（苹果自带 Vision，离线） ---------- */

export async function recognizeImage(uri: string): Promise<string[]> {
  if (!TextReader) throw new Error('截图识别需要在 iPhone 上运行。');
  return TextReader.read(uri, { recognitionLanguages: ['zh-Hans', 'en-US'], recognitionLevel: 'accurate' });
}

export async function recognizeScreenshot(uri: string): Promise<OcrCandidate | null> {
  const lines = await recognizeImage(uri);
  return parseOcrLines(lines);
}

/* ---------- 分享扩展收件箱（App Group 共享目录） ---------- */

export function appGroupId(): string {
  const bundle = Constants.expoConfig?.ios?.bundleIdentifier ?? 'com.wb29179.jianzhang';
  return `group.${bundle}`;
}

function sharedContainer(): Directory | null {
  const containers = Paths.appleSharedContainers;
  if (!containers) return null;
  return containers[appGroupId()] ?? Object.values(containers)[0] ?? null;
}

export interface ShareInbox {
  images: string[];
  files: { uri: string; name: string }[];
}

/** 读取分享扩展放进共享目录的图片与文件 */
export function readShareInbox(): ShareInbox {
  const inbox: ShareInbox = { images: [], files: [] };
  const container = sharedContainer();
  if (!container) return inbox;
  const dir = new Directory(container, 'sharedData');
  if (!dir.exists) return inbox;
  for (const item of dir.list()) {
    if (item instanceof Directory) continue;
    const name = decodeURIComponent(item.uri.split('/').pop() ?? '');
    if (/\.(png|jpe?g|heic|heif|gif|webp)$/i.test(name)) inbox.images.push(item.uri);
    else inbox.files.push({ uri: item.uri, name });
  }
  return inbox;
}

export function clearShareInbox() {
  const container = sharedContainer();
  if (!container) return;
  const dir = new Directory(container, 'sharedData');
  if (dir.exists) {
    for (const item of dir.list()) {
      if (item instanceof Directory) item.delete();
      else item.delete();
    }
  }
}

/* ---------- iCloud 备份 ---------- */

const BACKUP_DIR = 'Backups';

export function dbFilePath(): string {
  return `${strip(Paths.document.uri).replace(/\/$/, '')}/${DB_NAME}`;
}

export async function icloudAvailable(): Promise<boolean> {
  if (!isIOS || !iCloud) return false;
  try {
    return await iCloud.isICloudAvailableAsync();
  } catch {
    return false;
  }
}

export interface BackupInfo {
  name: string;
  path: string;
}

export async function listBackups(): Promise<BackupInfo[]> {
  if (!iCloud) return [];
  const names = (await iCloud.readDirAsync(BACKUP_DIR, { isFullPath: false }).catch(() => [] as string[])) as string[];
  return names
    .filter((n) => n.endsWith('.db'))
    .sort()
    .reverse()
    .map((n) => ({ name: n, path: `${iCloud.defaultICloudContainerPath}/Documents/${BACKUP_DIR}/${n}` }));
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** 用 SQLite 自带的 VACUUM INTO 生成一致的快照，再上传到 iCloud Drive。 */
export async function backupToIcloud(): Promise<BackupInfo> {
  if (!iCloud) throw new Error('iCloud 备份需要在 iPhone 上进行。');
  if (!(await icloudAvailable())) throw new Error('iCloud 暂不可用。请确认手机已登录 iCloud 并打开了“iCloud 云盘”。');
  const name = `jianzhang-${stamp()}.db`;
  const local = new File(Paths.cache, name);
  if (local.exists) local.delete();
  const db = await getDb();
  await db.execAsync(`VACUUM INTO '${strip(local.uri)}'`);
  await iCloud.createDirAsync(BACKUP_DIR).catch(() => false);
  await iCloud.uploadFileAsync({ destinationPath: `${BACKUP_DIR}/${name}`, filePath: strip(local.uri) });
  local.delete();
  // 只保留最近 10 份
  const all = await listBackups();
  for (const old of all.slice(10)) {
    await iCloud.unlinkAsync(old.path).catch(() => false);
  }
  return { name, path: `${iCloud.defaultICloudContainerPath}/Documents/${BACKUP_DIR}/${name}` };
}

/** 从 iCloud 下载备份并覆盖本机数据库。 */
export async function restoreFromIcloud(backup: BackupInfo): Promise<void> {
  if (!iCloud) throw new Error('iCloud 恢复需要在 iPhone 上进行。');
  const target = dbFilePath();
  await resetDbConnection();
  const dir = new Directory(Paths.cache, 'restore');
  if (dir.exists) dir.delete();
  dir.create();
  const downloaded = await iCloud.downloadFileAsync(backup.path, strip(dir.uri));
  const src = new File(downloaded);
  // 先校验能打开
  const probe = new File(dir, 'probe.db');
  if (probe.exists) probe.delete();
  probe.create();
  await probe.write(await src.bytes());
  const check = await openDatabaseAsync('probe.db', {}, strip(dir.uri));
  const row = await check.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  await check.closeAsync();
  if (row?.integrity_check !== 'ok') throw new Error('备份文件已损坏，无法恢复。');
  for (const suffix of ['', '-wal', '-shm']) {
    const f = new File(`${target}${suffix}`);
    if (f.exists) f.delete();
  }
  const dst = new File(target);
  dst.create();
  await dst.write(await src.bytes());
  dir.delete();
  await getDb();
}

/* ---------- 导出 ---------- */

export async function writeExportFile(csv: string): Promise<string> {
  const f = new File(Paths.cache, `jianzhang-export-${stamp()}.csv`);
  if (f.exists) f.delete();
  f.create();
  await f.write(csv);
  return f.uri;
}
