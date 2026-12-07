import cp936 from './tables/cp936.json';
import gbkAdded from './tables/gbk-added.json';

type Chunk = (string | number)[];

let table: Map<number, number> | null = null;

/** 用 iconv-lite 的 GBK 映射表构建“双字节码 → Unicode”查找表。 */
function getTable(): Map<number, number> {
  if (table) return table;
  const map = new Map<number, number>();
  const chunks = [...(cp936 as Chunk[]), ...(gbkAdded as unknown as Chunk[])];
  for (const chunk of chunks) {
    let addr = parseInt(String(chunk[0]), 16);
    let prev = 0;
    for (let k = 1; k < chunk.length; k++) {
      const part = chunk[k];
      if (typeof part === 'string') {
        for (let l = 0; l < part.length; l++) {
          const code = part.charCodeAt(l);
          if (code >= 0xd800 && code < 0xdc00) {
            l++;
            continue; // 代理对（极少见的增补字符）直接跳过
          }
          if (code > 0x0ff0 && code <= 0x0fff) {
            l += 0xfff - code; // 字符序列编码，跳过
            continue;
          }
          map.set(addr++, code);
          prev = code;
        }
      } else {
        for (let i = 0; i < part; i++) map.set(addr++, ++prev);
      }
    }
  }
  table = map;
  return map;
}

export function decodeGbk(bytes: Uint8Array): string {
  const map = getTable();
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 0x80) {
      out += String.fromCharCode(b);
      continue;
    }
    const b2 = bytes[i + 1];
    if (b2 === undefined) {
      out += '\ufffd';
      break;
    }
    const code = (b << 8) | b2;
    const u = map.get(code);
    out += u === undefined ? '\ufffd' : String.fromCharCode(u);
    i++;
  }
  return out;
}

/**
 * 账单文件解码：支付宝导出的是 GBK，微信是 UTF-8。先按严格 UTF-8 试，失败再按 GBK。
 * 返回 encoding，方便在界面上提示用户。
 */
export function decodeBillBytes(input: Uint8Array): { text: string; encoding: 'utf-8' | 'gbk' } {
  let bytes = input;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    bytes = bytes.subarray(3);
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, encoding: 'utf-8' };
  } catch {
    return { text: decodeGbk(bytes), encoding: 'gbk' };
  }
}
