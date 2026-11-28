/* 기하 기본 연산 */
import type { Geo, LineKind, Pt } from './types';

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
export const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
export const len = (a: Pt) => Math.hypot(a.x, a.y);
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const unit = (a: Pt): Pt | null => { const l = len(a); return l < 1e-14 ? null : { x: a.x / l, y: a.y / l }; };
export const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x });
export const rot = (a: Pt, t: number): Pt => { const c = Math.cos(t), s = Math.sin(t); return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }; };
export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const xy = (p: Pt): Pt => ({ x: p.x, y: p.y });

export function lineLine(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r = sub(b, a), s = sub(d, c), den = cross(r, s);
  if (Math.abs(den) < 1e-12 * len(r) * len(s)) return null;
  return add(a, mul(r, cross(sub(c, a), s) / den));
}
/** 직선 a→b 와 원의 교점: 매개변수 t 가 작은 순서 */
export function lineCircle(a: Pt, b: Pt, c: Pt, R: number): Pt[] {
  const d = sub(b, a), f = sub(a, c);
  const A = dot(d, d); if (A < 1e-24) return [];
  const B = 2 * dot(f, d), C = dot(f, f) - R * R;
  let disc = B * B - 4 * A * C;
  if (disc < 0) { if (disc > -1e-9 * (B * B + Math.abs(4 * A * C))) disc = 0; else return []; }
  const sq = Math.sqrt(disc);
  return [add(a, mul(d, (-B - sq) / (2 * A))), add(a, mul(d, (-B + sq) / (2 * A)))];
}
/** 두 원의 교점: 첫 번째 점은 c1→c2 의 왼쪽 */
export function circleCircle(c1: Pt, r1: number, c2: Pt, r2: number): Pt[] {
  const d = dist(c1, c2); if (d < 1e-12) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  let h2 = r1 * r1 - a * a;
  if (h2 < 0) { if (h2 > -1e-9 * r1 * r1) h2 = 0; else return []; }
  const h = Math.sqrt(h2), u = mul(sub(c2, c1), 1 / d), base = add(c1, mul(u, a)), n = perp(u);
  return [add(base, mul(n, h)), sub(base, mul(n, h))];
}
export function circumcircle(a: Pt, b: Pt, c: Pt): { c: Pt; r: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = dot(a, a), b2 = dot(b, b), c2 = dot(c, c);
  const o = { x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d, y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d };
  return { c: o, r: dist(o, a) };
}
export function incircle(a: Pt, b: Pt, c: Pt): { c: Pt; r: number } | null {
  const la = dist(b, c), lb = dist(c, a), lc = dist(a, b), p = la + lb + lc;
  const ar = Math.abs(cross(sub(b, a), sub(c, a))) / 2;
  if (p < 1e-12 || ar < 1e-14) return null;
  return { c: { x: (la * a.x + lb * b.x + lc * c.x) / p, y: (la * a.y + lb * b.y + lc * c.y) / p }, r: 2 * ar / p };
}
export function foot(p: Pt, a: Pt, b: Pt): Pt { const d = sub(b, a), L = dot(d, d); if (L < 1e-24) return xy(a); return add(a, mul(d, dot(sub(p, a), d) / L)); }
export function param(p: Pt, a: Pt, b: Pt) { const d = sub(b, a), L = dot(d, d); return L < 1e-24 ? 0 : dot(sub(p, a), d) / L; }
export function angleDeg(p: Pt, v: Pt, q: Pt) {
  const u = sub(p, v), w = sub(q, v), l = len(u) * len(w);
  if (l < 1e-24) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, w) / l))) * 180 / Math.PI;
}
export function distToKind(m: Pt, a: Pt, b: Pt, kind: LineKind) {
  const d = sub(b, a), L = dot(d, d); if (L < 1e-24) return dist(m, a);
  let t = dot(sub(m, a), d) / L;
  if (kind !== 'line') { if (t < 0) t = 0; if (kind === 'seg' && t > 1) t = 1; }
  return dist(m, add(a, mul(d, t)));
}
export function intersect(g1?: Geo | null, g2?: Geo | null): Pt[] {
  if (!g1 || !g2) return [];
  if (g1.k === 'L' && g2.k === 'L') { const p = lineLine(g1.a, g1.b, g2.a, g2.b); return p ? [p] : []; }
  if (g1.k === 'L' && g2.k === 'C') return lineCircle(g1.a, g1.b, g2.c, g2.r);
  if (g1.k === 'C' && g2.k === 'L') return lineCircle(g2.a, g2.b, g1.c, g1.r);
  if (g1.k === 'C' && g2.k === 'C') return circleCircle(g1.c, g1.r, g2.c, g2.r);
  return [];
}
export function polyArea(pts: Pt[]) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
export function inPoly(p: Pt, pts: Pt[]) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
/** 두 원의 교점 중 ref 와 반대쪽 (직선 c1c2 기준) */
export function ccOpp(c1: Pt, r1: number, c2: Pt, r2: number, ref: Pt): Pt | null {
  const pts = circleCircle(c1, r1, c2, r2); if (!pts.length) return null;
  const sRef = cross(sub(c2, c1), sub(ref, c1));
  return pts.find(p => cross(sub(c2, c1), sub(p, c1)) * sRef < 0) || pts[0];
}
/** 세 변 a=BC, b=CA, c=AB 로 삼각형 좌표: B(0,0), C(a,0), A 위쪽 */
export function tri(a: number, b: number, c: number) {
  const x = (a * a + c * c - b * b) / (2 * a), y = Math.sqrt(Math.max(0, c * c - x * x));
  return { A: { x, y }, B: { x: 0, y: 0 }, C: { x: a, y: 0 } };
}
