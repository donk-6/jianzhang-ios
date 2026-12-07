/** 解析一行 CSV（支持双引号包裹、转义引号、字段内换行）。 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** 把“表头行之前有说明文字”的账单切出来：返回表头行下标与数据行。 */
export function findHeaderRow(rows: string[][], required: string[]): number {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const cells = rows[i].map((c) => c.trim());
    if (required.every((r) => cells.some((c) => c.includes(r)))) return i;
  }
  return -1;
}
