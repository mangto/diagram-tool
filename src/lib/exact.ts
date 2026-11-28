/* 수치값을 '깔끔한 정확값'(정수, 분수, a√b/c, (a+b√c)/d, √(a+b√c) …)으로 인식·표시 + 수식 파서 */

export const MINUS = '−';

export type Rec =
  | { type: 'int'; n: number; v: number; cx: number }
  | { type: 'rat'; p: number; q: number; v: number; cx: number }
  | { type: 'surd'; c: number; q: number; d: number; v: number; cx: number } // c√d / q
  | { type: 'sum'; a: number; b: number; d: number; k: number; v: number; cx: number } // (a + b√d)/k
  | { type: 'sum2'; a: number; m: number; b: number; n: number; k: number; v: number; cx: number } // (a√m + b√n)/k
  | { type: 'nested'; a: number; b: number; d: number; s: number; v: number; cx: number }; // √(a + b√d)/s

export const gcd = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; };
const isSqFree = (n: number) => { for (let p = 2; p * p <= n; p++) if (n % (p * p) === 0) return false; return true; };
export function simplifySqrt(n: number): [number, number] {
  let s = 1, d = n;
  for (let p = 2; p * p <= d; p++) while (d % (p * p) === 0) { d /= p * p; s *= p; }
  return [s, d];
}
const SQF: number[] = []; for (let n = 2; n <= 30; n++) if (isSqFree(n)) SQF.push(n);
const SQF2 = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 21, 30];
const FAST1 = [2, 3, 5, 6, 7], FAST2 = [2, 3, 6];
const RANK: Record<Rec['type'], number> = { int: 0, rat: 1, surd: 2, sum: 3, sum2: 3, nested: 4 };
const cache = new Map<string, Rec | null>();

type Mode = 'n' | 'f' | 's';
export interface RecOpts { fast?: boolean; simple?: boolean }

/** fast: 탐색용(범위 축소), simple: 정수·분수·a√b/c 만 */
export function recognize(x: number | null | undefined, opts?: RecOpts): Rec | null {
  if (x == null || !isFinite(x)) return null;
  const mode: Mode = opts?.fast ? 'f' : opts?.simple ? 's' : 'n';
  const key = mode + x.toPrecision(12);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const r = recog(x, mode, false);
  if (cache.size > 30000) cache.clear();
  cache.set(key, r);
  return r;
}

function recog(x: number, mode: Mode, noNest: boolean): Rec | null {
  const ax = Math.abs(x), sg = x < 0 ? -1 : 1;
  const tol = 1e-9 * Math.max(1, ax);
  if (ax < 1e-11) return { type: 'int', n: 0, v: 0, cx: 0 };
  const n0 = Math.round(x);
  if (Math.abs(x - n0) < tol) return { type: 'int', n: n0, v: x, cx: 0 };
  for (let q = 2; q <= 64; q++) {
    const p = Math.round(x * q);
    if (Math.abs(x * q - p) < tol * q) { const g = gcd(p, q); return { type: 'rat', p: p / g, q: q / g, v: x, cx: 1 }; }
  }
  for (let q = 1; q <= 72; q++) {
    const v = (ax * q) * (ax * q), n = Math.round(v);
    if (n >= 2 && n <= 120000 && Math.abs(v - n) < 2e-9 * Math.max(1, v)) {
      const [s, d] = simplifySqrt(n);
      if (d > 1) { const g = gcd(s, q); return { type: 'surd', c: sg * s / g, q: q / g, d, v: x, cx: 2 }; }
    }
  }
  if (mode === 's') return null;
  const fast = mode === 'f';
  let best: Rec | null = null;
  const L1 = fast ? FAST1 : SQF, K = fast ? 4 : 12, B = fast ? 8 : 12;
  for (const d of L1) {
    const sd = Math.sqrt(d);
    for (let k = 1; k <= K; k++) for (let b = -B; b <= B; b++) {
      if (!b) continue;
      const a = x * k - b * sd, ar = Math.round(a);
      if (ar !== 0 && Math.abs(ar) <= 99 && Math.abs(a - ar) < 4 * tol * k) {
        if (gcd(gcd(ar, b), k) > 1) continue;
        const cx = 3 + (Math.abs(ar) + Math.abs(b) + k + d) / 200;
        if (!best || cx < best.cx) best = { type: 'sum', a: ar, b, d, k, v: x, cx };
      }
    }
  }
  const L2 = fast ? FAST2 : SQF2, K2 = fast ? 4 : 8, B2 = fast ? 6 : 8;
  for (let i = 0; i < L2.length; i++) for (let j = i + 1; j < L2.length; j++) {
    const m = L2[i], n = L2[j], sm = Math.sqrt(m), sn = Math.sqrt(n);
    for (let k = 1; k <= K2; k++) for (let b = -B2; b <= B2; b++) {
      if (!b) continue;
      const a = (x * k - b * sn) / sm, ar = Math.round(a);
      if (ar !== 0 && Math.abs(ar) <= 30 && Math.abs(a - ar) < 4 * tol * k) {
        if (gcd(gcd(ar, b), k) > 1) continue;
        const cx = 3.5 + (Math.abs(ar) + Math.abs(b) + k + m + n) / 200;
        if (!best || cx < best.cx) best = { type: 'sum2', a: ar, m, b, n, k, v: x, cx };
      }
    }
  }
  if (best) return best;
  if (!noNest && x > 0) {
    const inn = recog(x * x, mode, true);
    if (inn && inn.type === 'sum') {
      for (let s = 1; s <= 24; s++) {
        const s2 = s * s;
        if ((s2 * inn.a) % inn.k === 0 && (s2 * inn.b) % inn.k === 0)
          return { type: 'nested', a: s2 * inn.a / inn.k, b: s2 * inn.b / inn.k, d: inn.d, s, v: x, cx: 5 };
      }
    }
  }
  return null;
}

export const rank = (r: Rec | null) => (r ? RANK[r.type] : 9);
const intS = (n: number) => (n < 0 ? MINUS + (-n) : String(n));
const coef = (c: number, d: number) => { const a = Math.abs(c); return (a === 1 ? '' : a) + '√' + d; };
type Term = { neg: boolean; s: string };
function join(terms: Term[]) {
  let t = terms.slice();
  if (t.length === 2 && t[0].neg && !t[1].neg) t = [t[1], t[0]];
  return t.map((x, i) => (i === 0 ? (x.neg ? MINUS : '') : (x.neg ? MINUS : '+')) + x.s).join('');
}

export function toText(r: Rec | null): string | null {
  if (!r) return null;
  switch (r.type) {
    case 'int': return intS(r.n);
    case 'rat': return intS(r.p) + '/' + r.q;
    case 'surd': { const s = (r.c < 0 ? MINUS : '') + coef(r.c, r.d); return r.q === 1 ? s : s + '/' + r.q; }
    case 'sum': { const b = join([{ neg: r.a < 0, s: String(Math.abs(r.a)) }, { neg: r.b < 0, s: coef(r.b, r.d) }]); return r.k === 1 ? b : '(' + b + ')/' + r.k; }
    case 'sum2': { const b = join([{ neg: r.a < 0, s: coef(r.a, r.m) }, { neg: r.b < 0, s: coef(r.b, r.n) }]); return r.k === 1 ? b : '(' + b + ')/' + r.k; }
    case 'nested': { const b = join([{ neg: r.a < 0, s: String(Math.abs(r.a)) }, { neg: r.b < 0, s: coef(r.b, r.d) }]); return '√(' + b + ')' + (r.s > 1 ? '/' + r.s : ''); }
  }
}

const sq = (inner: string | number) => `<span class="sq">√<span class="rad">${inner}</span></span>`;
const coefH = (c: number, d: number) => { const a = Math.abs(c); return (a === 1 ? '' : a) + sq(d); };
const frac = (n: string | number, d: string | number) => `<span class="fr"><span class="nu">${n}</span><span class="de">${d}</span></span>`;

/** HTML (분수는 위아래, 근호는 윗줄) */
export function toHTML(r: Rec | null): string | null {
  if (!r) return null;
  switch (r.type) {
    case 'int': return intS(r.n);
    case 'rat': return (r.p < 0 ? MINUS : '') + frac(Math.abs(r.p), r.q);
    case 'surd': { const s = coefH(r.c, r.d); return (r.c < 0 ? MINUS : '') + (r.q === 1 ? s : frac(s, r.q)); }
    case 'sum': { const b = join([{ neg: r.a < 0, s: String(Math.abs(r.a)) }, { neg: r.b < 0, s: coefH(r.b, r.d) }]); return r.k === 1 ? b : frac(b, r.k); }
    case 'sum2': { const b = join([{ neg: r.a < 0, s: coefH(r.a, r.m) }, { neg: r.b < 0, s: coefH(r.b, r.n) }]); return r.k === 1 ? b : frac(b, r.k); }
    case 'nested': { const b = sq(join([{ neg: r.a < 0, s: String(Math.abs(r.a)) }, { neg: r.b < 0, s: coefH(r.b, r.d) }])); return r.s > 1 ? frac(b, r.s) : b; }
  }
}

export function dec(x: number | null | undefined, digits = 3): string {
  if (x == null || !isFinite(x)) return '-';
  const p = Math.pow(10, digits);
  let v = Math.round(x * p) / p; if (Object.is(v, -0)) v = 0;
  return String(v).replace('-', MINUS);
}
export const fmt = (x: number, opts?: RecOpts) => { const r = recognize(x, opts); return r ? toText(r)! : dec(x, 2); };
export const fmtH = (x: number, opts?: RecOpts) => { const r = recognize(x, opts); return r ? toHTML(r)! : '≈' + dec(x); };
/** 입력칸에 넣기 좋은 형태 (− → -) */
export const fmtInput = (x: number) => fmt(x).replace(/−/g, '-');
export function deg(x: number | null | undefined): string {
  if (x == null || !isFinite(x)) return '-';
  const r = Math.round(x); if (Math.abs(x - r) < 1e-6) return r + '°';
  const h = Math.round(x * 2); if (Math.abs(x * 2 - h) < 1e-6) return (h / 2) + '°';
  return '≈' + dec(x, 2) + '°';
}
export const degLabel = (x: number) => deg(x).replace('≈', '');
export const isSpecialDeg = (x: number) => Math.abs(x / 15 - Math.round(x / 15)) < 1e-7 || Math.abs(x / 18 - Math.round(x / 18)) < 1e-7;

/** LaTeX 입력 → 계산식: \frac{a}{b}, \sqrt{x}, \sqrt[n]{x}, \cdot, \pi, ^\circ … */
export function latexToExpr(src: string): string {
  let s = src.replace(/\$/g, '').replace(/\\left|\\right|\\displaystyle|\\[,;:!]|\\quad/g, '');
  s = s.replace(/\^\s*\{?\s*\\circ\s*\}?/g, '').replace(/\\degree/g, '');
  s = s.replace(/\\(cdot|times)/g, '*').replace(/\\div/g, '/').replace(/\\pi/g, 'pi');
  s = s.replace(/\\(sin|cos|tan)/g, '$1').replace(/\\sqrt\s*(?![\s{[])(\d|\w)/g, '\\sqrt{$1}');
  // 중괄호 하나 읽기
  const group = (i: number): [string, number] => {
    while (s[i] === ' ') i++;
    if (s[i] !== '{') return [s[i] ?? '', i + 1];
    let d = 0, j = i;
    for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (d === 0) break; } }
    return [s.slice(i + 1, j), j + 1];
  };
  const conv = (str: string): string => {
    const save = s; s = str;
    let out = '', i = 0;
    while (i < s.length) {
      const m = /^\\([dt]?frac|sqrt)/.exec(s.slice(i));
      if (m) {
        i += m[0].length;
        if (m[1] === 'sqrt') {
          let n = '';
          while (s[i] === ' ') i++;
          if (s[i] === '[') { const j = s.indexOf(']', i); n = s.slice(i + 1, j); i = j + 1; }
          const [a, j] = group(i); i = j;
          out += n ? `((${conv(a)})^(1/(${conv(n)})))` : `√(${conv(a)})`;
        } else {
          const [a, j] = group(i); const [b, k] = group(j); i = k;
          out += `((${conv(a)})/(${conv(b)}))`;
        }
        continue;
      }
      out += s[i] === '{' ? '(' : s[i] === '}' ? ')' : s[i];
      i++;
    }
    s = save;
    return out;
  };
  return conv(s);
}

/** 수식 파서: 2√3, √(13+4√3), 3/2, 2sqrt3, sin30, pi, \frac{\sqrt3}{2} … */
export function parse(str: string | number | null | undefined): number {
  if (typeof str === 'number') return str;
  let s = String(str ?? '').trim();
  if (!s) return NaN;
  if (/[\\{}$]/.test(s)) s = latexToExpr(s);
  s = s.replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/°/g, '').replace(/루트/g, '√');
  type Tok = { t: string; v?: number | string };
  const toks: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; toks.push({ t: 'num', v: parseFloat(s.slice(i, j)) }); i = j; continue; }
    if (/[a-zA-Zπ]/.test(ch)) { let j = i; while (j < s.length && /[a-zA-Zπ]/.test(s[j])) j++; toks.push({ t: 'id', v: s.slice(i, j).toLowerCase() }); i = j; continue; }
    if ('+-*/^()√'.includes(ch)) { toks.push({ t: ch }); i++; continue; }
    return NaN;
  }
  let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const FN: Record<string, (d: number) => number> = { sqrt: Math.sqrt, sin: d => Math.sin(d * Math.PI / 180), cos: d => Math.cos(d * Math.PI / 180), tan: d => Math.tan(d * Math.PI / 180) };
  const starts = (tk?: Tok) => !!tk && (tk.t === 'num' || tk.t === '(' || tk.t === '√' || tk.t === 'id');
  const expr = (): number => { let v = term(); while (peek() && (peek().t === '+' || peek().t === '-')) { const op = next().t; const r = term(); v = op === '+' ? v + r : v - r; } return v; };
  const term = (): number => {
    let v = unary();
    for (;;) {
      const tk = peek(); if (!tk) break;
      if (tk.t === '*' || tk.t === '/') { next(); const r = unary(); v = tk.t === '*' ? v * r : v / r; }
      else if (starts(tk)) v *= power();
      else break;
    }
    return v;
  };
  const unary = (): number => { const tk = peek(); if (tk && tk.t === '-') { next(); return -unary(); } if (tk && tk.t === '+') { next(); return unary(); } return power(); };
  const power = (): number => { let b = primary(); if (peek() && peek().t === '^') { next(); b = Math.pow(b, unary()); } return b; };
  const primary = (): number => {
    const tk = next(); if (!tk) throw 0;
    if (tk.t === 'num') return tk.v as number;
    if (tk.t === '(') { const v = expr(); const c = next(); if (!c || c.t !== ')') throw 0; return v; }
    if (tk.t === '√') return Math.sqrt(primary());
    if (tk.t === 'id') {
      const id = tk.v as string;
      if (id === 'pi' || id === 'π') return Math.PI;
      if (FN[id]) return FN[id](primary());
    }
    throw 0;
  };
  try { const v = expr(); return p === toks.length ? v : NaN; } catch { return NaN; }
}
