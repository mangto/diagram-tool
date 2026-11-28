/* 삼각형 풀이(사인·코사인법칙) + 깔끔한 상황 탐색 */
import * as Exact from './exact';

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const SN = ['a', 'b', 'c'], AN = ['A', 'B', 'C'];
const f = (x: number) => Exact.fmt(x);
const clamp = (x: number) => Math.max(-1, Math.min(1, x));
const near = (x: number, y: number) => Math.abs(x - y) < 1e-9 * Math.max(1, Math.abs(x));
type T3 = [number, number, number];

export interface Derived { s: T3; cos: T3; sin: T3; ang: T3; S: number; R: number; r: number; h: T3; m: T3; t: T3 }

export function derive(s: number[]): Derived | null {
  const [a, b, c] = s;
  const P = (a + b + c) * (-a + b + c) * (a - b + c) * (a + b - c);
  if (!(P > 0)) return null;
  const S = Math.sqrt(P) / 4;
  const cos: T3 = [(b * b + c * c - a * a) / (2 * b * c), (c * c + a * a - b * b) / (2 * c * a), (a * a + b * b - c * c) / (2 * a * b)];
  const sin: T3 = [2 * S / (b * c), 2 * S / (c * a), 2 * S / (a * b)];
  const ang = cos.map(x => Math.acos(clamp(x)) * R2D) as T3;
  const per = (fn: (i: number, j: number, k: number) => number) => [0, 1, 2].map(i => fn(i, (i + 1) % 3, (i + 2) % 3)) as T3;
  return {
    s: [a, b, c], cos, sin, ang, S, R: a * b * c / (4 * S), r: 2 * S / (a + b + c),
    h: s.map(x => 2 * S / x) as T3,
    m: per((i, j, k) => 0.5 * Math.sqrt(Math.max(0, 2 * s[j] ** 2 + 2 * s[k] ** 2 - s[i] ** 2))),
    t: per((i, j, k) => 2 * s[j] * s[k] * Math.sqrt((1 + cos[i]) / 2) / (s[j] + s[k])),
  };
}

export interface SolveInput { a: number; b: number; c: number; A: number; B: number; C: number; R: number }
export type SolveResult = { error: string; steps?: string[] } | { error?: undefined; sols: Derived[]; steps: string[]; notes: string[] };

export function solve(inp: SolveInput): SolveResult {
  const s: (number | null)[] = [inp.a, inp.b, inp.c].map(v => (isFinite(v) && v > 0 ? v : null));
  const A: (number | null)[] = [inp.A, inp.B, inp.C].map(v => (isFinite(v) && v > 0 ? v : null));
  let R = isFinite(inp.R) && inp.R > 0 ? inp.R : null;
  const steps: string[] = [], notes: string[] = [];
  if (A.some(v => v !== null && v >= 180)) return { error: '각은 0°와 180° 사이여야 합니다.' };
  const cnt = (arr: (number | null)[]) => arr.filter(v => v !== null).length;
  if (cnt(A) === 2) {
    const i = A.indexOf(null), sum = A.reduce((t: number, v) => t + (v || 0), 0);
    if (sum >= 180) return { error: '두 각의 합이 180° 이상입니다.' };
    A[i] = 180 - sum; steps.push(`${AN[i]} = 180° − (나머지 두 각) = ${Exact.deg(A[i])}`);
  }
  if (cnt(A) === 3 && Math.abs(A[0]! + A[1]! + A[2]! - 180) > 1e-7) return { error: '세 각의 합이 180°가 아닙니다.' };
  if (R) for (let i = 0; i < 3; i++) if (A[i] !== null && s[i] === null) {
    s[i] = 2 * R * Math.sin(A[i]! * D2R); steps.push(`${SN[i]} = 2R·sin ${AN[i]} = ${f(s[i]!)}`);
  }
  if (cnt(A) === 3) {
    let k: number; const i = s.findIndex(v => v !== null);
    if (i < 0) { R = R || 1; k = 2 * R; notes.push('세 각만으로는 크기가 정해지지 않아 R = 1 로 계산했습니다.'); }
    else { k = s[i]! / Math.sin(A[i]! * D2R); steps.push(`사인법칙: a/sin A = b/sin B = c/sin C = 2R = ${f(k)}`); }
    const sol = [0, 1, 2].map(j => k * Math.sin(A[j]! * D2R));
    for (let j = 0; j < 3; j++) if (s[j] !== null && Math.abs(s[j]! - sol[j]) > 1e-7 * sol[j]) return { error: '입력값이 서로 맞지 않습니다 (사인법칙 불일치).' };
    return finish([sol], steps, notes);
  }
  if (cnt(s) === 3) {
    const [a, b, c] = s as number[];
    if (a + b <= c || b + c <= a || c + a <= b) return { error: '삼각형이 만들어지지 않습니다 (삼각부등식).' };
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3, k = (i + 2) % 3, sv = s as number[];
      const cs = (sv[j] ** 2 + sv[k] ** 2 - sv[i] ** 2) / (2 * sv[j] * sv[k]);
      steps.push(`cos ${AN[i]} = (${SN[j]}² + ${SN[k]}² − ${SN[i]}²)/(2${SN[j]}${SN[k]}) = ${f(cs)}`);
      if (A[i] !== null && Math.abs(Math.acos(clamp(cs)) * R2D - A[i]!) > 1e-6) notes.push(`입력한 ${AN[i]} 값은 세 변과 맞지 않아 무시했습니다.`);
    }
    return finish([s as number[]], steps, notes);
  }
  if (cnt(s) === 2 && cnt(A) === 1) {
    const u = s.indexOf(null), k = A.findIndex(v => v !== null);
    if (k === u) {
      const [i, j] = [0, 1, 2].filter(t => t !== u);
      const si = s[i]!, sj = s[j]!, cs = Math.cos(A[k]! * D2R);
      const x2 = si ** 2 + sj ** 2 - 2 * si * sj * cs;
      steps.push(`코사인법칙: ${SN[u]}² = ${SN[i]}² + ${SN[j]}² − 2${SN[i]}${SN[j]}·cos ${AN[k]} = ${f(si ** 2)} + ${f(sj ** 2)} − 2·${f(si)}·${f(sj)}·(${f(cs)}) = ${f(x2)}`);
      const sol = s.slice() as number[]; sol[u] = Math.sqrt(x2);
      steps.push(`${SN[u]} = ${f(sol[u])}`);
      return finish([sol], steps, notes);
    }
    const j = [0, 1, 2].find(t => t !== u && t !== k)!;
    const sinJ = s[j]! * Math.sin(A[k]! * D2R) / s[k]!;
    steps.push(`사인법칙: ${SN[k]}/sin ${AN[k]} = ${SN[j]}/sin ${AN[j]} → sin ${AN[j]} = ${f(sinJ)}`);
    if (sinJ > 1 + 1e-12) return { error: '조건을 만족하는 삼각형이 없습니다 (sin 값이 1보다 큼).', steps };
    const J1 = Math.asin(Math.min(1, sinJ)) * R2D, cand = [J1];
    if (Math.abs(J1 - 90) > 1e-9) cand.push(180 - J1);
    const sols: number[][] = [];
    for (const J of cand) {
      const U = 180 - A[k]! - J; if (U <= 1e-9) continue;
      const sol = s.slice() as number[]; sol[u] = s[k]! * Math.sin(U * D2R) / Math.sin(A[k]! * D2R); sols.push(sol);
    }
    if (!sols.length) return { error: '조건을 만족하는 삼각형이 없습니다.', steps };
    steps.push(`코사인법칙으로 보면 ${SN[k]}² = ${SN[j]}² + ${SN[u]}² − 2${SN[j]}${SN[u]}·cos ${AN[k]} 의 양의 해: ${SN[u]} = ${sols.map(x => f(x[u])).join(' 또는 ')}`);
    if (sols.length === 2) notes.push('두 가지 삼각형이 가능합니다 (두 변과 끼인각이 아닌 각 → 애매한 경우).');
    return finish(sols, steps, notes);
  }
  return { error: '정보가 부족합니다. (세 변) / (두 변 + 한 각) / (한 변 + 두 각) / (각 + 외접원 R) 중 하나를 입력하세요.' };
}
function finish(sols: number[][], steps: string[], notes: string[]): SolveResult {
  const out = sols.map(derive).filter((x): x is Derived => !!x);
  if (!out.length) return { error: '삼각형이 만들어지지 않습니다.', steps };
  return { sols: out, steps, notes };
}

/* ---------- 탐색 ---------- */
export interface SideTypes { int?: boolean; r2?: boolean; r3?: boolean }
function cands(maxK: number, types: SideTypes) {
  const out: number[] = [];
  for (let k = 1; k <= maxK; k++) {
    if (types.int) out.push(k);
    if (types.r2) out.push(k * Math.SQRT2);
    if (types.r3) out.push(k * Math.sqrt(3));
  }
  return out.sort((a, b) => a - b);
}
const special = (d: number) => Math.abs(d / 15 - Math.round(d / 15)) < 1e-7;
function dedupe<T>(rows: T[], keyf: (r: T) => string) { const seen = new Set<string>(), out: T[] = []; for (const r of rows) { const k = keyf(r); if (seen.has(k)) continue; seen.add(k); out.push(r); } return out; }
const perim = (s: number[]) => s[0] + s[1] + s[2];

export interface ASRow { th: number; s: T3; ang: T3 }
export interface ASOpts { angles: number[]; types: SideTypes; maxK: number; level: number; primitive?: boolean; otherSpecial?: boolean; noIso?: boolean; noRight?: boolean }
/** 모드1: ∠C 특수각, a=BC, b=CA 후보 → c=AB 깔끔 */
export function searchAS(o: ASOpts): ASRow[] {
  const C = cands(o.maxK, o.types); let rows: ASRow[] = [];
  for (const th of o.angles) {
    const cs = Math.cos(th * D2R);
    for (let i = 0; i < C.length; i++) for (let j = i; j < C.length; j++) {
      const a = C[i], b = C[j], c2 = a * a + b * b - 2 * a * b * cs;
      if (c2 <= 1e-12) continue;
      const c = Math.sqrt(c2);
      if (a + b <= c * (1 + 1e-12) || Math.abs(a - b) >= c * (1 - 1e-12)) continue;
      if (Exact.rank(Exact.recognize(c, { fast: true })) > o.level) continue;
      const A = Math.acos(clamp((b * b + c * c - a * a) / (2 * b * c))) * R2D, B = 180 - th - A;
      if (o.otherSpecial && !(special(A) && special(B))) continue;
      if (o.noIso && (near(a, b) || near(b, c) || near(a, c))) continue;
      if (o.noRight && [A, B, th].some(x => Math.abs(x - 90) < 1e-7)) continue;
      rows.push({ th, s: [a, b, c], ang: [A, B, th] });
    }
  }
  rows.sort((p, q) => perim(p.s) - perim(q.s));
  if (o.primitive) rows = dedupe(rows, r => r.th + '|' + (r.s[0] / r.s[2]).toFixed(7) + '|' + (r.s[1] / r.s[2]).toFixed(7));
  return rows;
}

export interface IntRow { s: T3; cosF: [number, number][]; ang: T3; S: number; rel: string[] }
export interface IntOpts { maxN: number; cosScope: 'none' | 'all' | 'any'; D: number; special?: boolean; ratio?: boolean; heron?: boolean; Rrat?: boolean; rInt?: boolean; primitive?: boolean; noIso?: boolean; noRight?: boolean }
/** 모드2: 세 변 정수 a≤b≤c */
export function searchInt(o: IntOpts): IntRow[] {
  const rows: IntRow[] = [], N = o.maxN;
  for (let c = 1; c <= N; c++) for (let b = 1; b <= c; b++) for (let a = 1; a <= b; a++) {
    if (a + b <= c) continue;
    if (o.primitive && Exact.gcd(Exact.gcd(a, b), c) > 1) continue;
    if (o.noIso && (a === b || b === c)) continue;
    const cosF = ([[b * b + c * c - a * a, 2 * b * c], [c * c + a * a - b * b, 2 * c * a], [a * a + b * b - c * c, 2 * a * b]] as [number, number][])
      .map(([p, q]): [number, number] => { const g = Exact.gcd(p, q) || 1; return [p / g, q / g]; });
    if (o.noRight && cosF.some(([p]) => p === 0)) continue;
    if (o.cosScope !== 'none') {
      const ok = cosF.map(([, q]) => q <= o.D);
      if (o.cosScope === 'all' ? !ok.every(Boolean) : !ok.some(Boolean)) continue;
    }
    if (o.special && !cosF.some(([p, q]) => p === 0 || (Math.abs(p) === 1 && q === 2))) continue;
    const P16 = (a + b + c) * (-a + b + c) * (a - b + c) * (a + b - c);
    const [sq, d] = Exact.simplifySqrt(P16);
    if (o.heron && !(d === 1 && sq % 4 === 0)) continue;
    if (o.Rrat && d !== 1) continue;
    const S = Math.sqrt(P16) / 4, r = 2 * S / (a + b + c);
    if (o.rInt && !(d === 1 && Math.abs(r - Math.round(r)) < 1e-9)) continue;
    const ang = cosF.map(([p, q]) => Math.acos(p / q) * R2D) as T3;
    const rel: string[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) {
      if (Math.abs(ang[i] - 2 * ang[j]) < 1e-8) rel.push(`${AN[i]}=2${AN[j]}`);
      if (Math.abs(ang[i] - 3 * ang[j]) < 1e-8) rel.push(`${AN[i]}=3${AN[j]}`);
    }
    if (o.ratio && !rel.length) continue;
    rows.push({ s: [a, b, c], cosF, ang, S, rel });
    if (rows.length >= 5000) return rows;
  }
  return rows;
}

export interface AngRow { s: T3; ang: T3 }
/** 모드3: 세 각이 모두 unit 의 배수 */
export function searchAng(o: { unit: number; R: number; noRight?: boolean; noIso?: boolean }): AngRow[] {
  const u = o.unit, n = Math.round(180 / u), rows: AngRow[] = [];
  for (let i = 1; i <= n; i++) for (let j = i; j <= n; j++) {
    const k = n - i - j; if (k < j) continue;
    const ang: T3 = [i * u, j * u, k * u];
    if (o.noRight && ang.some(x => Math.abs(x - 90) < 1e-9)) continue;
    if (o.noIso && (i === j || j === k)) continue;
    rows.push({ s: ang.map(x => 2 * o.R * Math.sin(x * D2R)) as T3, ang });
  }
  return rows;
}

export interface CycRow { th: number; AB: number; BC: number; CD: number; DA: number; AC: number; BD: number; R: number; area: number }
export interface CycOpts { angles: number[]; types: SideTypes; maxK: number; level: number; primitive?: boolean; bdClean?: boolean }
/** 모드4: 원에 내접하는 사각형 ABCD (∠B = θ, ∠D = 180° − θ, 대각선 AC 공유) */
export function searchCyc(o: CycOpts): CycRow[] {
  const Cs = cands(o.maxK, o.types); let rows: CycRow[] = [];
  for (const th of o.angles) {
    const cs = Math.cos(th * D2R), sn = Math.sin(th * D2R);
    const mapB = new Map<number, [number, number, number][]>();
    for (let i = 0; i < Cs.length; i++) for (let j = i; j < Cs.length; j++) {
      const x = Cs[i], y = Cs[j], d2 = x * x + y * y - 2 * x * y * cs, key = Math.round(d2 * 1e6);
      if (!mapB.has(key)) mapB.set(key, []);
      mapB.get(key)!.push([x, y, d2]);
    }
    for (let i = 0; i < Cs.length; i++) for (let j = 0; j < Cs.length; j++) {
      const u = Cs[i], v = Cs[j], d2 = u * u + v * v + 2 * u * v * cs;
      const list = mapB.get(Math.round(d2 * 1e6)); if (!list) continue;
      for (const [x, y, e2] of list) {
        if (Math.abs(e2 - d2) > 1e-7 * Math.max(1, d2)) continue;
        const AC = Math.sqrt(d2);
        if (Exact.rank(Exact.recognize(AC, { fast: true })) > o.level) continue;
        const BD = (x * v + u * y) / AC;
        if (o.bdClean && Exact.rank(Exact.recognize(BD, { fast: true })) > 3) continue;
        rows.push({ th, AB: x, BC: y, CD: v, DA: u, AC, BD, R: AC / (2 * sn), area: 0.5 * sn * (x * y + u * v) });
        if (rows.length > 20000) break;
      }
    }
  }
  rows.sort((p, q) => (p.AB + p.BC + p.CD + p.DA) - (q.AB + q.BC + q.CD + q.DA));
  if (o.primitive) rows = dedupe(rows, r => r.th + '|' + [r.BC, r.CD, r.DA].map(x => (x / r.AB).toFixed(7)).join('|'));
  return rows;
}
