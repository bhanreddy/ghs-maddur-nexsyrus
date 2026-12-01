import type { Config, Token } from './contracts';
export type Operation = { kind: 'match' | 'uncertain' | 'substitution' | 'deletion' | 'insertion'; reference: number | null; spoken: number | null };
export interface Alignment { operations: Operation[]; attempted: number; bounded: boolean; cells: number }

/** A deterministic, deliberately conservative near-match key; used for alignment ONLY. */
function phonetic(word: string): string {
  'worklet';
  return word.slice(0, 1) + word.slice(1).replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
}

/** Banded edit distance, free reference suffix, with backtrace. Tie order: diagonal, deletion, insertion. */
export function align(reference: Token[], spoken: string[], config: Config, freePrefix = false, fixedEnd = false): Alignment {
  'worklet';
  if (reference.length > config.maxSpoken || spoken.length > config.maxSpoken) throw new Error('Alignment input exceeds limit');
  const n = reference.length, m = spoken.length, band = config.band;
  if (!m) return { operations: [], attempted: 0, bounded: false, cells: 0 };
  const rows: { lo: number; values: number[]; trace: number[] }[] = [];
  let cells = 0, best = Infinity, endpoint = -1;
  for (let i = 0; i <= n; i++) {
    const lo = Math.max(0, i - band), hi = Math.min(m, i + band);
    const row = { lo, values: [] as number[], trace: [] as number[] };
    rows.push(row);
    for (let j = lo; j <= hi; j++) {
      cells++;
      let value = Infinity, trace = 0;
      if (i === 0 && j === 0) value = 0;
      if (i > 0 && j > 0) {
        const old = rows[i - 1];
        const a = reference[i - 1].text, b = spoken[j - 1];
        const cost = a === b ? config.costs.exact : a.length > 2 && b.length > 2 && phonetic(a) === phonetic(b) ? config.costs.near : config.costs.substitution;
        value = (old.values[j - 1 - old.lo] ?? Infinity) + cost;
        trace = a === b ? 1 : cost === config.costs.near ? 2 : 3;
      }
      if (i > 0) {
        const old = rows[i - 1];
        const candidate = (old.values[j - old.lo] ?? Infinity) + config.costs.deletion;
        if (candidate < value - 1e-9) { value = candidate; trace = 4; }
      }
      if (freePrefix && j === 0) { value = 0; trace = 4; }
      if (j > lo) {
        const candidate = row.values[j - 1 - lo] + config.costs.insertion;
        if (candidate < value - 1e-9) { value = candidate; trace = 5; }
      }
      row.values.push(value); row.trace.push(trace);
      if (j === m && (!fixedEnd || i === n) && value < best - 1e-9) { best = value; endpoint = i; }
    }
  }
  if (endpoint < 0 || !Number.isFinite(best)) return { operations: [], attempted: 0, bounded: true, cells };
  const operations: Operation[] = [];
  let i = endpoint, j = m;
  while (i || j) {
    const row = rows[i], trace = row.trace[j - row.lo];
    // A best path touching the artificial boundary is not reliable evidence.
    if (Math.abs(i - j) >= band) return { operations: [], attempted: 0, bounded: true, cells };
    if (trace >= 1 && trace <= 3) {
      operations.push({ kind: trace === 1 ? 'match' : trace === 2 ? 'uncertain' : 'substitution', reference: --i, spoken: --j });
    } else if (trace === 4) operations.push({ kind: 'deletion', reference: --i, spoken: null });
    else if (trace === 5) operations.push({ kind: 'insertion', reference: null, spoken: --j });
    else return { operations: [], attempted: 0, bounded: true, cells };
  }
  operations.reverse();
  return { operations, attempted: endpoint, bounded: false, cells };
}

/** Repair a free suffix that absorbed a forward text anchor as a cheap insertion.
 * One exact anchor may bridge the forward window; longer skips require two adjacent anchors.
 * This does not make phonetic guesses correct or charge unread trailing reference text.
 */
export function reconcileFinal(reference: Token[], spoken: string[], config: Config): Alignment {
  'worklet';
  const initial = align(reference, spoken, config);
  if (initial.bounded) return initial;
  let trailing = initial.operations.length;
  while (trailing > 0 && initial.operations[trailing - 1].kind === 'insertion') trailing--;
  const extras = initial.operations.slice(trailing);
  let end = initial.attempted;
  for (let e = 0; e < extras.length; e++) {
    const spokenIndex = extras[e].spoken!;
    for (let r = end; r < Math.min(reference.length, initial.attempted + config.live.recovery); r++) {
      if (reference[r].text !== spoken[spokenIndex]) continue;
      const near = r - end < config.live.forward;
      const pair = reference[r + 1]?.text === spoken[spokenIndex + 1];
      if (near || pair) { end = r + 1; break; }
    }
  }
  if (end === initial.attempted) return initial;
  const reconciled = align(reference.slice(0, end), spoken, config, false, true);
  return { ...reconciled, cells: initial.cells + reconciled.cells };
}
