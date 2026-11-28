export type Pt = { x: number; y: number };

export type LineKind = 'seg' | 'line' | 'ray';

export type Geo =
  | { k: 'P'; x: number; y: number }
  | { k: 'L'; a: Pt; b: Pt; sub: LineKind }
  | { k: 'C'; c: Pt; r: number }
  | { k: 'A'; p: Pt; v: Pt; q: Pt; deg: number }
  | { k: 'G'; pts: Pt[] }
  | { k: 'T'; x: number; y: number };

export type GeoP = Extract<Geo, { k: 'P' }>;
export type GeoL = Extract<Geo, { k: 'L' }>;
export type GeoC = Extract<Geo, { k: 'C' }>;

export type ObjType =
  | 'point' | 'pointOn' | 'midpoint' | 'intersect' | 'foot' | 'circumcenter' | 'incenter'
  | 'segment' | 'line' | 'ray' | 'perp' | 'parallel' | 'perpBis' | 'angleBis' | 'angleRay'
  | 'circleCP' | 'circleCR' | 'compass' | 'circum' | 'incircle'
  | 'angle' | 'polygon' | 'text';

export interface Style {
  color?: string;
  w?: number;
  dash?: boolean;
  hidden?: boolean;
  labelMode?: 'none' | 'auto' | 'text';
  text?: string;
  ticks?: number;
  arcs?: number;
  r?: number;
  right?: boolean;
  fill?: string | boolean;
  fo?: number;
  fs?: number;
  showLabel?: boolean;
  pr?: number;
  lo?: { dx?: number; dy?: number; u?: number; v?: number };
}

export interface ObjData {
  x?: number; y?: number; xe?: string; ye?: string;
  t?: number; idx?: number; r?: number; expr?: string; deg?: number; text?: string;
}

export interface Obj {
  id: string;
  type: ObjType;
  name?: string;
  parents: string[];
  data: ObjData;
  style: Style;
  g?: Geo | null;
}
