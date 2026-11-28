import { useState } from 'react';
import * as Exact from '../lib/exact';
import * as Solver from '../lib/solver';
import { editor } from '../editor/Editor';
import { Chips, M } from './common';
import type { SvInputs } from './SolverTab';

type Mode = 'as' | 'int' | 'ang' | 'cyc';
type Rows = { mode: 'as'; rows: Solver.ASRow[] } | { mode: 'int'; rows: Solver.IntRow[] } | { mode: 'ang'; rows: Solver.AngRow[] } | { mode: 'cyc'; rows: Solver.CycRow[] };
const LIM = 300;
const H = (x: number) => Exact.fmtH(x);
const isIntDeg = (d: number) => Math.abs(d - Math.round(d)) < 1e-6 && Exact.isSpecialDeg(d);
const AngCell = ({ deg, cos }: { deg: number; cos: number }) =>
  isIntDeg(deg) ? <>{Exact.deg(deg)}</> : <><span className="muted">cos</span> <M html={Exact.fmtH(cos)} /></>;
const frac = ([p, q]: [number, number]) => Exact.toHTML(q === 1 ? { type: 'int', n: p, v: p, cx: 0 } : { type: 'rat', p, q, v: p / q, cx: 1 })!;
const toObj = (keys: number[], on: number[]) => Object.fromEntries(keys.map(k => [String(k), on.includes(k)]));
const on = (o: Record<string, boolean>) => Object.keys(o).filter(k => o[k]);

export function GeneratorTab({ onFill }: { onFill: (v: SvInputs) => void }) {
  const [mode, setMode] = useState<Mode>('as');
  // 특수각 + 두 변
  const [asAngles, setAsAngles] = useState(toObj([15, 30, 45, 60, 75, 90, 105, 120, 135, 150], [60, 120]));
  const [asTypes, setAsTypes] = useState<Record<string, boolean>>({ int: true });
  const [asMax, setAsMax] = useState(12);
  const [asLevel, setAsLevel] = useState(2);
  const [asOpts, setAsOpts] = useState<Record<string, boolean>>({ primitive: true, noRight: true });
  // 세 변 정수
  const [intMax, setIntMax] = useState(20);
  const [intScope, setIntScope] = useState<'none' | 'all' | 'any'>('all');
  const [intD, setIntD] = useState(16);
  const [intOpts, setIntOpts] = useState<Record<string, boolean>>({ primitive: true, noIso: true });
  // 세 각 특수각
  const [angUnit, setAngUnit] = useState(15);
  const [angR, setAngR] = useState('2');
  const [angOpts, setAngOpts] = useState<Record<string, boolean>>({});
  // 내접 사각형
  const [cycAngles, setCycAngles] = useState(toObj([30, 45, 60, 90], [60]));
  const [cycTypes, setCycTypes] = useState<Record<string, boolean>>({ int: true });
  const [cycMax, setCycMax] = useState(10);
  const [cycLevel, setCycLevel] = useState(2);
  const [cycOpts, setCycOpts] = useState<Record<string, boolean>>({ primitive: true });

  const [res, setRes] = useState<Rows | null>(null);
  const [info, setInfo] = useState('');
  const [sel, setSel] = useState(-1);

  const run = (): Rows | null => {
    const t0 = performance.now();
    let out: Rows;
    if (mode === 'as') {
      if (!on(asTypes).length) { editor.ui.toast('변 후보를 하나 이상 고르세요'); return null; }
      out = { mode, rows: Solver.searchAS({ angles: on(asAngles).map(Number), types: asTypes, maxK: Math.min(40, asMax || 12), level: asLevel, ...asOpts }) };
    } else if (mode === 'int') {
      out = { mode, rows: Solver.searchInt({ maxN: Math.min(45, intMax || 20), cosScope: intScope, D: intD || 16, ...intOpts }) };
    } else if (mode === 'ang') {
      const R = Exact.parse(angR); if (!(R > 0)) { editor.ui.toast('R 을 확인하세요'); return null; }
      out = { mode, rows: Solver.searchAng({ unit: angUnit, R, ...angOpts }) };
    } else {
      if (!on(cycTypes).length) { editor.ui.toast('변 후보를 하나 이상 고르세요'); return null; }
      out = { mode, rows: Solver.searchCyc({ angles: on(cycAngles).map(Number), types: cycTypes, maxK: Math.min(25, cycMax || 10), level: cycLevel, ...cycOpts }) };
    }
    setRes(out); setSel(-1);
    setInfo(`${out.rows.length}개 찾음 (${Math.round(performance.now() - t0)}ms)`);
    return out;
  };

  const load = (r: Rows, i: number) => {
    setSel(i);
    const f = (x: number) => Exact.fmtInput(x);
    if (r.mode === 'cyc') { editor.loadCyclic(r.rows[i]); return; }
    if (r.mode === 'as') {
      const x = r.rows[i]; editor.loadTriangle(x.s, { C: 'auto' });
      onFill({ a: f(x.s[0]), b: f(x.s[1]), C: String(x.th) }); return;
    }
    if (r.mode === 'ang') {
      const x = r.rows[i]; editor.loadTriangle(x.s, { A: 'auto', B: 'auto', C: 'auto' });
      onFill({ a: f(x.s[0]), b: f(x.s[1]), c: f(x.s[2]) }); return;
    }
    const x = r.rows[i];
    const ang: Record<string, string> = {};
    x.ang.forEach((a, k) => { if (Math.abs(a - Math.round(a)) < 1e-7) ang['ABC'[k]] = 'auto'; });
    const mm = x.rel.length ? /^([ABC])=(\d)([ABC])$/.exec(x.rel[0]) : null;
    if (mm) { ang[mm[3]] = 'θ'; ang[mm[1]] = mm[2] + 'θ'; }
    editor.loadTriangle(x.s, ang);
    onFill({ a: f(x.s[0]), b: f(x.s[1]), c: f(x.s[2]) });
  };

  const switchMode = (m: Mode) => { setMode(m); setRes(null); setInfo(''); };
  const typeItems: [string, string][] = [['int', '정수 k'], ['r2', 'k√2'], ['r3', 'k√3']];

  return (
    <>
      <div className="seg">
        {([['as', '특수각 + 두 변'], ['int', '세 변 정수'], ['ang', '세 각 특수각'], ['cyc', '내접 사각형']] as [Mode, string][]).map(([m, t]) =>
          <button key={m} className={mode === m ? 'active' : ''} onClick={() => switchMode(m)}>{t}</button>)}
      </div>

      {mode === 'as' && <div className="genform">
        <p className="hint">∠C 를 특수각으로 두고, 두 변 <i>a</i> = BC, <i>b</i> = CA 를 후보에서 골라 나머지 변 <i>c</i> = AB 가 깔끔해지는 경우를 찾습니다. (코사인법칙)</p>
        <div className="field"><label>∠C</label><Chips items={Object.keys(asAngles).map(k => [k, k + '°'] as [string, string])} value={asAngles} onChange={setAsAngles} /></div>
        <div className="field"><label>변 후보</label><Chips items={typeItems} value={asTypes} onChange={setAsTypes} /></div>
        <div className="field"><label>k 최대</label><input type="number" min={1} max={40} value={asMax} onChange={e => setAsMax(+e.target.value)} /></div>
        <div className="field"><label><i>c</i> 조건</label><select value={asLevel} onChange={e => setAsLevel(+e.target.value)}>
          <option value={0}>정수만</option><option value={2}>k√m 꼴까지</option><option value={3}>p+q√m 꼴까지</option><option value={4}>√(p+q√m) 까지</option>
        </select></div>
        <div className="field"><label>추가 조건</label><Chips items={[['primitive', '닮음 중복 제거'], ['otherSpecial', '나머지 각도 특수각'], ['noIso', '이등변 제외'], ['noRight', '직각 제외']]} value={asOpts} onChange={setAsOpts} /></div>
      </div>}

      {mode === 'int' && <div className="genform">
        <p className="hint">세 변이 모두 정수인 삼각형 (<i>a</i> ≤ <i>b</i> ≤ <i>c</i>) 중 조건에 맞는 것을 찾습니다. cos 분모가 작을수록 계산이 깔끔합니다.</p>
        <div className="field"><label>최대 변</label><input type="number" min={3} max={45} value={intMax} onChange={e => setIntMax(+e.target.value)} /></div>
        <div className="field"><label>cos 조건</label><select value={intScope} onChange={e => setIntScope(e.target.value as 'none' | 'all' | 'any')}>
          <option value="none">상관없음</option><option value="all">모든 각의 cos 분모 ≤ D</option><option value="any">한 각 이상의 cos 분모 ≤ D</option>
        </select><span className="inl">D =</span><input type="number" min={1} max={200} value={intD} onChange={e => setIntD(+e.target.value)} /></div>
        <div className="field"><label>추가 조건</label><Chips items={[['special', '60°·90°·120° 포함'], ['ratio', '한 각 = 다른 각×2 (×3)'], ['heron', '넓이 정수'], ['Rrat', 'R 유리수'], ['rInt', 'r 정수'], ['primitive', '서로소만'], ['noIso', '이등변 제외'], ['noRight', '직각 제외']]} value={intOpts} onChange={setIntOpts} /></div>
      </div>}

      {mode === 'ang' && <div className="genform">
        <p className="hint">세 각이 모두 단위각의 배수인 삼각형. 사인법칙 <i>a</i> = 2<i>R</i> sin <i>A</i> 로 변의 길이를 구합니다.</p>
        <div className="field"><label>단위각</label><select value={angUnit} onChange={e => setAngUnit(+e.target.value)}>
          <option value={15}>15° (15, 30, 45, …)</option><option value={18}>18° (36°, 72° — 정오각형)</option><option value={22.5}>22.5° (45°, 67.5° …)</option><option value={30}>30°</option>
        </select></div>
        <div className="field"><label>외접원 <i>R</i></label><input type="text" value={angR} onChange={e => setAngR(e.target.value)} /></div>
        <div className="field"><label>추가 조건</label><Chips items={[['noRight', '직각 제외'], ['noIso', '이등변 제외']]} value={angOpts} onChange={setAngOpts} /></div>
      </div>}

      {mode === 'cyc' && <div className="genform">
        <p className="hint">원에 내접하는 사각형 ABCD: ∠B = θ, ∠D = 180° − θ 일 때, 두 삼각형 ABC, ADC 의 대각선 AC 가 같아지는 깔끔한 네 변을 찾습니다.</p>
        <div className="field"><label>∠B</label><Chips items={Object.keys(cycAngles).map(k => [k, `${k}° / ${180 - +k}°`] as [string, string])} value={cycAngles} onChange={setCycAngles} /></div>
        <div className="field"><label>변 후보</label><Chips items={typeItems} value={cycTypes} onChange={setCycTypes} /></div>
        <div className="field"><label>k 최대</label><input type="number" min={1} max={25} value={cycMax} onChange={e => setCycMax(+e.target.value)} /></div>
        <div className="field"><label>AC 조건</label><select value={cycLevel} onChange={e => setCycLevel(+e.target.value)}>
          <option value={0}>정수만</option><option value={2}>k√m 꼴까지</option><option value={3}>p+q√m 꼴까지</option>
        </select></div>
        <div className="field"><label>추가 조건</label><Chips items={[['primitive', '닮음 중복 제거'], ['bdClean', 'BD 도 깔끔']]} value={cycOpts} onChange={setCycOpts} /></div>
      </div>}

      <div className="gen-actions">
        <button className="primary" onClick={run}>찾기</button>
        <button onClick={() => {
          const r = res && res.rows.length ? res : run();
          if (!r || !r.rows.length) return;
          const i = Math.floor(Math.random() * Math.min(r.rows.length, LIM));
          load(r, i);
          setTimeout(() => document.querySelector(`.results tr[data-i="${i}"]`)?.scrollIntoView({ block: 'center' }), 50);
        }}>무작위로 하나 그리기</button>
        <span className="muted">{info}</span>
      </div>
      <div className="results"><ResultTable res={res} sel={sel} onPick={i => res && load(res, i)} /></div>
    </>
  );
}

function ResultTable({ res, sel, onPick }: { res: Rows | null; sel: number; onPick: (i: number) => void }) {
  if (!res) return null;
  if (!res.rows.length) return <p className="empty">조건에 맞는 경우가 없습니다. 조건을 완화해 보세요.</p>;
  const tr = (i: number, cells: React.ReactNode) => <tr key={i} data-i={i} className={'row' + (i === sel ? ' on' : '')} onClick={() => onPick(i)}>{cells}</tr>;
  let head: React.ReactNode, body: React.ReactNode[];
  if (res.mode === 'as') {
    head = <><th>∠C</th><th><i>a</i></th><th><i>b</i></th><th><i>c</i></th><th>∠A</th><th>∠B</th><th><i>S</i></th><th><i>R</i></th></>;
    body = res.rows.slice(0, LIM).map((r, i) => {
      const D = Solver.derive(r.s)!;
      return tr(i, <><td>{r.th}°</td><td><M html={H(r.s[0])} /></td><td><M html={H(r.s[1])} /></td><td><b><M html={H(r.s[2])} /></b></td>
        <td><AngCell deg={D.ang[0]} cos={D.cos[0]} /></td><td><AngCell deg={D.ang[1]} cos={D.cos[1]} /></td><td><M html={H(D.S)} /></td><td><M html={H(D.R)} /></td></>);
    });
  } else if (res.mode === 'int') {
    head = <><th><i>a</i></th><th><i>b</i></th><th><i>c</i></th><th>cos<i>A</i></th><th>cos<i>B</i></th><th>cos<i>C</i></th><th><i>S</i></th><th><i>R</i></th><th><i>r</i></th><th>특징</th></>;
    body = res.rows.slice(0, LIM).map((r, i) => {
      const D = Solver.derive(r.s)!;
      const tags: string[] = [];
      r.ang.forEach((a, k) => { if (Math.abs(a - Math.round(a)) < 1e-7) tags.push('ABC'[k] + '=' + Math.round(a) + '°'); });
      tags.push(...r.rel);
      return tr(i, <><td>{r.s[0]}</td><td>{r.s[1]}</td><td>{r.s[2]}</td>{r.cosF.map((c, k) => <td key={k}><M html={frac(c)} /></td>)}
        <td><M html={H(D.S)} /></td><td><M html={H(D.R)} /></td><td><M html={H(D.r)} /></td><td>{tags.map(t => <span className="tag" key={t}>{t}</span>)}</td></>);
    });
  } else if (res.mode === 'ang') {
    head = <><th>∠A</th><th>∠B</th><th>∠C</th><th><i>a</i></th><th><i>b</i></th><th><i>c</i></th><th><i>S</i></th><th><i>r</i></th></>;
    body = res.rows.slice(0, LIM).map((r, i) => {
      const D = Solver.derive(r.s)!;
      return tr(i, <>{r.ang.map((a, k) => <td key={k}>{Exact.deg(a)}</td>)}{r.s.map((x, k) => <td key={'s' + k}><M html={H(x)} /></td>)}<td><M html={H(D.S)} /></td><td><M html={H(D.r)} /></td></>);
    });
  } else {
    head = <><th>∠B</th><th>AB</th><th>BC</th><th>CD</th><th>DA</th><th>AC</th><th>BD</th><th><i>R</i></th></>;
    body = res.rows.slice(0, LIM).map((r, i) => tr(i, <><td>{r.th}°</td>{[r.AB, r.BC, r.CD, r.DA].map((x, k) => <td key={k}><M html={H(x)} /></td>)}
      <td><b><M html={H(r.AC)} /></b></td><td><M html={H(r.BD)} /></td><td><M html={H(r.R)} /></td></>));
  }
  return <>
    <table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>
    {res.rows.length > LIM && <div className="more">상위 {LIM}개만 표시 (전체 {res.rows.length}개) — 조건을 좁혀 보세요</div>}
  </>;
}
