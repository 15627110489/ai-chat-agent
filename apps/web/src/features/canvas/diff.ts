export const RAIL_MIN_WIDTH_PX = 360;
export const RAIL_DEFAULT_WIDTH_PX = 440;

export function clampRailWidth(desiredWidth: number, viewportWidth: number): number {
  const ratio = viewportWidth < 1040 ? 0.46 : 0.55;
  const maxAllowed = Math.max(RAIL_MIN_WIDTH_PX, Math.floor(viewportWidth * ratio));
  return Math.max(RAIL_MIN_WIDTH_PX, Math.min(maxAllowed, Math.round(desiredWidth)));
}

export type DiffCellKind = 'equal' | 'add' | 'del' | 'empty';

export interface SplitDiffRow {
  leftLineNo: number | null;
  leftText: string;
  leftKind: DiffCellKind;
  rightLineNo: number | null;
  rightText: string;
  rightKind: DiffCellKind;
}

interface RawOp {
  kind: 'equal' | 'add' | 'del';
  text: string;
}

function splitLines(text: string): string[] {
  if (!text) {
    return [];
  }
  return text.replace(/\r\n/g, '\n').split('\n');
}

export function computeSplitDiff(beforeText: string, afterText: string): SplitDiffRow[] {
  const a = splitLines(beforeText);
  const b = splitLines(afterText);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const ops: RawOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'equal', text: a[i] ?? '' });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      ops.push({ kind: 'del', text: a[i] ?? '' });
      i += 1;
    } else {
      ops.push({ kind: 'add', text: b[j] ?? '' });
      j += 1;
    }
  }
  while (i < m) {
    ops.push({ kind: 'del', text: a[i] ?? '' });
    i += 1;
  }
  while (j < n) {
    ops.push({ kind: 'add', text: b[j] ?? '' });
    j += 1;
  }

  const rows: SplitDiffRow[] = [];
  let leftNo = 1;
  let rightNo = 1;
  let idx = 0;

  while (idx < ops.length) {
    const op = ops[idx]!;
    if (op.kind === 'equal') {
      rows.push({
        leftLineNo: leftNo++,
        leftText: op.text,
        leftKind: 'equal',
        rightLineNo: rightNo++,
        rightText: op.text,
        rightKind: 'equal',
      });
      idx += 1;
      continue;
    }

    const dels: string[] = [];
    const adds: string[] = [];
    while (idx < ops.length && ops[idx]!.kind === 'del') {
      dels.push(ops[idx]!.text);
      idx += 1;
    }
    while (idx < ops.length && ops[idx]!.kind === 'add') {
      adds.push(ops[idx]!.text);
      idx += 1;
    }
    const pairCount = Math.max(dels.length, adds.length);
    for (let k = 0; k < pairCount; k += 1) {
      const hasLeft = k < dels.length;
      const hasRight = k < adds.length;
      rows.push({
        leftLineNo: hasLeft ? leftNo++ : null,
        leftText: hasLeft ? (dels[k] ?? '') : '',
        leftKind: hasLeft ? 'del' : 'empty',
        rightLineNo: hasRight ? rightNo++ : null,
        rightText: hasRight ? (adds[k] ?? '') : '',
        rightKind: hasRight ? 'add' : 'empty',
      });
    }
  }

  return rows;
}

export function summarizeDiff(rows: ReadonlyArray<SplitDiffRow>): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.leftKind === 'del') {
      removed += 1;
    }
    if (row.rightKind === 'add') {
      added += 1;
    }
  }
  return { added, removed };
}
