/* 작도 객체 모델 — 부모가 움직이면 자식이 다시 계산됨 */
import * as G from './geom';
import type { Geo, GeoL, GeoP, Obj } from './types';

export function computeObj(o: Obj, map: Map<string, Obj>): Geo | null {
  const g = (id: string) => map.get(id)?.g ?? null;
  const P = (id: string): GeoP | null => { const x = g(id); return x && x.k === 'P' ? x : null; };
  const L = (id: string): GeoL | null => { const x = g(id); return x && x.k === 'L' ? x : null; };
  const pt = (p?: { x: number; y: number } | null): Geo | null => (p ? { k: 'P', x: p.x, y: p.y } : null);
  const pr = o.parents, d = o.data;
  switch (o.type) {
    case 'point': return { k: 'P', x: d.x!, y: d.y! };
    case 'pointOn': {
      const q = g(pr[0]); if (!q) return null;
      if (q.k === 'L') return pt(G.add(q.a, G.mul(G.sub(q.b, q.a), d.t!)));
      if (q.k === 'C') return pt({ x: q.c.x + q.r * Math.cos(d.t!), y: q.c.y + q.r * Math.sin(d.t!) });
      return null;
    }
    case 'midpoint': { const a = P(pr[0]), b = P(pr[1]); return a && b ? pt(G.mid(a, b)) : null; }
    case 'intersect': return pt(G.intersect(g(pr[0]), g(pr[1]))[d.idx || 0]);
    case 'foot': { const p = P(pr[0]), l = L(pr[1]); return p && l ? pt(G.foot(p, l.a, l.b)) : null; }
    case 'circumcenter': case 'incenter': {
      const a = P(pr[0]), b = P(pr[1]), c = P(pr[2]); if (!a || !b || !c) return null;
      const cc = o.type === 'circumcenter' ? G.circumcircle(a, b, c) : G.incircle(a, b, c);
      return cc ? pt(cc.c) : null;
    }
    case 'segment': case 'line': case 'ray': {
      const a = P(pr[0]), b = P(pr[1]);
      if (!a || !b || G.dist(a, b) < 1e-12) return null;
      return { k: 'L', a: G.xy(a), b: G.xy(b), sub: o.type === 'segment' ? 'seg' : o.type };
    }
    case 'perp': case 'parallel': {
      const l = L(pr[0]), p = P(pr[1]); if (!l || !p) return null;
      let dir = G.unit(G.sub(l.b, l.a)); if (!dir) return null;
      if (o.type === 'perp') dir = G.perp(dir);
      return { k: 'L', a: G.xy(p), b: G.add(p, dir), sub: 'line' };
    }
    case 'perpBis': {
      const a = P(pr[0]), b = P(pr[1]); if (!a || !b || G.dist(a, b) < 1e-12) return null;
      const m = G.mid(a, b); return { k: 'L', a: m, b: G.add(m, G.perp(G.sub(b, a))), sub: 'line' };
    }
    case 'angleBis': {
      const p = P(pr[0]), v = P(pr[1]), q = P(pr[2]); if (!p || !v || !q) return null;
      const u = G.unit(G.sub(p, v)), w = G.unit(G.sub(q, v)); if (!u || !w) return null;
      let dir = G.add(u, w); if (G.len(dir) < 1e-9) dir = G.perp(u);
      return { k: 'L', a: G.xy(v), b: G.add(v, G.unit(dir)!), sub: 'ray' };
    }
    case 'angleRay': {
      const v = P(pr[0]), p = P(pr[1]); if (!v || !p) return null;
      const u = G.unit(G.sub(p, v)); if (!u) return null;
      return { k: 'L', a: G.xy(v), b: G.add(v, G.rot(u, d.deg! * Math.PI / 180)), sub: 'ray' };
    }
    case 'circleCP': { const c = P(pr[0]), p = P(pr[1]); return c && p ? { k: 'C', c: G.xy(c), r: G.dist(c, p) } : null; }
    case 'circleCR': { const c = P(pr[0]); return c && d.r! > 0 ? { k: 'C', c: G.xy(c), r: d.r! } : null; }
    case 'compass': { const a = P(pr[0]), b = P(pr[1]), c = P(pr[2]); return a && b && c ? { k: 'C', c: G.xy(c), r: G.dist(a, b) } : null; }
    case 'circum': case 'incircle': {
      const a = P(pr[0]), b = P(pr[1]), c = P(pr[2]); if (!a || !b || !c) return null;
      const cc = o.type === 'circum' ? G.circumcircle(a, b, c) : G.incircle(a, b, c);
      return cc ? { k: 'C', c: cc.c, r: cc.r } : null;
    }
    case 'angle': {
      const p = P(pr[0]), v = P(pr[1]), q = P(pr[2]); if (!p || !v || !q) return null;
      return { k: 'A', p: G.xy(p), v: G.xy(v), q: G.xy(q), deg: G.angleDeg(p, v, q) };
    }
    case 'polygon': { const pts = pr.map(P); if (pts.some(x => !x)) return null; return { k: 'G', pts: pts.map(p => G.xy(p!)) }; }
    case 'text': return { k: 'T', x: d.x!, y: d.y! };
  }
  return null;
}

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
export type NewObj = Omit<Obj, 'id' | 'parents' | 'data' | 'style'> & Partial<Pick<Obj, 'id' | 'parents' | 'data' | 'style'>>;

export class Scene {
  objs: Obj[] = [];
  map = new Map<string, Obj>();
  nid = 1;
  clear() { this.objs = []; this.map.clear(); this.nid = 1; }
  add(n: NewObj): string {
    const o: Obj = { ...n, id: n.id || 'o' + this.nid++, parents: n.parents || [], data: n.data || {}, style: n.style || {} };
    this.objs.push(o); this.map.set(o.id, o);
    o.g = computeObj(o, this.map);
    return o.id;
  }
  get(id: string | null | undefined) { return id ? this.map.get(id) : undefined; }
  compute() { for (const o of this.objs) o.g = computeObj(o, this.map); }
  dependents(id: string) {
    const set = new Set([id]);
    for (const o of this.objs) if (o.parents.some(p => set.has(p))) set.add(o.id);
    return set;
  }
  remove(id: string) {
    const set = this.dependents(id);
    this.objs = this.objs.filter(o => !set.has(o.id));
    for (const k of set) this.map.delete(k);
    return set;
  }
  names() { return new Set(this.objs.filter(o => o.name).map(o => o.name!)); }
  nextName(pref?: string) {
    const used = this.names();
    if (pref && !used.has(pref)) return pref;
    for (const ch of 'ABCDEFGHJKLMNPQRSTUVWXYZ') if (!used.has(ch)) return ch;
    for (let i = 1; i < 100; i++) for (const ch of 'PQRABCDE') {
      const n = ch + String(i).split('').map(c => SUBS[+c]).join('');
      if (!used.has(n)) return n;
    }
    return '?';
  }
  /** 자유점 조상들 (도형 전체 평행이동용) */
  freeAncestors(id: string): Obj[] {
    const out = new Map<string, Obj>(), seen = new Set<string>();
    const walk = (i: string) => {
      if (seen.has(i)) return; seen.add(i);
      const o = this.get(i); if (!o) return;
      if (o.type === 'point') out.set(o.id, o);
      o.parents.forEach(walk);
    };
    walk(id);
    return [...out.values()];
  }
  toJSON() { return { v: 1, objs: this.objs.map(({ g, ...o }) => o) }; }
  load(json: { objs?: Obj[] }) {
    this.clear();
    let maxId = 0;
    for (const o of json.objs || []) {
      const c = JSON.parse(JSON.stringify(o)) as Obj;
      this.add(c);
      const m = /^o(\d+)$/.exec(c.id); if (m) maxId = Math.max(maxId, +m[1]);
    }
    this.nid = maxId + 1;
  }
}
