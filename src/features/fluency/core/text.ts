import type { Config, Grade, Token } from './contracts';

function numberWords(raw: string): string[] {
  'worklet';
  const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const cleaned = raw.replace(/,/g, '');
  if (/^\d+\.\d+$/.test(cleaned)) {
    const [whole, fraction] = cleaned.split('.');
    return [...numberWords(whole), 'point', ...fraction.split('').map(d => ones[Number(d)])];
  }
  if (/^0\d+$/.test(cleaned)) return cleaned.split('').map(d => ones[Number(d)]);
  const n = Number(cleaned);
  if (!Number.isInteger(n) || n > 999999999) return [raw];
  if (n < 20) return [ones[n]];
  if (n < 100) return n % 10 ? [tens[Math.floor(n / 10)], ones[n % 10]] : [tens[n / 10]];
  const scale = n >= 1000000 ? 1000000 : n >= 1000 ? 1000 : 100;
  const name = scale === 1000000 ? 'million' : scale === 1000 ? 'thousand' : 'hundred';
  return [...numberWords(String(Math.floor(n / scale))), name, ...(n % scale ? numberWords(String(n % scale)) : [])];
}

/** Plain text only: never render this input as HTML. Offsets always address the original string. */
export function normalize(source: string, config: Config): Token[] {
  'worklet';
  if (source.length > 120000) throw new Error('Text exceeds character limit');
  const tokens: Token[] = [];
  const pattern = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu;
  const matches = Array.from(source.matchAll(pattern));
  if (matches.length > config.maxSpoken) throw new Error('Text exceeds token limit');
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const start = match.index!;
    const end = start + match[0].length;
    const raw = match[0].toLowerCase().replace(/’/g, "'");
    const normalized = config.variants[raw] ?? raw;
    const words = config.expansions[normalized] ?? (/^[\d,.]+$/.test(normalized) ? numberWords(normalized) : [normalized]);
    const suffix = source.slice(end, matches[i + 1]?.index ?? source.length);
    // A period after a known abbreviation/initial is not a sentence boundary.
    const abbreviation = ['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'etc'].includes(raw) || /^[a-z]$/.test(raw);
    const boundary = /[!?]/.test(suffix) || (/\./.test(suffix) && !abbreviation) ? 'sentence' : /[,;:]/.test(suffix) ? 'clause' : 'none';
    words.forEach((text, j) => tokens.push({ text, start, end, sourceWord: i, boundary: j === words.length - 1 ? boundary : 'none' }));
  }
  return tokens;
}

export interface Page { startToken: number; endToken: number; start: number; end: number; text: string }
export function paginate(source: string, grade: Grade, config: Config): Page[] {
  const tokens = normalize(source, config);
  const count = tokens.length ? tokens[tokens.length - 1].sourceWord + 1 : 0;
  if (count > config.maxWords) throw new Error('Passage exceeds 3,000 words');
  const [low, high] = config.grades[grade].page;
  const pages: Page[] = [];
  let start = 0;
  while (start < tokens.length) {
    let end = start;
    let sentence = -1;
    while (end < tokens.length && tokens[end].sourceWord - tokens[start].sourceWord < high) {
      if (tokens[end].boundary === 'sentence' && tokens[end].sourceWord - tokens[start].sourceWord + 1 >= low) sentence = end + 1;
      end++;
    }
    if (end < tokens.length && sentence > start) end = sentence;
    const from = pages.length ? tokens[start].start : 0;
    const to = end === tokens.length ? source.length : tokens[end].start;
    pages.push({ startToken: start, endToken: end, start: from, end: to, text: source.slice(from, to) });
    start = end;
  }
  return pages;
}
