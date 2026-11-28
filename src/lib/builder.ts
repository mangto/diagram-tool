/* 그림 만들기 도우미 — 예시·생성기·풀이에서 공용 */
import * as G from './geom';
import * as Exact from './exact';
import type { Scene } from './scene';
import type { Style } from './types';

export interface DrawOpt { label?: string; dash?: boolean; color?: string; hidden?: boolean; w?: number; ticks?: number; arcs?: number; right?: boolean; mark?: boolean }
export type AngSpec = string | DrawOpt;
export interface TriangleOpt {
  a: number; b: number; c: number;
  names?: [string, string, string];
  lab?: string[];          // [BC, CA, AB] 라벨: 'auto' | 'none' | 직접 글자
  ticks?: number[];
  ang?: Partial<Record<'A' | 'B' | 'C', AngSpec>>;
}

function ls(opt: DrawOpt = {}): Style {
  const s: Style = {};
  if (opt.dash) s.dash = true; if (opt.color) s.color = opt.color; if (opt.hidden) s.hidden = true;
  if (opt.w) s.w = opt.w; if (opt.ticks) s.ticks = opt.ticks;
  if (opt.label) {
    if (opt.label === 'auto') s.labelMode = 'auto';
    else if (opt.label !== 'none') { s.labelMode = 'text'; s.text = opt.label; }
  }
  return s;
}

export function makeBuilder(scene: Scene) {
  const P = (id: string) => { const g = scene.get(id)?.g; return g && g.k === 'P' ? g : null; };
  const b = {
    pt: (name: string, x: number, y: number, opt?: DrawOpt) => scene.add({ type: 'point', name, data: { x, y }, style: ls(opt) }),
    seg: (p: string, q: string, opt?: DrawOpt) => scene.add({ type: 'segment', parents: [p, q], style: ls(opt) }),
    line: (p: string, q: string, opt?: DrawOpt) => scene.add({ type: 'line', parents: [p, q], style: ls(opt) }),
    ray: (p: string, q: string, opt?: DrawOpt) => scene.add({ type: 'ray', parents: [p, q], style: ls(opt) }),
    angle: (p: string, v: string, q: string, opt: DrawOpt = {}) => {
      const s = ls(opt);
      s.labelMode = opt.label === undefined || opt.label === 'none' ? 'none' : opt.label === 'auto' ? 'auto' : 'text';
      if (s.labelMode === 'text') s.text = opt.label;
      if (opt.arcs) s.arcs = opt.arcs; if (opt.right === false) s.right = false;
      return scene.add({ type: 'angle', parents: [p, v, q], style: s });
    },
    circle3: (p: string, q: string, r: string, opt?: DrawOpt) => scene.add({ type: 'circum', parents: [p, q, r], style: ls(opt) }),
    center3: (p: string, q: string, r: string, name: string, opt?: DrawOpt) => scene.add({ type: 'circumcenter', parents: [p, q, r], name, style: ls(opt) }),
    incircle: (p: string, q: string, r: string, opt?: DrawOpt) => scene.add({ type: 'incircle', parents: [p, q, r], style: ls(opt) }),
    incenter: (p: string, q: string, r: string, name: string, opt?: DrawOpt) => scene.add({ type: 'incenter', parents: [p, q, r], name, style: ls(opt) }),
    circleCP: (c: string, p: string, opt?: DrawOpt) => scene.add({ type: 'circleCP', parents: [c, p], style: ls(opt) }),
    circleCR: (c: string, r: number, opt?: DrawOpt) => scene.add({ type: 'circleCR', parents: [c], data: { r, expr: Exact.fmtInput(r) }, style: ls(opt) }),
    mid: (p: string, q: string, name: string, opt?: DrawOpt) => scene.add({ type: 'midpoint', parents: [p, q], name, style: ls(opt) }),
    /** 수선의 발 + 수선(선분) + 직각 표시 */
    foot: (p: string, l: string, name: string, opt: DrawOpt = {}) => {
      const h = scene.add({ type: 'foot', parents: [p, l], name });
      scene.add({ type: 'segment', parents: [p, h], style: ls(opt) });
      const hg = P(h);
      const ref = scene.get(l)!.parents.find(id => { const g = P(id); return g && hg && G.dist(g, hg) > 1e-9; });
      if (ref && opt.mark !== false) scene.add({ type: 'angle', parents: [p, h, ref], style: { labelMode: 'none' } });
      return h;
    },
    inter: (o1: string, o2: string, idx: number, name: string, opt?: DrawOpt) => scene.add({ type: 'intersect', parents: [o1, o2], data: { idx }, name, style: ls(opt) }),
    on: (o: string, t: number, name: string, opt?: DrawOpt) => scene.add({ type: 'pointOn', parents: [o], data: { t }, name, style: ls(opt) }),
    angleRay: (v: string, p: string, deg: number, opt?: DrawOpt) => scene.add({ type: 'angleRay', parents: [v, p], data: { deg }, style: ls(opt) }),
    angleBis: (p: string, v: string, q: string, opt?: DrawOpt) => scene.add({ type: 'angleBis', parents: [p, v, q], style: ls(opt) }),
    poly: (pts: string[], fo = 0.1) => scene.add({ type: 'polygon', parents: pts, style: { fill: '#000', fo } }),
    text: (x: number, y: number, text: string, opt?: DrawOpt) => scene.add({ type: 'text', data: { x, y, text }, style: ls(opt) }),
    /** 세 변 a=BC, b=CA, c=AB 로 삼각형 (B 원점, C 오른쪽, A 위) */
    triangle(o: TriangleOpt) {
      const T = G.tri(o.a, o.b, o.c), nm = o.names || ['A', 'B', 'C'];
      const A = b.pt(nm[0], T.A.x, T.A.y), B = b.pt(nm[1], 0, 0), C = b.pt(nm[2], o.a, 0);
      const lab = o.lab || ['auto', 'auto', 'auto'], tk = o.ticks || [0, 0, 0];
      const sBC = b.seg(B, C, { label: lab[0], ticks: tk[0] });
      const sCA = b.seg(C, A, { label: lab[1], ticks: tk[1] });
      const sAB = b.seg(A, B, { label: lab[2], ticks: tk[2] });
      const ang = o.ang || {};
      const ao = (x: AngSpec): DrawOpt => (typeof x === 'object' ? x : { label: x });
      if (ang.A) b.angle(B, A, C, ao(ang.A));
      if (ang.B) b.angle(A, B, C, ao(ang.B));
      if (ang.C) b.angle(A, C, B, ao(ang.C));
      return { A, B, C, sBC, sCA, sAB };
    },
  };
  return b;
}
export type Builder = ReturnType<typeof makeBuilder>;
