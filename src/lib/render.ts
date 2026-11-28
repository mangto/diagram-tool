/* SVG 그리기 (화면/내보내기 공용) — 문자열로 만들어 성능과 내보내기를 함께 해결 */
import * as G from './geom';
import * as Exact from './exact';
import * as Tex from './tex';
import type { Geo, LineKind, Pt } from './types';
import type { Scene } from './scene';

export interface View { s: number; ox: number; oy: number; w: number; h: number }
export interface LabelBox { id: string; kind: 'seg' | 'ang' | 'pt' | 'text'; x: number; y: number; w: number; h: number; frame?: { o: Pt; e: Pt; n: Pt } }
export type PreviewItem = { k: 'seg' | 'line' | 'ray'; a: Pt; b: Pt } | { k: 'circle'; c: Pt; r: number } | { k: 'poly'; pts: Pt[] };
export interface BuildOpts {
  view: View; grid?: boolean; exportMode?: boolean;
  /** 모든 라벨을 LaTeX 글꼴로 */
  texAll?: boolean;
  sel?: string[]; hover?: string | null; pending?: string[];
  preview?: PreviewItem[] | null; ghost?: Pt | null;
  /** 끌어서 선택하는 사각형 (화면 좌표) */
  marquee?: { x0: number; y0: number; x1: number; y1: number } | null;
  /** 회전 중심 (세계 좌표) */
  pivot?: Pt | null;
}

const ACC = '#2f6bff', HOV = '#7c9cff';
const FONT = "'Times New Roman',Times,'Noto Serif KR','Batang',serif";
const f = (n: number) => (Math.round(n * 100) / 100).toString();
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let lastLabels: LabelBox[] = [];
export const getLabels = () => lastLabels;

/* 라벨 배치: 글자 조각마다 x 위치를 직접 지정하고, 근호 윗줄은 선으로 그림
   (SVG text-decoration 은 브라우저마다 위치가 달라 쓰지 않음) */
type Item = { t: string; it: boolean } | { sq: Item[] };
function parseLabel(str: string): Item[] {
  const out: Item[] = []; let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === '√') {
      const j = i + 1; let inner = '';
      if (str[j] === '(') {
        let depth = 0, k = j;
        for (; k < str.length; k++) { if (str[k] === '(') depth++; else if (str[k] === ')') { depth--; if (depth === 0) break; } }
        inner = str.slice(j + 1, k); i = k + 1;
      } else { let k = j; while (k < str.length && /[0-9a-zA-Z.]/.test(str[k])) k++; inner = str.slice(j, k); i = k; }
      out.push({ sq: parseLabel(inner) });
      continue;
    }
    if (/[A-Za-zα-ω]/.test(ch)) {
      let k = i; while (k < str.length && /[A-Za-zα-ω]/.test(str[k])) k++;
      const w = str.slice(i, k);
      out.push({ t: w, it: !/^(sin|cos|tan)$/.test(w) }); i = k; continue;
    }
    let k = i; while (k < str.length && str[k] !== '√' && !/[A-Za-zα-ω]/.test(str[k])) k++;
    out.push({ t: str.slice(i, k), it: false }); i = k;
  }
  return out;
}
const CW: Record<string, number> = { '+': 0.564, '−': 0.564, '-': 0.333, '=': 0.564, '/': 0.278, '(': 0.333, ')': 0.333, '.': 0.25, ',': 0.25, ' ': 0.25, '°': 0.4, '·': 0.25, 'θ': 0.5, 'α': 0.53, 'β': 0.5, 'π': 0.5, 'ℓ': 0.42 };
function charW(ch: string, it: boolean) {
  if (/[0-9]/.test(ch)) return 0.5;
  if (CW[ch] !== undefined) return CW[ch];
  if (/[A-Z]/.test(ch)) return it ? 0.62 : 0.68;
  if (/[a-z]/.test(ch)) return /[mw]/.test(ch) ? 0.68 : /[ijlft]/.test(ch) ? 0.3 : 0.47;
  if (/[가-힣]/.test(ch)) return 0.95;
  if (/[₀-₉]/.test(ch)) return 0.36;
  return 0.5;
}
const SQRT_W = 0.55;
interface Layout { runs: { t: string; it: boolean; x: number }[]; bars: { x1: number; x2: number }[]; width: number }
function layoutLabel(str: string, size: number): Layout {
  const L: Layout = { runs: [], bars: [], width: 0 };
  const walk = (items: Item[], x: number): number => {
    for (const it of items) {
      if ('sq' in it) {
        L.runs.push({ t: '√', it: false, x });
        const x1 = x + SQRT_W * size * 0.92;
        x = walk(it.sq, x + SQRT_W * size);
        L.bars.push({ x1, x2: x + size * 0.04 });
        x += size * 0.04;
      } else {
        L.runs.push({ t: it.t, it: it.it, x });
        for (const ch of it.t) x += charW(ch, it.it) * size;
        if (it.it) x += size * 0.03;
      }
    }
    return x;
  };
  L.width = walk(parseLabel(String(str)), 0);
  return L;
}
function textW(str: string, size: number) { return layoutLabel(str, size).width; }
/** 일반 글자: x0 = 왼쪽 끝, base = 기준선 */
function plainEl(txt: string, x0: number, base: number, size: number, col: string) {
  const L = layoutLabel(txt, size);
  const barY = base - size * 0.74;                // 근호 윗줄 높이
  const spans = L.runs.map(r => `<tspan x="${f(x0 + r.x)}"${r.it ? ' font-style="italic"' : ''}>${esc(r.t)}</tspan>`).join('');
  const bars = L.bars.map(b => `<line x1="${f(x0 + b.x1)}" y1="${f(barY)}" x2="${f(x0 + b.x2)}" y2="${f(barY)}" stroke="${col}" stroke-width="${f(Math.max(0.8, size * 0.055))}"/>`).join('');
  return `<text y="${f(base)}" font-size="${size}" font-family="${FONT}" fill="${col}">${spans}</text>${bars}`;
}

/* ---------- 라벨 (일반 글자 + LaTeX 섞어 쓰기) ---------- */
const TEXK = 1.0;          // MathJax 글자 크기 보정
const P_ASC = 0.8, P_DESC = 0.15;
interface Measured { w: number; h: number; draw: (c: Pt) => string }
type MPiece = { tex: false; s: string; w: number } | { tex: true; b: Tex.TexBox; w: number; asc: number; desc: number };
function measure(txt: string, size: number, col: string, texAll = false): Measured {
  let pieces = Tex.splitLabel(txt);
  if (!pieces && texAll && txt) pieces = [{ tex: true, s: Tex.plainToTeX(txt) }];
  if (!pieces) {
    const w = textW(txt, size), h = size * 0.95;
    return { w, h, draw: c => plainEl(txt, c.x - w / 2, c.y + size * 0.33, size, col) };
  }
  const ms: MPiece[] = pieces.map(p => {
    if (p.tex) {
      const b = Tex.texBox(p.s);
      if (b && !b.error && b.vb[2] > 0) {
        const k = size / 1000 * TEXK;
        return { tex: true, b, w: b.vb[2] * k, asc: -b.vb[1] * k, desc: (b.vb[3] + b.vb[1]) * k };
      }
      return { tex: false, s: p.s, w: textW(p.s, size) };
    }
    return { tex: false, s: p.s, w: textW(p.s, size) };
  });
  // 수식과 일반 글자 사이 약간 띄움
  const GAP = size * 0.12;
  const gaps = ms.map((m, i) => (i > 0 && m.tex !== ms[i - 1].tex ? GAP : 0));
  let w = gaps.reduce((a, b) => a + b, 0), asc = 0, desc = 0;
  for (const m of ms) {
    w += m.w;
    asc = Math.max(asc, m.tex ? m.asc : size * P_ASC);
    desc = Math.max(desc, m.tex ? m.desc : size * P_DESC);
  }
  const h = asc + desc;
  return {
    w, h,
    draw: c => {
      const base = c.y - h / 2 + asc;
      let x = c.x - w / 2, out = '';
      ms.forEach((m, i) => {
        x += gaps[i];
        if (m.tex) {
          const [vx, vy, vw, vh] = m.b.vb, k = size / 1000 * TEXK;
          out += `<svg x="${f(x)}" y="${f(base - m.asc)}" width="${f(vw * k)}" height="${f(vh * k)}" viewBox="${vx} ${vy} ${vw} ${vh}" overflow="visible" color="${col}" fill="${col}">${m.b.inner}</svg>`;
        } else out += plainEl(m.s, x, base, size, col);
        x += m.w;
      });
      return out;
    },
  };
}
/** 라벨 하나를 그림 (다른 모듈에서 쓰는 용도) */
export function labelSVG(txt: string, c: Pt, size: number, col: string, texAll = false) { return measure(txt, size, col, texAll).draw(c); }

export function gridStep(s: number) { const steps = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]; return steps.find(t => t * s >= 24) || 1000; }

type Rect = { x0: number; x1: number; y0: number; y1: number };
function clip(a: Pt, b: Pt, kind: LineKind, R: Rect): [Pt, Pt] | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = kind === 'line' ? -Infinity : 0, t1 = kind === 'seg' ? 1 : Infinity;
  const p = [-dx, dx, -dy, dy], q = [a.x - R.x0, R.x1 - a.x, a.y - R.y0, R.y1 - a.y];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-15) { if (q[i] < 0) return null; }
    else { const r = q[i] / p[i]; if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } }
  }
  if (!isFinite(t0) || !isFinite(t1)) return null;
  return [{ x: a.x + dx * t0, y: a.y + dy * t0 }, { x: a.x + dx * t1, y: a.y + dy * t1 }];
}

function grid(V: View) {
  const s = V.s, step = gridStep(s);
  const X = (x: number) => V.ox + x * s, Y = (y: number) => V.oy - y * s;
  const x0 = -V.ox / s, x1 = (V.w - V.ox) / s, y0 = (V.oy - V.h) / s, y1 = V.oy / s;
  let out = '';
  for (let i = Math.ceil(x0 / step); i <= Math.floor(x1 / step); i++) { const sx = f(X(i * step)); out += `<line x1="${sx}" y1="0" x2="${sx}" y2="${f(V.h)}" stroke="${i % 5 === 0 ? '#cfd7e6' : '#e9edf4'}" stroke-width="1"/>`; }
  for (let i = Math.ceil(y0 / step); i <= Math.floor(y1 / step); i++) { const sy = f(Y(i * step)); out += `<line x1="0" y1="${sy}" x2="${f(V.w)}" y2="${sy}" stroke="${i % 5 === 0 ? '#cfd7e6' : '#e9edf4'}" stroke-width="1"/>`; }
  const ax = '#4a5568', oy = Y(0), ox = X(0);
  const every = step * s >= 40 ? 1 : step * s >= 20 ? 2 : 5;
  const num = (v: number) => String(+v.toFixed(3)).replace('-', '−');
  if (oy >= 0 && oy <= V.h) {
    out += `<line x1="0" y1="${f(oy)}" x2="${f(V.w)}" y2="${f(oy)}" stroke="${ax}" stroke-width="1.2"/><path d="M${f(V.w - 1)} ${f(oy)} l-9 -4 v8 z" fill="${ax}"/>`;
    out += `<text x="${f(V.w - 8)}" y="${f(oy - 12)}" font-size="15" font-family="${FONT}" font-style="italic" fill="${ax}" text-anchor="end">x</text>`;
    for (let i = Math.ceil(x0 / step); i <= Math.floor(x1 / step); i++) if (i !== 0 && i % every === 0) {
      const sx = X(i * step);
      out += `<line x1="${f(sx)}" y1="${f(oy - 3)}" x2="${f(sx)}" y2="${f(oy + 3)}" stroke="${ax}"/><text x="${f(sx)}" y="${f(oy + 15)}" font-size="11" font-family="${FONT}" fill="#6b7280" text-anchor="middle">${num(i * step)}</text>`;
    }
  }
  if (ox >= 0 && ox <= V.w) {
    out += `<line x1="${f(ox)}" y1="${f(V.h)}" x2="${f(ox)}" y2="0" stroke="${ax}" stroke-width="1.2"/><path d="M${f(ox)} 1 l-4 9 h8 z" fill="${ax}"/>`;
    out += `<text x="${f(ox + 10)}" y="16" font-size="15" font-family="${FONT}" font-style="italic" fill="${ax}">y</text>`;
    for (let i = Math.ceil(y0 / step); i <= Math.floor(y1 / step); i++) if (i !== 0 && i % every === 0) {
      const sy = Y(i * step);
      out += `<line x1="${f(ox - 3)}" y1="${f(sy)}" x2="${f(ox + 3)}" y2="${f(sy)}" stroke="${ax}"/><text x="${f(ox - 6)}" y="${f(sy + 4)}" font-size="11" font-family="${FONT}" fill="#6b7280" text-anchor="end">${num(i * step)}</text>`;
    }
  }
  if (oy >= 0 && oy <= V.h && ox >= 0 && ox <= V.w) out += `<text x="${f(ox - 6)}" y="${f(oy + 15)}" font-size="13" font-family="${FONT}" font-style="italic" fill="${ax}" text-anchor="end">O</text>`;
  return out;
}

/* ---------- 라벨 자동 배치 (겹침 피하기) ----------
   라벨마다 후보 위치를 여러 개 만들고, 다른 라벨·선·원·점과 겹치는 정도 + 원래 자리에서 벗어난 정도를
   점수로 매겨 가장 좋은 자리를 고름. 사용자가 직접 옮긴 라벨은 고정 */
type Cand = { p: Pt; c: number };
interface LabReq { id: string; kind: LabelBox['kind']; m: Measured; cands: Cand[]; frame?: LabelBox['frame']; fixed: boolean; order: number; pos?: Pt }
type Box = { x0: number; y0: number; x1: number; y1: number };
const boxAt = (p: Pt, w: number, h: number, pad = 1.5): Box => ({ x0: p.x - w / 2 - pad, y0: p.y - h / 2 - pad, x1: p.x + w / 2 + pad, y1: p.y + h / 2 + pad });

interface Obstacles { segs: [Pt, Pt][]; circs: { c: Pt; r: number }[]; dots: Pt[] }
/** 원둘레가 사각형을 지나가는지 (제곱 거리로 비교) */
function ringHitsBox(ci: { c: Pt; r: number }, b: Box) {
  const cx = ci.c.x, cy = ci.c.y, r2 = ci.r * ci.r;
  const nx = Math.max(b.x0, Math.min(cx, b.x1)) - cx, ny = Math.max(b.y0, Math.min(cy, b.y1)) - cy;
  if (nx * nx + ny * ny > r2) return false;                       // 원 밖
  const fx = Math.max(Math.abs(b.x0 - cx), Math.abs(b.x1 - cx)), fy = Math.max(Math.abs(b.y0 - cy), Math.abs(b.y1 - cy));
  return fx * fx + fy * fy >= r2;                                  // 완전히 원 안이면 아님
}
function boxCost(b: Box, ob: Obstacles, others: Box[], V: View): number {
  let c = 0;
  const area = (q: Box) => (q.x1 - q.x0) * (q.y1 - q.y0);
  for (const q of others) {
    const ox = Math.min(b.x1, q.x1) - Math.max(b.x0, q.x0), oy = Math.min(b.y1, q.y1) - Math.max(b.y0, q.y0);
    if (ox > 0 && oy > 0) c += 40 + 80 * (ox * oy) / Math.max(1, Math.min(area(b), area(q)));
  }
  const R: Rect = { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 };
  for (const [a, e] of ob.segs) {
    // 먼저 사각형끼리 안 겹치면 바로 넘김 (대부분 여기서 끝남)
    if ((a.x < b.x0 && e.x < b.x0) || (a.x > b.x1 && e.x > b.x1) || (a.y < b.y0 && e.y < b.y0) || (a.y > b.y1 && e.y > b.y1)) continue;
    if (clip(a, e, 'seg', R)) c += 12;
  }
  for (const ci of ob.circs) if (ringHitsBox(ci, b)) c += 9;
  for (const d of ob.dots) if (d.x > b.x0 - 3 && d.x < b.x1 + 3 && d.y > b.y0 - 3 && d.y < b.y1 + 3) c += 30;
  if (b.x0 < 2 || b.y0 < 2 || b.x1 > V.w - 2 || b.y1 > V.h - 2) c += 15;
  return c;
}
function place(reqs: LabReq[], ob: Obstacles, V: View) {
  const boxes = new Map<LabReq, Box>();
  const fixed = reqs.filter(r => r.fixed || r.cands.length === 1);
  for (const r of fixed) { r.pos = r.cands[0].p; boxes.set(r, boxAt(r.pos, r.m.w, r.m.h)); }
  const free = reqs.filter(r => !fixed.includes(r)).sort((a, b) => a.order - b.order);
  // 처음엔 하나씩 차례로, 그 다음엔 나머지가 다 놓인 상태에서 한 번 더 다듬음
  // 라벨마다 후보 전체를 감싸는 영역 근처의 장애물만 미리 골라 둠 (큰 그림에서도 빠르게)
  const hit = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
  const local = new Map<LabReq, { reg: Box; ob: Obstacles }>();
  const getLocal = (r: LabReq) => {
    let L = local.get(r);
    if (L) return L;
    const reg = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const cd of r.cands) { const b = boxAt(cd.p, r.m.w, r.m.h, 5); reg.x0 = Math.min(reg.x0, b.x0); reg.y0 = Math.min(reg.y0, b.y0); reg.x1 = Math.max(reg.x1, b.x1); reg.y1 = Math.max(reg.y1, b.y1); }
    L = {
      reg,
      ob: {
        segs: ob.segs.filter(([a, e]) => !((a.x < reg.x0 && e.x < reg.x0) || (a.x > reg.x1 && e.x > reg.x1) || (a.y < reg.y0 && e.y < reg.y0) || (a.y > reg.y1 && e.y > reg.y1))),
        circs: ob.circs.filter(c => ringHitsBox(c, reg)),
        dots: ob.dots.filter(d => d.x >= reg.x0 && d.x <= reg.x1 && d.y >= reg.y0 && d.y <= reg.y1),
      },
    };
    local.set(r, L);
    return L;
  };
  // 원래 자리에 가까운 후보부터 보고, 남은 후보의 기본 점수가 지금 최선보다 크면 멈춤
  for (const r of free) r.cands.sort((a, b) => a.c - b.c);
  const rounds = free.length > 120 ? 1 : 3;
  // 라벨이 수백 개 몰린 경우에도 화면이 버벅이지 않게 계산량 상한 (넘으면 원래 자리)
  let budget = 20000;
  for (let round = 0; round < rounds; round++) {
    let changed = false;
    for (const r of free) {
      if (budget <= 0) { if (!r.pos) { r.pos = r.cands[0].p; boxes.set(r, boxAt(r.pos, r.m.w, r.m.h)); } continue; }
      if (!local.has(r)) budget -= (ob.segs.length + ob.dots.length) / 20;
      const L = getLocal(r);
      budget -= r.cands.length * (1 + (L.ob.segs.length + L.ob.dots.length + L.ob.circs.length * 2 + boxes.size / 4) / 40);
      const others: Box[] = [];
      for (const [q, b] of boxes) if (q !== r && hit(L.reg, b)) others.push(b);
      let best = r.cands[0], bc = Infinity;
      for (const cd of r.cands) {
        if (cd.c >= bc) break;
        const v = cd.c + boxCost(boxAt(cd.p, r.m.w, r.m.h), L.ob, others, V);
        if (v < bc - 1e-9) { bc = v; best = cd; }
      }
      if (r.pos !== best.p) changed = true;
      r.pos = best.p; boxes.set(r, boxAt(r.pos, r.m.w, r.m.h));
    }
    if (!changed) break;
  }
}

export function build(scene: Scene, o: BuildOpts): string {
  const labels: LabelBox[] = [];
  const V = o.view, s = V.s;
  const S = (p: Pt): Pt => ({ x: V.ox + p.x * s, y: V.oy - p.y * s });
  const R: Rect = { x0: -V.ox / s - 2, x1: (V.w - V.ox) / s + 2, y0: (V.oy - V.h) / s - 2, y1: V.oy / s + 2 };
  const ex = !!o.exportMode, texAll = !!o.texAll;
  // 화면 밖 라벨은 계산하지 않음 (보이지도 않음)
  const inView = (p: Pt) => p.x > -60 && p.y > -60 && p.x < V.w + 60 && p.y < V.h + 60;
  const sel = new Set(o.sel || []);
  let gGrid = '', gFill = '', gHalo = '', gLine = '', gMark = '', gPt = '', gLab = '', gTop = '';
  if (o.grid) gGrid = grid(V);
  const ob: Obstacles = { segs: [], circs: [], dots: [] };
  const reqs: LabReq[] = [];

  // 연결 관계 (라벨 자동 배치용)
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b); adj.get(b)!.add(a);
  };
  const circles: Extract<Geo, { k: 'C' }>[] = [];
  for (const x of scene.objs) {
    if (!x.g || x.style.hidden) continue;
    if (x.type === 'segment' || x.type === 'line' || x.type === 'ray') link(x.parents[0], x.parents[1]);
    else if (x.type === 'polygon') x.parents.forEach((p, i) => link(p, x.parents[(i + 1) % x.parents.length]));
    if (x.g.k === 'C') circles.push(x.g);
  }
  const ptS = (id: string) => { const x = scene.get(id); return x && x.g && x.g.k === 'P' && !x.style.hidden ? S(x.g) : null; };
  let order = 0;

  for (const obj of scene.objs) {
    const g = obj.g; if (!g || obj.style.hidden) continue;
    const sty = obj.style, col = sty.color || '#111', w = sty.w || 1.5;
    const dash = sty.dash ? ' stroke-dasharray="6 4"' : '';
    const hl = ex ? null : (sel.has(obj.id) || (o.pending || []).includes(obj.id)) ? ACC : (o.hover === obj.id ? HOV : null);

    if (g.k === 'L') {
      let a = S(g.a), b = S(g.b);
      if (g.sub !== 'seg') { const c = clip(g.a, g.b, g.sub, R); if (!c) continue; a = S(c[0]); b = S(c[1]); }
      ob.segs.push([a, b]);
      const ln = `x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}"`;
      if (hl) gHalo += `<line ${ln} stroke="${hl}" stroke-width="${w + 7}" stroke-opacity=".3" stroke-linecap="round"/>`;
      gLine += `<line ${ln} stroke="${col}" stroke-width="${w}"${dash} stroke-linecap="round"/>`;
      if (obj.type === 'segment') {
        const A = S(g.a), B = S(g.b), m = G.mid(A, B), e = G.unit(G.sub(B, A)) || { x: 1, y: 0 }, n = { x: -e.y, y: e.x };
        if (sty.ticks) for (let i = 0; i < sty.ticks; i++) {
          const off = (i - (sty.ticks - 1) / 2) * 4.5, c = G.add(m, G.mul(e, off));
          gMark += `<line x1="${f(c.x + n.x * 5.5)}" y1="${f(c.y + n.y * 5.5)}" x2="${f(c.x - n.x * 5.5)}" y2="${f(c.y - n.y * 5.5)}" stroke="${col}" stroke-width="1.3"/>`;
        }
        const mode = sty.labelMode || 'none';
        const txt = mode === 'auto' ? Exact.fmt(G.dist(g.a, g.b)) : mode === 'text' ? (sty.text || '') : '';
        if (txt && inView(m)) {
          const M = measure(txt, sty.fs || 16, col, texAll), tw = M.w, th = M.h;
          const frame = { o: m, e, n };
          if (sty.lo && sty.lo.u !== undefined) {
            reqs.push({ id: obj.id, kind: 'seg', m: M, frame, fixed: true, order: 0, cands: [{ p: { x: m.x + e.x * sty.lo.u + n.x * sty.lo.v!, y: m.y + e.y * sty.lo.u + n.y * sty.lo.v! }, c: 0 }] });
          } else {
            const nb = new Set([...(adj.get(obj.parents[0]) || []), ...(adj.get(obj.parents[1]) || [])]);
            nb.delete(obj.parents[0]); nb.delete(obj.parents[1]);
            let cx = 0, cy = 0, cnt = 0;
            for (const id of nb) { const p = ptS(id); if (p) { cx += p.x; cy += p.y; cnt++; } }
            let side = n.y < 0 ? 1 : -1;
            if (cnt) { const dd = n.x * (cx / cnt - m.x) + n.y * (cy / cnt - m.y); if (Math.abs(dd) > 1) side = dd > 0 ? -1 : 1; }
            const len = G.dist(A, B), base = 6 + Math.abs(n.x) * tw / 2 + Math.abs(n.y) * th / 2;
            const along = Math.max(0, len / 2 - Math.abs(e.x) * tw / 2 - Math.abs(e.y) * th / 2 - 4);
            const cands: Cand[] = [];
            for (const sd of [side, -side]) for (const t of [0, 0.22, -0.22, 0.42, -0.42]) for (const extra of [0, 8]) {
              const u = Math.max(-along, Math.min(along, t * len)), off = base + extra;
              cands.push({ p: { x: m.x + e.x * u + n.x * sd * off, y: m.y + e.y * u + n.y * sd * off }, c: (sd === side ? 0 : 4) + Math.abs(t) * 9 + (extra ? 3 : 0) });
            }
            reqs.push({ id: obj.id, kind: 'seg', m: M, frame, fixed: false, order: 2000 + order++, cands });
          }
        }
      }
    } else if (g.k === 'C') {
      const c = S(g.c), r = g.r * s, cc = `cx="${f(c.x)}" cy="${f(c.y)}" r="${f(r)}"`;
      ob.circs.push({ c, r });
      if (hl) gHalo += `<circle ${cc} fill="none" stroke="${hl}" stroke-width="${w + 7}" stroke-opacity=".3"/>`;
      gLine += `<circle ${cc} fill="none" stroke="${col}" stroke-width="${w}"${dash}/>`;
    } else if (g.k === 'A') {
      const v = S(g.v), p = S(g.p), q = S(g.q);
      const u = G.unit(G.sub(p, v)), wv = G.unit(G.sub(q, v)); if (!u || !wv) continue;
      let r = sty.r || 20; r = Math.max(7, Math.min(r, 0.42 * Math.min(G.dist(p, v), G.dist(q, v))));
      const right = Math.abs(g.deg - 90) < 1e-6 && sty.right !== false;
      const sweep = G.cross(u, wv) > 0 ? 1 : 0;
      let path = '';
      if (right) {
        const k = Math.min(r * 0.62, 11), a1 = G.add(v, G.mul(u, k)), a3 = G.add(v, G.mul(wv, k)), a2 = G.add(a1, G.mul(wv, k));
        path = `M${f(a1.x)} ${f(a1.y)}L${f(a2.x)} ${f(a2.y)}L${f(a3.x)} ${f(a3.y)}`;
        ob.segs.push([a1, a2], [a2, a3]);
      } else {
        const nArc = sty.arcs || 1;
        for (let i = 0; i < nArc; i++) {
          const rr = r + i * 3.5, s1 = G.add(v, G.mul(u, rr)), s2 = G.add(v, G.mul(wv, rr));
          path += `M${f(s1.x)} ${f(s1.y)}A${f(rr)} ${f(rr)} 0 0 ${sweep} ${f(s2.x)} ${f(s2.y)}`;
        }
        // 호를 짧은 선분 몇 개로 근사해서 장애물로
        const a0 = Math.atan2(u.y, u.x), da = Math.atan2(G.cross(u, wv), G.dot(u, wv));
        const rr = r + (nArc - 1) * 3.5;
        let prev = G.add(v, G.mul(u, rr));
        for (let i = 1; i <= 6; i++) { const t = a0 + da * i / 6, cur = { x: v.x + rr * Math.cos(t), y: v.y + rr * Math.sin(t) }; ob.segs.push([prev, cur]); prev = cur; }
      }
      if (sty.fill) {
        const s1 = G.add(v, G.mul(u, r)), s2 = G.add(v, G.mul(wv, r));
        gFill += `<path d="M${f(v.x)} ${f(v.y)}L${f(s1.x)} ${f(s1.y)}A${f(r)} ${f(r)} 0 0 ${sweep} ${f(s2.x)} ${f(s2.y)}Z" fill="${col}" fill-opacity=".15"/>`;
      }
      if (hl) gHalo += `<path d="${path}" fill="none" stroke="${hl}" stroke-width="6" stroke-opacity=".35"/>`;
      gMark += `<path d="${path}" fill="none" stroke="${col}" stroke-width="${Math.min(w, 1.3)}"/>`;
      const mode = sty.labelMode || 'auto';
      const txt = mode === 'auto' ? (right ? '' : Exact.degLabel(g.deg)) : mode === 'text' ? (sty.text || '') : '';
      if (txt && inView(v)) {
        const bis = G.unit(G.add(u, wv)) || G.perp(u), nb = G.perp(bis);
        const M = measure(txt, sty.fs || 15, col, texAll), tw = M.w, th = M.h;
        const frame = { o: v, e: bis, n: nb };
        if (sty.lo && sty.lo.u !== undefined) {
          reqs.push({ id: obj.id, kind: 'ang', m: M, frame, fixed: true, order: 0, cands: [{ p: { x: v.x + bis.x * sty.lo.u + nb.x * sty.lo.v!, y: v.y + bis.y * sty.lo.u + nb.y * sty.lo.v! }, c: 0 }] });
        } else {
          const half = Math.acos(Math.max(-1, Math.min(1, G.dot(u, wv)))) / 2;
          const cands: Cand[] = [];
          for (const k of [0, 0.35, -0.35, 0.65, -0.65]) for (const extra of [0, 9, 18]) {
            const d = G.rot(bis, k * half), rad = r + 5 + extra + Math.abs(d.x) * tw / 2 + Math.abs(d.y) * th / 2;
            cands.push({ p: G.add(v, G.mul(d, rad)), c: Math.abs(k) * 5 + extra / 3 });
          }
          reqs.push({ id: obj.id, kind: 'ang', m: M, frame, fixed: false, order: 1000 + order++, cands });
        }
      }
    } else if (g.k === 'G') {
      const pts = g.pts.map(S).map(p => f(p.x) + ',' + f(p.y)).join(' ');
      const fo = sty.fo ?? 0.1;
      if (fo > 0) gFill += `<polygon points="${pts}" fill="${typeof sty.fill === 'string' ? sty.fill : '#000'}" fill-opacity="${fo}" stroke="none"/>`;
      if (hl) gHalo += `<polygon points="${pts}" fill="${hl}" fill-opacity=".12" stroke="${hl}" stroke-width="5" stroke-opacity=".3"/>`;
    } else if (g.k === 'T') {
      const p = S(g), size = sty.fs || 16, M = measure(obj.data.text || '', size, col, texAll);
      const c = { x: p.x + M.w / 2, y: p.y };
      if (hl) gHalo += `<rect x="${f(p.x - 3)}" y="${f(p.y - M.h / 2 - 2)}" width="${f(M.w + 6)}" height="${f(M.h + 4)}" fill="${hl}" fill-opacity=".2" rx="3"/>`;
      reqs.push({ id: obj.id, kind: 'text', m: M, fixed: true, order: 0, cands: [{ p: c, c: 0 }] });
    } else if (g.k === 'P') {
      const p = S(g), rad = sty.pr || 2.8;
      ob.dots.push(p);
      if (hl) gPt += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="7.5" fill="${hl}" fill-opacity=".35"/>`;
      gPt += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${rad}" fill="${col}"/>`;
      if (obj.name && sty.showLabel !== false && inView(p)) {
        const M = measure(obj.name, sty.fs || 17, col, texAll), tw = M.w, th = M.h;
        if (sty.lo && sty.lo.dx !== undefined) {
          reqs.push({ id: obj.id, kind: 'pt', m: M, fixed: true, order: 0, cands: [{ p: { x: p.x + sty.lo.dx, y: p.y + sty.lo.dy! }, c: 0 }] });
        } else {
          let sx = 0, sy = 0;
          for (const id of adj.get(obj.id) || []) { const q = ptS(id); if (!q) continue; const u = G.unit(G.sub(q, p)); if (u) { sx += u.x; sy += u.y; } }
          for (const c of circles) {
            if (Math.abs(G.dist(c.c, g) - c.r) < 1e-7 * Math.max(1, c.r)) { const u = G.unit(G.sub(S(c.c), p)); if (u) { sx += u.x * 1.2; sy += u.y * 1.2; } }
          }
          const pref = Math.hypot(sx, sy) > 0.25 ? G.unit({ x: -sx, y: -sy })! : { x: 0.6, y: -0.8 };
          const a0 = Math.atan2(pref.y, pref.x), cands: Cand[] = [];
          for (let i = 0; i < 16; i++) {
            const da = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, d = { x: Math.cos(a0 + da), y: Math.sin(a0 + da) };
            for (const extra of [0, 7]) {
              cands.push({ p: G.add(p, G.mul(d, 7 + extra + Math.abs(d.x) * tw / 2 + Math.abs(d.y) * th / 2)), c: Math.abs(da) / Math.PI * 7 + (extra ? 4 : 0) });
            }
          }
          reqs.push({ id: obj.id, kind: 'pt', m: M, fixed: false, order: order++, cands });
        }
      }
    }
  }

  place(reqs, ob, V);
  for (const r of reqs) {
    const p = r.pos!;
    gLab += r.m.draw(p);
    labels.push({ id: r.id, kind: r.kind, x: p.x, y: p.y, w: r.m.w, h: r.m.h, frame: r.frame });
  }

  // 작도 미리보기
  if (!ex && o.preview) for (const it of o.preview) {
    const st = `stroke="${ACC}" stroke-width="1.3" stroke-dasharray="5 4" fill="none"`;
    if (it.k === 'seg' || it.k === 'line' || it.k === 'ray') {
      let a = it.a, b = it.b;
      if (it.k !== 'seg') { const c = clip(a, b, it.k, R); if (!c) continue; [a, b] = c; }
      a = S(a); b = S(b);
      gTop += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" ${st}/>`;
    } else if (it.k === 'circle') { const c = S(it.c); gTop += `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${f(it.r * s)}" ${st}/>`; }
    else if (it.k === 'poly') gTop += `<polyline points="${it.pts.map(S).map(p => f(p.x) + ',' + f(p.y)).join(' ')}" ${st}/>`;
  }
  if (!ex && o.ghost) { const p = S(o.ghost); gTop += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="5" fill="${ACC}" fill-opacity=".25" stroke="${ACC}" stroke-width="1.2"/>`; }
  if (!ex && o.marquee) {
    const m = o.marquee, x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1);
    gTop += `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.abs(m.x1 - m.x0))}" height="${f(Math.abs(m.y1 - m.y0))}" fill="${ACC}" fill-opacity=".08" stroke="${ACC}" stroke-width="1" stroke-dasharray="4 3"/>`;
  }
  if (!ex && o.pivot) {
    const p = S(o.pivot);
    gTop += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="6" fill="none" stroke="${ACC}" stroke-width="1.5"/><path d="M${f(p.x - 10)} ${f(p.y)}h20M${f(p.x)} ${f(p.y - 10)}v20" stroke="${ACC}" stroke-width="1.2"/>`;
  }

  if (!ex) lastLabels = labels;
  return `<g>${gGrid}</g><g>${gFill}</g><g>${gHalo}</g><g>${gLine}</g><g>${gMark}</g><g>${gPt}</g><g>${gLab}</g><g>${gTop}</g>`;
}

export function bbox(scene: Scene) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const addP = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const o of scene.objs) {
    const g = o.g; if (!g || o.style.hidden) continue;
    if (g.k === 'P' || g.k === 'T') addP(g.x, g.y);
    else if (g.k === 'L') { addP(g.a.x, g.a.y); if (g.sub === 'seg') addP(g.b.x, g.b.y); }
    else if (g.k === 'C') { addP(g.c.x - g.r, g.c.y - g.r); addP(g.c.x + g.r, g.c.y + g.r); }
    else if (g.k === 'G') g.pts.forEach(p => addP(p.x, p.y));
  }
  return isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

/** 라벨이 쓰는 LaTeX 를 미리 불러옴 (내보내기 전에) */
export async function prepareTex(scene: Scene, texAll: boolean) {
  const need = texAll || scene.objs.some(o => [o.name, o.style.text, o.data.text].some(t => t && Tex.hasTex(t)));
  if (need) await Tex.loadTex();
}

export function exportSVG(scene: Scene, opts: { s: number; grid: boolean; transparent?: boolean; texAll?: boolean }) {
  const bb = bbox(scene); if (!bb) return null;
  const m = 36, s = opts.s;
  const V: View = { s, ox: -bb.x0 * s + m, oy: bb.y1 * s + m, w: (bb.x1 - bb.x0) * s + 2 * m, h: (bb.y1 - bb.y0) * s + 2 * m };
  const inner = build(scene, { view: V, grid: opts.grid, exportMode: true, texAll: opts.texAll });
  const W = Math.ceil(V.w), H = Math.ceil(V.h);
  const bg = opts.transparent ? '' : '<rect width="100%" height="100%" fill="#ffffff"/>';
  return { w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}${inner}</svg>` };
}
