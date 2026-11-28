/* SVG 그리기 (화면/내보내기 공용) — 문자열로 만들어 성능과 내보내기를 함께 해결 */
import * as G from './geom';
import * as Exact from './exact';
import type { Geo, LineKind, Pt } from './types';
import type { Scene } from './scene';

export interface View { s: number; ox: number; oy: number; w: number; h: number }
export interface LabelBox { id: string; kind: 'seg' | 'ang' | 'pt' | 'text'; x: number; y: number; w: number; h: number; frame?: { o: Pt; e: Pt; n: Pt } }
export type PreviewItem = { k: 'seg' | 'line' | 'ray'; a: Pt; b: Pt } | { k: 'circle'; c: Pt; r: number } | { k: 'poly'; pts: Pt[] };
export interface BuildOpts {
  view: View; grid?: boolean; exportMode?: boolean;
  selected?: string | null; hover?: string | null; pending?: string[];
  preview?: PreviewItem[] | null; ghost?: Pt | null;
}

const ACC = '#2f6bff', HOV = '#7c9cff';
const FONT = "'Times New Roman',Times,'Noto Serif KR','Batang',serif";
const f = (n: number) => (Math.round(n * 100) / 100).toString();
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let lastLabels: LabelBox[] = [];
export const getLabels = () => lastLabels;

/** 라벨 텍스트 → tspan (근호 윗줄, 영문자 기울임) */
export function rich(str: string): string { return layoutLabel(str, 16).runs.map(r => esc(r.t)).join(''); }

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
function textEl(txt: string, pos: Pt, size: number, col: string, anchor = 'middle') {
  const L = layoutLabel(txt, size);
  const x0 = anchor === 'middle' ? pos.x - L.width / 2 : pos.x;
  const base = pos.y + size * 0.33;               // 글자 기준선 (세로 가운데 정렬)
  const barY = base - size * 0.74;                // 근호 윗줄 높이
  const spans = L.runs.map(r => `<tspan x="${f(x0 + r.x)}"${r.it ? ' font-style="italic"' : ''}>${esc(r.t)}</tspan>`).join('');
  const bars = L.bars.map(b => `<line x1="${f(x0 + b.x1)}" y1="${f(barY)}" x2="${f(x0 + b.x2)}" y2="${f(barY)}" stroke="${col}" stroke-width="${f(Math.max(0.8, size * 0.055))}"/>`).join('');
  return `<text y="${f(base)}" font-size="${size}" font-family="${FONT}" fill="${col}">${spans}</text>${bars}`;
}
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

export function build(scene: Scene, o: BuildOpts): string {
  const labels: LabelBox[] = [];
  const V = o.view, s = V.s;
  const S = (p: Pt): Pt => ({ x: V.ox + p.x * s, y: V.oy - p.y * s });
  const R: Rect = { x0: -V.ox / s - 2, x1: (V.w - V.ox) / s + 2, y0: (V.oy - V.h) / s - 2, y1: V.oy / s + 2 };
  const ex = !!o.exportMode;
  let gGrid = '', gFill = '', gHalo = '', gLine = '', gMark = '', gPt = '', gLab = '', gTop = '';
  if (o.grid) gGrid = grid(V);

  // 연결 관계 (라벨 자동 배치용)
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b); adj.get(b)!.add(a);
  };
  const circles: Extract<Geo, { k: 'C' }>[] = [];
  for (const ob of scene.objs) {
    if (!ob.g || ob.style.hidden) continue;
    if (ob.type === 'segment' || ob.type === 'line' || ob.type === 'ray') link(ob.parents[0], ob.parents[1]);
    else if (ob.type === 'polygon') ob.parents.forEach((p, i) => link(p, ob.parents[(i + 1) % ob.parents.length]));
    if (ob.g.k === 'C') circles.push(ob.g);
  }
  const ptS = (id: string) => { const x = scene.get(id); return x && x.g && x.g.k === 'P' && !x.style.hidden ? S(x.g) : null; };

  for (const ob of scene.objs) {
    const g = ob.g; if (!g || ob.style.hidden) continue;
    const sty = ob.style, col = sty.color || '#111', w = sty.w || 1.5;
    const dash = sty.dash ? ' stroke-dasharray="6 4"' : '';
    const hl = ex ? null : (o.selected === ob.id || (o.pending || []).includes(ob.id)) ? ACC : (o.hover === ob.id ? HOV : null);

    if (g.k === 'L') {
      let a = S(g.a), b = S(g.b);
      if (g.sub !== 'seg') { const c = clip(g.a, g.b, g.sub, R); if (!c) continue; a = S(c[0]); b = S(c[1]); }
      const ln = `x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}"`;
      if (hl) gHalo += `<line ${ln} stroke="${hl}" stroke-width="${w + 7}" stroke-opacity=".3" stroke-linecap="round"/>`;
      gLine += `<line ${ln} stroke="${col}" stroke-width="${w}"${dash} stroke-linecap="round"/>`;
      if (ob.type === 'segment') {
        const A = S(g.a), B = S(g.b), m = G.mid(A, B), e = G.unit(G.sub(B, A)) || { x: 1, y: 0 }, n = { x: -e.y, y: e.x };
        if (sty.ticks) for (let i = 0; i < sty.ticks; i++) {
          const off = (i - (sty.ticks - 1) / 2) * 4.5, c = G.add(m, G.mul(e, off));
          gMark += `<line x1="${f(c.x + n.x * 5.5)}" y1="${f(c.y + n.y * 5.5)}" x2="${f(c.x - n.x * 5.5)}" y2="${f(c.y - n.y * 5.5)}" stroke="${col}" stroke-width="1.3"/>`;
        }
        const mode = sty.labelMode || 'none';
        const txt = mode === 'auto' ? Exact.fmt(G.dist(g.a, g.b)) : mode === 'text' ? (sty.text || '') : '';
        if (txt) {
          const size = sty.fs || 16, tw = textW(txt, size), th = size * 0.95;
          let pos: Pt;
          if (sty.lo && sty.lo.u !== undefined) pos = { x: m.x + e.x * sty.lo.u + n.x * sty.lo.v!, y: m.y + e.y * sty.lo.u + n.y * sty.lo.v! };
          else {
            const nb = new Set([...(adj.get(ob.parents[0]) || []), ...(adj.get(ob.parents[1]) || [])]);
            nb.delete(ob.parents[0]); nb.delete(ob.parents[1]);
            let cx = 0, cy = 0, cnt = 0;
            for (const id of nb) { const p = ptS(id); if (p) { cx += p.x; cy += p.y; cnt++; } }
            let side = n.y < 0 ? 1 : -1;
            if (cnt) { const dd = n.x * (cx / cnt - m.x) + n.y * (cy / cnt - m.y); if (Math.abs(dd) > 1) side = dd > 0 ? -1 : 1; }
            const off = 6 + Math.abs(n.x) * tw / 2 + Math.abs(n.y) * th / 2;
            pos = { x: m.x + n.x * side * off, y: m.y + n.y * side * off };
          }
          gLab += textEl(txt, pos, size, col);
          labels.push({ id: ob.id, kind: 'seg', x: pos.x, y: pos.y, w: tw, h: th, frame: { o: m, e, n } });
        }
      }
    } else if (g.k === 'C') {
      const c = S(g.c), r = g.r * s, cc = `cx="${f(c.x)}" cy="${f(c.y)}" r="${f(r)}"`;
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
      } else {
        const nArc = sty.arcs || 1;
        for (let i = 0; i < nArc; i++) {
          const rr = r + i * 3.5, s1 = G.add(v, G.mul(u, rr)), s2 = G.add(v, G.mul(wv, rr));
          path += `M${f(s1.x)} ${f(s1.y)}A${f(rr)} ${f(rr)} 0 0 ${sweep} ${f(s2.x)} ${f(s2.y)}`;
        }
      }
      if (sty.fill) {
        const s1 = G.add(v, G.mul(u, r)), s2 = G.add(v, G.mul(wv, r));
        gFill += `<path d="M${f(v.x)} ${f(v.y)}L${f(s1.x)} ${f(s1.y)}A${f(r)} ${f(r)} 0 0 ${sweep} ${f(s2.x)} ${f(s2.y)}Z" fill="${col}" fill-opacity=".15"/>`;
      }
      if (hl) gHalo += `<path d="${path}" fill="none" stroke="${hl}" stroke-width="6" stroke-opacity=".35"/>`;
      gMark += `<path d="${path}" fill="none" stroke="${col}" stroke-width="${Math.min(w, 1.3)}"/>`;
      const mode = sty.labelMode || 'auto';
      const txt = mode === 'auto' ? (right ? '' : Exact.degLabel(g.deg)) : mode === 'text' ? (sty.text || '') : '';
      if (txt) {
        const bis = G.unit(G.add(u, wv)) || G.perp(u), nb = G.perp(bis);
        const size = sty.fs || 15, tw = textW(txt, size), th = size * 0.95;
        let pos: Pt;
        if (sty.lo && sty.lo.u !== undefined) pos = { x: v.x + bis.x * sty.lo.u + nb.x * sty.lo.v!, y: v.y + bis.y * sty.lo.u + nb.y * sty.lo.v! };
        else pos = G.add(v, G.mul(bis, r + 5 + Math.abs(bis.x) * tw / 2 + Math.abs(bis.y) * th / 2));
        gLab += textEl(txt, pos, size, col);
        labels.push({ id: ob.id, kind: 'ang', x: pos.x, y: pos.y, w: tw, h: th, frame: { o: v, e: bis, n: nb } });
      }
    } else if (g.k === 'G') {
      const pts = g.pts.map(S).map(p => f(p.x) + ',' + f(p.y)).join(' ');
      const fo = sty.fo ?? 0.1;
      if (fo > 0) gFill += `<polygon points="${pts}" fill="${typeof sty.fill === 'string' ? sty.fill : '#000'}" fill-opacity="${fo}" stroke="none"/>`;
      if (hl) gHalo += `<polygon points="${pts}" fill="${hl}" fill-opacity=".12" stroke="${hl}" stroke-width="5" stroke-opacity=".3"/>`;
    } else if (g.k === 'T') {
      const p = S(g), size = sty.fs || 16, txt = ob.data.text || '', tw = textW(txt, size);
      gLab += textEl(txt, p, size, col, 'start');
      if (hl) gHalo += `<rect x="${f(p.x - 3)}" y="${f(p.y - size * 0.6)}" width="${f(tw + 6)}" height="${f(size * 1.2)}" fill="${hl}" fill-opacity=".2" rx="3"/>`;
      labels.push({ id: ob.id, kind: 'text', x: p.x + tw / 2, y: p.y, w: tw, h: size });
    } else if (g.k === 'P') {
      const p = S(g), rad = sty.pr || 2.8;
      if (hl) gPt += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="7.5" fill="${hl}" fill-opacity=".35"/>`;
      gPt += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${rad}" fill="${col}"/>`;
      if (ob.name && sty.showLabel !== false) {
        const size = sty.fs || 17, tw = textW(ob.name, size), th = size * 0.95;
        let pos: Pt;
        if (sty.lo && sty.lo.dx !== undefined) pos = { x: p.x + sty.lo.dx, y: p.y + sty.lo.dy! };
        else {
          let sx = 0, sy = 0;
          for (const id of adj.get(ob.id) || []) { const q = ptS(id); if (!q) continue; const u = G.unit(G.sub(q, p)); if (u) { sx += u.x; sy += u.y; } }
          for (const c of circles) {
            if (Math.abs(G.dist(c.c, g) - c.r) < 1e-7 * Math.max(1, c.r)) { const u = G.unit(G.sub(S(c.c), p)); if (u) { sx += u.x * 1.2; sy += u.y * 1.2; } }
          }
          const dir = Math.hypot(sx, sy) > 0.25 ? G.unit({ x: -sx, y: -sy })! : { x: 0.6, y: -0.8 };
          pos = G.add(p, G.mul(dir, 7 + Math.abs(dir.x) * tw / 2 + Math.abs(dir.y) * th / 2));
        }
        gLab += textEl(ob.name, pos, size, col);
        labels.push({ id: ob.id, kind: 'pt', x: pos.x, y: pos.y, w: tw, h: th });
      }
    }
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

export function exportSVG(scene: Scene, opts: { s: number; grid: boolean; transparent?: boolean }) {
  const bb = bbox(scene); if (!bb) return null;
  const m = 36, s = opts.s;
  const V: View = { s, ox: -bb.x0 * s + m, oy: bb.y1 * s + m, w: (bb.x1 - bb.x0) * s + 2 * m, h: (bb.y1 - bb.y0) * s + 2 * m };
  const inner = build(scene, { view: V, grid: opts.grid, exportMode: true });
  const W = Math.ceil(V.w), H = Math.ceil(V.h);
  const bg = opts.transparent ? '' : '<rect width="100%" height="100%" fill="#ffffff"/>';
  return { w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}${inner}</svg>` };
}
