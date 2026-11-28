/* 에디터 코어 — 작도 상태·도구·드래그·히스토리·내보내기. React 와는 subscribe 로만 연결 */
import * as G from '../lib/geom';
import * as Exact from '../lib/exact';
import * as Render from '../lib/render';
import { Scene } from '../lib/scene';
import { makeBuilder, type AngSpec } from '../lib/builder';
import { EXAMPLES } from '../lib/examples';
import type { CycRow } from '../lib/solver';
import type { Geo, Obj, ObjData, ObjType, Pt, Style } from '../lib/types';
import { TOOL, type Need } from './tools';

const LS_KEY = 'diagram-tool-react-v1';
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

type Snap =
  | { kind: 'point'; id: string; p: Pt }
  | { kind: 'inter'; o1: string; o2: string; idx: number; p: Pt; d: number }
  | { kind: 'on'; id: string; t: number; p: Pt };

type Drag =
  | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number; tool?: boolean }
  | { kind: 'point'; o: Obj }
  | { kind: 'text'; o: Obj; w0: Pt; x0: number; y0: number }
  | { kind: 'translate'; pts: { o: Obj; x: number; y: number }[]; w0: Pt }
  | { kind: 'label'; o: Obj; L: Render.LabelBox; gx: number; gy: number };

export interface UiHooks {
  ask: (title: string, label: string, def?: string) => Promise<string | null>;
  toast: (msg: string) => void;
}

export class Editor {
  scene = new Scene();
  V: Render.View = { s: 48, ox: 300, oy: 300, w: 800, h: 600 };
  grid = false;
  snap = false;
  tool = 'move';
  pending: string[] = [];
  mouse: Pt | null = null;
  hover: string | null = null;
  selected: string | null = null;
  ghost: Pt | null = null;
  ghostPt: Pt | null = null;
  cursor = 'default';
  private drag: Drag | null = null;
  private down: { sx: number; sy: number; moved: boolean } | null = null;
  private hist: string[] = [];
  private fut: string[] = [];
  ui: UiHooks = { ask: async () => null, toast: () => {} };

  /* ---------- React 연결 ---------- */
  version = 0;
  private listeners = new Set<() => void>();
  private raf = 0;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  emit() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.version++; this.listeners.forEach(f => f()); });
  }

  S = (p: Pt): Pt => ({ x: this.V.ox + p.x * this.V.s, y: this.V.oy - p.y * this.V.s });
  W = (sx: number, sy: number): Pt => ({ x: (sx - this.V.ox) / this.V.s, y: (this.V.oy - sy) / this.V.s });
  P = (id: string) => { const g = this.scene.get(id)?.g; return g && g.k === 'P' ? g : null; };

  markup() {
    this.scene.compute();
    return Render.build(this.scene, { view: this.V, grid: this.grid, selected: this.selected, hover: this.hover, pending: this.pending, preview: this.previewItems(), ghost: this.ghost });
  }

  statusHint() {
    const t = TOOL[this.tool];
    let hint = t.steps ? (t.hints[Math.min(this.pending.length, t.hints.length - 1)] || '') : t.hints[0];
    if (this.tool === 'move' && (this.tol > 1 || COARSE)) hint = '점·라벨 끌기: 이동 · 탭: 선택 · 두 손가락: 확대/이동';
    if (t.steps && t.steps.length > 1) hint += ` (${this.pending.length + 1}/${t.steps.length})`;
    if (this.tool === 'polygon' && this.pending.length) hint += ` (${this.pending.length}개 선택됨)`;
    if (this.pending.length) hint += ' · Esc/우클릭: 취소';
    return { name: t.name, hint };
  }

  private previewItems(): Render.PreviewItem[] | null {
    const m = this.ghostPt || this.mouse; if (!m || !this.pending.length) return null;
    const a = this.P(this.pending[0]); if (!a) return null;
    const chain = (): Render.PreviewItem[] => {
      const pts: Pt[] = [...this.pending.map(this.P).filter((x): x is Extract<Geo, { k: 'P' }> => !!x), m];
      return pts.slice(1).map((p, i) => ({ k: 'seg', a: pts[i], b: p }));
    };
    switch (this.tool) {
      case 'segment': return [{ k: 'seg', a, b: m }];
      case 'line': return [{ k: 'line', a, b: m }];
      case 'ray': return [{ k: 'ray', a, b: m }];
      case 'circleCP': return [{ k: 'circle', c: a, r: G.dist(a, m) }];
      case 'polygon': return [{ k: 'poly', pts: [...this.pending.map(this.P).filter((x): x is NonNullable<typeof x> => !!x), m] }];
      case 'compass': {
        if (this.pending.length === 2) { const b = this.P(this.pending[1]); return b ? [{ k: 'seg', a, b }, { k: 'circle', c: m, r: G.dist(a, b) }] : null; }
        return [{ k: 'seg', a, b: m }];
      }
      case 'angleMark': case 'angleBis': case 'circum': case 'incircle': return chain();
      case 'midpoint': case 'perpBis': case 'angleRay': return [{ k: 'seg', a, b: m }];
    }
    return null;
  }

  /* ---------- 도구 / 선택 ---------- */
  setTool(id: string) {
    this.tool = id; this.pending = []; this.ghost = null; this.ghostPt = null;
    this.cursor = id === 'move' ? 'default' : 'crosshair';
    this.emit();
  }
  select(id: string | null) { this.selected = id; this.emit(); }
  /** 속성 패널 등에서 객체 수정 */
  update(fn: () => void, commit = false) { fn(); this.emit(); if (commit) this.commit(); }

  /* ---------- 히스토리 / 저장 ---------- */
  private snapshot() { return JSON.stringify(this.scene.toJSON()); }
  commit() {
    const s = this.snapshot();
    if (this.hist[this.hist.length - 1] !== s) { this.hist.push(s); if (this.hist.length > 300) this.hist.shift(); this.fut = []; }
    this.persist(); this.emit();
  }
  private persistT = 0;
  persist() {
    clearTimeout(this.persistT);
    this.persistT = window.setTimeout(() => {
      try { localStorage.setItem(LS_KEY, JSON.stringify({ scene: this.scene.toJSON(), view: { s: this.V.s, ox: this.V.ox, oy: this.V.oy }, grid: this.grid, snap: this.snap })); } catch { /* 저장 불가 */ }
    }, 200);
  }
  restore(): boolean {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (saved?.scene?.objs?.length) {
        this.scene.load(saved.scene);
        if (saved.view) Object.assign(this.V, saved.view);
        this.grid = !!saved.grid; this.snap = !!saved.snap;
        this.commit();
        return true;
      }
    } catch { /* 무시 */ }
    return false;
  }
  undo() { if (this.hist.length < 2) return; this.fut.push(this.hist.pop()!); this.scene.load(JSON.parse(this.hist[this.hist.length - 1])); this.afterRestore(); }
  redo() { if (!this.fut.length) return; const s = this.fut.pop()!; this.hist.push(s); this.scene.load(JSON.parse(s)); this.afterRestore(); }
  private afterRestore() { if (this.selected && !this.scene.get(this.selected)) this.selected = null; this.pending = []; this.persist(); this.emit(); }
  setGrid(v: boolean) { this.grid = v; this.persist(); this.emit(); }
  setSnap(v: boolean) { this.snap = v; this.persist(); this.emit(); }
  clearAll() { this.scene.clear(); this.selected = null; this.pending = []; this.V.s = 48; this.V.ox = this.V.w / 2; this.V.oy = this.V.h / 2; this.commit(); }

  /* ---------- 좌표 / 맞춤 ---------- */
  snapW(w: Pt): Pt {
    if (!this.snap) return w;
    const g = Render.gridStep(this.V.s), step = g >= 1 ? g / 2 : g;
    return { x: Math.round(w.x / step) * step, y: Math.round(w.y / step) * step };
  }
  fit() {
    this.scene.compute();
    const V = this.V, bb = Render.bbox(this.scene);
    if (!bb) { V.s = 48; V.ox = V.w / 2; V.oy = V.h / 2; this.emit(); return; }
    const m = Math.max(34, Math.min(70, 0.12 * Math.min(V.w, V.h))), bw = Math.max(bb.x1 - bb.x0, 1e-6), bh = Math.max(bb.y1 - bb.y0, 1e-6);
    let s = Math.min((V.w - 2 * m) / bw, (V.h - 2 * m - 30) / bh);
    if (!isFinite(s) || s <= 0) s = 48;
    V.s = Math.max(4, Math.min(400, s));
    V.ox = V.w / 2 - (bb.x0 + bb.x1) / 2 * V.s;
    V.oy = (V.h - 30) / 2 + (bb.y0 + bb.y1) / 2 * V.s;
    this.autoFit = true;
    this.persist(); this.emit();
  }
  /** 사용자가 화면을 직접 옮기기 전까지는 크기가 바뀌면 다시 맞춤 */
  private autoFit = false;
  private sized = false;
  /** 캔버스 크기 변경: 처음·자동 맞춤 중이면 그림에 맞추고, 아니면 화면 가운데를 유지 */
  resize(w: number, h: number) {
    if (w < 10 || h < 10) return;
    const V = this.V;
    if (!this.sized || this.autoFit) { this.sized = true; V.w = w; V.h = h; this.fit(); return; }
    V.ox += (w - V.w) / 2; V.oy += (h - V.h) / 2; V.w = w; V.h = h;
    this.emit();
  }
  /** 두 손가락: c0 아래 있던 점을 c1 로 옮기며 k 배 확대 */
  pinch(c0: Pt, c1: Pt, k: number) {
    const w = this.W(c0.x, c0.y), V = this.V;
    this.autoFit = false;
    V.s = Math.max(2, Math.min(3000, V.s * k));
    V.ox = c1.x - w.x * V.s; V.oy = c1.y + w.y * V.s;
    this.emit();
  }
  /** 진행 중인 드래그 정리 (두 번째 손가락이 닿을 때) */
  cancelDrag() {
    const d = this.drag;
    if (d && d.kind !== 'pan' && this.down?.moved) this.commit();
    this.drag = null; this.down = null; this.persist();
  }
  /** 터치는 손가락이 굵어서 판정 범위를 넓힘 */
  tol = 1;

  /* ---------- 히트 테스트 ---------- */
  hitTest(sx: number, sy: number, opt: { kinds?: string[]; labels?: boolean } = {}): { o: Obj; label?: Render.LabelBox } | null {
    const kinds = opt.kinds || ['P', 'L', 'C', 'A', 'G', 'T'];
    const m = { x: sx, y: sy }, S = this.S;
    const vis = this.scene.objs.filter(o => o.g && !o.style.hidden);
    let best: Obj | null = null, bd = 1e9;
    if (kinds.includes('P')) for (const o of vis) if (o.g!.k === 'P') { const d = G.dist(S(o.g as Pt), m); if (d < 9 * this.tol && d < bd) { best = o; bd = d; } }
    if (best) return { o: best };
    if (opt.labels || kinds.includes('T')) for (const L of Render.getLabels()) {
      if (!opt.labels && L.kind !== 'text') continue;
      if (Math.abs(sx - L.x) <= L.w / 2 + 3 * this.tol && Math.abs(sy - L.y) <= L.h / 2 + 3 * this.tol) { const o = this.scene.get(L.id); if (o) return { o, label: L }; }
    }
    if (kinds.includes('A')) for (const o of vis) {
      const g = o.g!; if (g.k !== 'A') continue;
      const v = S(g.v), d = G.dist(v, m); if (d < 4 || d > 32 + 12 * (this.tol - 1)) continue;
      const u = G.sub(S(g.p), v), w = G.sub(S(g.q), v), mv = G.sub(m, v);
      const ang = (a: Pt, b: Pt) => Math.acos(Math.max(-1, Math.min(1, G.dot(a, b) / (G.len(a) * G.len(b)))));
      if (Math.abs(ang(mv, u) + ang(mv, w) - ang(u, w)) < 0.03) return { o };
    }
    for (const o of vis) {
      const g = o.g!; let d = 1e9;
      if (g.k === 'L' && kinds.includes('L')) d = G.distToKind(m, S(g.a), S(g.b), g.sub);
      else if (g.k === 'C' && kinds.includes('C')) d = Math.abs(G.dist(S(g.c), m) - g.r * this.V.s);
      if (d < 7 * this.tol && d < bd) { best = o; bd = d; }
    }
    if (best) return { o: best };
    if (kinds.includes('G')) for (let i = vis.length - 1; i >= 0; i--) { const g = vis[i].g!; if (g.k === 'G' && G.inPoly(this.W(sx, sy), g.pts)) return { o: vis[i] }; }
    return null;
  }
  private paramOn(g: Geo, w: Pt): number {
    if (g.k === 'L') { let t = G.param(w, g.a, g.b); if (g.sub !== 'line') t = Math.max(0, t); if (g.sub === 'seg') t = Math.min(1, t); return t; }
    if (g.k === 'C') return Math.atan2(w.y - g.c.y, w.x - g.c.x);
    return 0;
  }
  private onPoint(g: Geo, t: number): Pt {
    if (g.k === 'L') return G.add(g.a, G.mul(G.sub(g.b, g.a), t));
    if (g.k === 'C') return { x: g.c.x + g.r * Math.cos(t), y: g.c.y + g.r * Math.sin(t) };
    return { x: 0, y: 0 };
  }
  /** 점을 찍을 때 붙을 대상: 기존 점 > 교점 > 선/원 위 > 자유점 */
  private findSnap(sx: number, sy: number): Snap | null {
    const m = { x: sx, y: sy }, S = this.S;
    const hp = this.hitTest(sx, sy, { kinds: ['P'] }); if (hp) return { kind: 'point', id: hp.o.id, p: hp.o.g as Pt };
    const near: { o: Obj; d: number }[] = [];
    for (const o of this.scene.objs) {
      const g = o.g; if (!g || o.style.hidden) continue;
      let d = 1e9;
      if (g.k === 'L') d = G.distToKind(m, S(g.a), S(g.b), g.sub);
      else if (g.k === 'C') d = Math.abs(G.dist(S(g.c), m) - g.r * this.V.s);
      if (d < 10 * this.tol) near.push({ o, d });
    }
    let best: Extract<Snap, { kind: 'inter' }> | null = null;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      G.intersect(near[i].o.g, near[j].o.g).forEach((p, idx) => {
        const d = G.dist(S(p), m);
        if (d < 11 * this.tol && (!best || d < best.d)) best = { kind: 'inter', o1: near[i].o.id, o2: near[j].o.id, idx, p, d };
      });
    }
    if (best) return best;
    if (near.length && !this.snap) {
      near.sort((a, b) => a.d - b.d);
      const o = near[0].o, t = this.paramOn(o.g!, this.W(sx, sy));
      return { kind: 'on', id: o.id, t, p: this.onPoint(o.g!, t) };
    }
    return null;
  }
  private getOrCreatePoint(sx: number, sy: number): string {
    const sn = this.findSnap(sx, sy), sc = this.scene;
    if (sn?.kind === 'point') return sn.id;
    if (sn?.kind === 'inter') return sc.add({ type: 'intersect', parents: [sn.o1, sn.o2], data: { idx: sn.idx }, name: sc.nextName() });
    if (sn?.kind === 'on') return sc.add({ type: 'pointOn', parents: [sn.id], data: { t: sn.t }, name: sc.nextName() });
    const w = this.snapW(this.W(sx, sy));
    return sc.add({ type: 'point', data: { x: w.x, y: w.y }, name: sc.nextName() });
  }
  private currentNeed(): Need | null {
    if (this.tool === 'point' || this.tool === 'polygon') return 'P';
    const t = TOOL[this.tool]; if (!t.steps) return null;
    return t.steps[this.pending.length] || null;
  }
  private needKinds = (n: Need) => (n === 'L' ? ['L'] : n === 'C' ? ['C'] : n === 'O' ? ['L', 'C'] : ['P']);
  private updateHover(sx: number, sy: number) {
    this.ghost = null; this.ghostPt = null;
    let hov: string | null = null;
    const need = this.currentNeed();
    if (need === 'P') {
      const sn = this.findSnap(sx, sy);
      if (sn) { if (sn.kind === 'point') hov = sn.id; else { this.ghost = sn.p; if (sn.kind === 'on') hov = sn.id; } this.ghostPt = sn.p; }
      else { this.ghostPt = this.snapW(this.W(sx, sy)); if (this.snap) this.ghost = this.ghostPt; }
      if ((this.tool === 'midpoint' || this.tool === 'perpBis') && !this.pending.length && !sn) {
        const h = this.hitTest(sx, sy, { kinds: ['L'] }); if (h && h.o.type === 'segment') hov = h.o.id;
      }
    } else if (need) {
      const h = this.hitTest(sx, sy, { kinds: this.needKinds(need) }); hov = h ? h.o.id : null;
    } else if (this.tool === 'move' || this.tool === 'del') {
      const h = this.hitTest(sx, sy, { labels: this.tool === 'move' }); hov = h ? h.o.id : null;
      if (this.tool === 'move') this.cursor = h ? (h.label || ['point', 'pointOn', 'text'].includes(h.o.type) ? 'grab' : 'pointer') : 'default';
    }
    this.hover = hov;
  }

  /* ---------- 객체 생성 ---------- */
  private add(type: ObjType, parents: string[], data: ObjData = {}, style: Style = {}, name?: string) { return this.scene.add({ type, parents, data, style, name }); }
  private async finishTool(t: string, ids: string[]) {
    const sc = this.scene, ui = this.ui;
    switch (t) {
      case 'segment': case 'line': case 'ray': this.add(t, ids); break;
      case 'circleCP': this.add('circleCP', ids); break;
      case 'circleCR': {
        const v = await ui.ask('반지름 원', '반지름 (예: 3, 2√3, √7, 7/2)', '');
        const r = Exact.parse(v); if (!(r > 0)) { if (v !== null) ui.toast('반지름을 확인하세요'); return; }
        this.add('circleCR', ids, { r, expr: v! }); break;
      }
      case 'compass': this.add('compass', ids); break;
      case 'circum': this.add('circum', ids); this.add('circumcenter', ids, {}, {}, sc.nextName('O')); break;
      case 'incircle': this.add('incircle', ids); this.add('incenter', ids, {}, {}, sc.nextName('I')); break;
      case 'midpoint': this.add('midpoint', ids, {}, {}, sc.nextName('M')); break;
      case 'perp': this.add('perp', ids); break;
      case 'parallel': this.add('parallel', ids); break;
      case 'perpBis': this.add('perpBis', ids); break;
      case 'angleBis': this.add('angleBis', ids); break;
      case 'foot': {
        const [p, l] = ids;
        const h = this.add('foot', [p, l], {}, {}, sc.nextName('H'));
        this.add('segment', [p, h], {}, { dash: true });
        const hg = this.P(h);
        const ref = sc.get(l)!.parents.find(id => { const g = this.P(id); return g && hg && G.dist(g, hg) > 1e-9; });
        if (ref) this.add('angle', [p, h, ref], {}, { labelMode: 'none' });
        break;
      }
      case 'angleRay': {
        const v = await ui.ask('각 작도', '기준 방향에서 회전할 각도 (°, 반시계 방향 +, 예: 120, -45)', '');
        const d = Exact.parse(v); if (!isFinite(d)) { if (v !== null) ui.toast('각도를 확인하세요'); return; }
        this.add('angleRay', ids, { deg: d }); break;
      }
      case 'intersect': {
        const [a, b] = ids, pts = G.intersect(sc.get(a)!.g, sc.get(b)!.g);
        let n = 0;
        pts.forEach((p, idx) => {
          if (sc.objs.some(o => o.g && o.g.k === 'P' && G.dist(o.g, p) < 1e-9)) return;
          if (idx === 1 && G.dist(pts[0], p) < 1e-9) return;
          this.add('intersect', [a, b], { idx }, {}, sc.nextName()); n++;
        });
        if (!n) ui.toast(pts.length ? '이미 점이 있습니다' : '교점이 없습니다');
        break;
      }
      case 'angleMark': this.add('angle', ids, {}, { labelMode: 'auto' }); break;
    }
    this.commit();
  }
  private makePolygon(ids: string[]) {
    for (let i = 0; i < ids.length; i++) {
      const a = ids[i], b = ids[(i + 1) % ids.length];
      if (!this.scene.objs.some(o => o.type === 'segment' && ((o.parents[0] === a && o.parents[1] === b) || (o.parents[0] === b && o.parents[1] === a)))) this.add('segment', [a, b]);
    }
    this.add('polygon', ids, {}, { fill: '#000', fo: 0.1 });
  }
  private async toolClick(sx: number, sy: number) {
    const t = this.tool, def = TOOL[t];
    if (t === 'move') return;
    if (t === 'del') { const h = this.hitTest(sx, sy, { labels: true }); if (h) this.removeObj(h.o.id); return; }
    if (t === 'text') {
      const w = this.snapW(this.W(sx, sy));
      const v = await this.ui.ask('글자 넣기', '내용 (예: 3, 2√3, x, θ, ℓ)', '');
      if (v) { this.add('text', [], { x: w.x, y: w.y, text: v }); this.commit(); }
      return;
    }
    if (t === 'point') { this.hover = this.getOrCreatePoint(sx, sy); this.commit(); return; }
    if (t === 'polygon') {
      const id = this.getOrCreatePoint(sx, sy);
      if (this.pending.length >= 3 && id === this.pending[0]) { this.makePolygon(this.pending.slice()); this.pending = []; this.commit(); }
      else if (!this.pending.includes(id)) this.pending.push(id);
      this.emit(); return;
    }
    const steps = def.steps!, need = steps[this.pending.length];
    let id: string;
    if (need === 'P') {
      if (!this.pending.length && (t === 'midpoint' || t === 'perpBis') && !this.findSnap(sx, sy)) {
        const h = this.hitTest(sx, sy, { kinds: ['L'] });
        if (h && h.o.type === 'segment') { await this.finishTool(t, h.o.parents.slice()); return; }
      }
      id = this.getOrCreatePoint(sx, sy);
      if (this.pending.includes(id) && !(t === 'compass' && this.pending.length === 2)) { this.ui.toast('같은 점을 두 번 고를 수 없습니다'); this.emit(); return; }
    } else {
      const h = this.hitTest(sx, sy, { kinds: this.needKinds(need) });
      if (!h) { this.ui.toast(need === 'L' ? '직선이나 선분을 클릭하세요' : need === 'C' ? '원을 클릭하세요' : '선이나 원을 클릭하세요'); return; }
      id = h.o.id;
      if (this.pending.includes(id)) { this.ui.toast('다른 대상을 고르세요'); return; }
    }
    this.pending.push(id);
    if (this.pending.length === steps.length) { const ids = this.pending.slice(); this.pending = []; await this.finishTool(t, ids); }
    this.emit();
  }
  removeObj(id: string) {
    const set = this.scene.remove(id);
    if (this.selected && set.has(this.selected)) this.selected = null;
    this.hover = null; this.commit();
  }
  addPointAt(name: string, x: number, y: number, xe?: string, ye?: string) {
    const id = this.scene.add({ type: 'point', name: name || this.scene.nextName(), data: { x, y, xe, ye } });
    this.selected = id; this.commit();
  }

  /* ---------- 마우스 ---------- */
  pointerDown(sx: number, sy: number, button: number, touch = false) {
    this.tol = touch ? 2.2 : 1;
    this.down = { sx, sy, moved: false };
    if (button === 2) { this.pending = []; this.drag = null; this.emit(); return; }
    const pan: Drag = { kind: 'pan', sx, sy, ox: this.V.ox, oy: this.V.oy };
    if (button === 1) { this.drag = pan; return; }
    if (this.tool !== 'move') { this.drag = { ...pan, tool: true }; return; }
    const h = this.hitTest(sx, sy, { labels: true });
    if (!h) { this.selected = null; this.drag = pan; this.emit(); return; }
    const o = h.o;
    this.selected = o.id;
    if (h.label && h.label.kind !== 'text') this.drag = { kind: 'label', o, L: h.label, gx: h.label.x - sx, gy: h.label.y - sy };
    else if (o.type === 'point' || o.type === 'pointOn') this.drag = { kind: 'point', o };
    else if (o.type === 'text') this.drag = { kind: 'text', o, w0: this.W(sx, sy), x0: o.data.x!, y0: o.data.y! };
    else {
      const fa = this.scene.freeAncestors(o.id);
      this.drag = fa.length ? { kind: 'translate', pts: fa.map(p => ({ o: p, x: p.data.x!, y: p.data.y! })), w0: this.W(sx, sy) } : pan;
    }
    this.cursor = 'grabbing';
    this.emit();
  }
  pointerMove(sx: number, sy: number) {
    this.mouse = this.W(sx, sy);
    const d = this.drag;
    if (d && this.down) {
      if (!this.down.moved && Math.hypot(sx - this.down.sx, sy - this.down.sy) > 3 * this.tol) this.down.moved = true;
      if (!this.down.moved) return;
      const w = this.W(sx, sy);
      if (d.kind === 'pan') { this.autoFit = false; this.V.ox = d.ox + sx - d.sx; this.V.oy = d.oy + sy - d.sy; }
      else if (d.kind === 'point') {
        const o = d.o;
        if (o.type === 'point') { const p = this.snapW(w); o.data.x = p.x; o.data.y = p.y; delete o.data.xe; delete o.data.ye; }
        else { const par = this.scene.get(o.parents[0]); if (par?.g) o.data.t = this.paramOn(par.g, w); }
      } else if (d.kind === 'text') { const p = this.snapW({ x: d.x0 + w.x - d.w0.x, y: d.y0 + w.y - d.w0.y }); d.o.data.x = p.x; d.o.data.y = p.y; }
      else if (d.kind === 'translate') {
        let dx = w.x - d.w0.x, dy = w.y - d.w0.y;
        if (this.snap) { const q = this.snapW({ x: d.pts[0].x + dx, y: d.pts[0].y + dy }); dx = q.x - d.pts[0].x; dy = q.y - d.pts[0].y; }
        for (const p of d.pts) { p.o.data.x = p.x + dx; p.o.data.y = p.y + dy; delete p.o.data.xe; delete p.o.data.ye; }
      } else if (d.kind === 'label') {
        const c = { x: sx + d.gx, y: sy + d.gy }, L = d.L, o = d.o;
        if (L.kind === 'pt' && o.g?.k === 'P') { const b = this.S(o.g); o.style.lo = { dx: c.x - b.x, dy: c.y - b.y }; }
        else if (L.frame) {
          let fr = L.frame;
          if (o.g?.k === 'L') { const A = this.S(o.g.a), B = this.S(o.g.b), e2 = G.unit(G.sub(B, A)); if (e2) fr = { o: G.mid(A, B), e: e2, n: { x: -e2.y, y: e2.x } }; }
          const rel = G.sub(c, fr.o); o.style.lo = { u: G.dot(rel, fr.e), v: G.dot(rel, fr.n) };
        }
      }
      this.emit(); return;
    }
    this.updateHover(sx, sy); this.emit();
  }
  pointerUp(sx: number, sy: number) {
    const d = this.drag; this.drag = null;
    if (!d || !this.down) return;
    if (d.kind === 'pan' && d.tool && !this.down.moved) { void this.toolClick(sx, sy); return; }
    if (d.kind !== 'pan' && this.down.moved) this.commit();
    if (d.kind === 'pan') this.persist();
    this.updateHover(sx, sy); this.emit();
  }
  pointerLeave() { if (!this.drag) { this.mouse = null; this.ghost = null; this.hover = null; this.emit(); } }
  wheel(sx: number, sy: number, deltaY: number) {
    const w = this.W(sx, sy), V = this.V;
    this.autoFit = false;
    V.s = Math.max(2, Math.min(3000, V.s * Math.exp(-deltaY * 0.0015)));
    V.ox = sx - w.x * V.s; V.oy = sy + w.y * V.s;
    this.persist(); this.emit();
  }
  async dblclick(sx: number, sy: number) {
    if (this.tool !== 'move') return;
    const h = this.hitTest(sx, sy, { labels: true });
    if (h && h.o.g?.k === 'P') {
      const v = await this.ui.ask('점 이름', '새 이름', h.o.name || '');
      if (v !== null && v.trim()) { h.o.name = v.trim(); this.commit(); }
    }
  }
  keyDown(e: KeyboardEvent) {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); this.redo(); return; }
    if (e.key === 'Escape') { if (this.pending.length) { this.pending = []; this.emit(); } else if (this.selected) this.select(null); else this.setTool('move'); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) { e.preventDefault(); this.removeObj(this.selected); }
  }

  /* ---------- 불러오기 ---------- */
  private afterLoad() { this.selected = null; this.pending = []; this.hover = null; this.scene.compute(); this.fit(); this.commit(); }
  loadExample(i: number) { this.scene.clear(); EXAMPLES[i].build(makeBuilder(this.scene)); this.afterLoad(); }
  loadTriangle(s: number[], ang: Partial<Record<'A' | 'B' | 'C', AngSpec>> = {}, lab?: string[]) {
    this.scene.clear(); makeBuilder(this.scene).triangle({ a: s[0], b: s[1], c: s[2], ang, lab }); this.afterLoad();
  }
  loadCyclic(r: CycRow) {
    const th = r.th * Math.PI / 180;
    const pA = { x: r.AB * Math.cos(th), y: r.AB * Math.sin(th) }, pC = { x: r.BC, y: 0 };
    const pD = G.ccOpp(pA, r.DA, pC, r.CD, { x: 0, y: 0 });
    if (!pD) { this.ui.toast('그릴 수 없습니다'); return; }
    this.scene.clear();
    const b = makeBuilder(this.scene);
    const B = b.pt('B', 0, 0), C = b.pt('C', pC.x, 0), A = b.pt('A', pA.x, pA.y), D = b.pt('D', pD.x, pD.y);
    b.seg(A, B, { label: 'auto' }); b.seg(B, C, { label: 'auto' }); b.seg(C, D, { label: 'auto' }); b.seg(D, A, { label: 'auto' });
    b.seg(A, C, { label: 'auto', dash: true });
    b.circle3(A, B, C, { color: '#555' });
    b.angle(A, B, C, { label: 'auto' }); b.angle(A, D, C, { label: 'auto' });
    this.afterLoad();
  }
  loadJSON(j: { scene?: { objs: Obj[] }; objs?: Obj[] }) { this.scene.load((j.scene || j) as { objs: Obj[] }); this.afterLoad(); }
  saveJSON() { return JSON.stringify({ scene: this.scene.toJSON(), grid: this.grid }, null, 1); }

  /* ---------- 내보내기 ---------- */
  exportSVG() { this.scene.compute(); return Render.exportSVG(this.scene, { s: this.V.s, grid: this.grid }); }
  pngBlob(scale = 3): Promise<Blob | null> {
    const ex = this.exportSVG(); if (!ex) return Promise.resolve(null);
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = Math.ceil(ex.w * scale); c.height = Math.ceil(ex.h * scale);
        const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => res(b), 'image/png');
      };
      img.onerror = rej;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ex.svg);
    });
  }
}

export const editor = new Editor();

// 개발 중 콘솔에서 확인용
if (import.meta.env.DEV) (window as unknown as { __editor: Editor }).__editor = editor;
