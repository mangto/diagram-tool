import { useMemo, useState } from 'react';
import * as Exact from '../lib/exact';
import * as Solver from '../lib/solver';
import { editor } from '../editor/Editor';
import { M, rh } from './common';

export const SV_KEYS = ['a', 'b', 'c', 'A', 'B', 'C', 'R'] as const;
export type SvKey = typeof SV_KEYS[number];
export type SvInputs = Partial<Record<SvKey, string>>;

const H = (x: number) => Exact.fmtH(x);
const PLACE: Record<SvKey, string> = { a: 'BC', b: 'CA', c: 'AB', A: '°', B: '°', C: '°', R: '외접원 (선택)' };

/** 풀이 탭 — inputs 는 App 이 들고 있어서 생성기에서 채워 넣을 수 있음 */
export function SolverTab({ inputs, setInputs, solved, setSolved }: {
  inputs: SvInputs; setInputs: (v: SvInputs) => void; solved: SvInputs | null; setSolved: (v: SvInputs) => void;
}) {
  const [allLabels, setAllLabels] = useState(true);
  const bad = (k: SvKey) => { const v = (inputs[k] || '').trim(); if (!v) return false; const n = Exact.parse(v); return !isFinite(n) || n <= 0; };
  const result = useMemo(() => {
    if (!solved) return null;
    const inp = Object.fromEntries(SV_KEYS.map(k => [k, (solved[k] || '').trim() ? Exact.parse(solved[k]!) : NaN])) as unknown as Solver.SolveInput;
    if (SV_KEYS.some(k => (solved[k] || '').trim() && !(inp[k] > 0))) return { inp, res: { error: '입력값을 확인하세요.' } as Solver.SolveResult };
    return { inp, res: Solver.solve(inp) };
  }, [solved]);

  const draw = (D: Solver.Derived) => {
    if (!result) return;
    const inp = result.inp;
    const ang: Record<string, string> = {};
    (['A', 'B', 'C'] as const).forEach(k => { if (isFinite(inp[k])) ang[k] = 'auto'; });
    const lab = (['a', 'b', 'c'] as const).map(k => (allLabels || isFinite(inp[k]) ? 'auto' : 'none'));
    editor.loadTriangle(D.s, ang, lab);
  };

  return (
    <>
      <p className="hint">세 개 이상 입력하면 사인·코사인법칙으로 나머지를 구합니다. √, 분수 입력 가능: <code>2√3</code>, <code>3/2</code>, <code>√(13+4√3)</code>, <code>2sqrt3</code><br /><i>a</i> = BC, <i>b</i> = CA, <i>c</i> = AB (각 꼭짓점의 대변)</p>
      <div className="solve-grid">
        {SV_KEYS.map(k => (
          <div key={k} className={'sv-cell' + (k === 'R' ? ' wide' : '')}>
            <label><i>{k}</i></label>
            <input className={bad(k) ? 'bad' : ''} placeholder={PLACE[k]} value={inputs[k] || ''}
              onChange={e => setInputs({ ...inputs, [k]: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') setSolved({ ...inputs }); }} />
          </div>
        ))}
      </div>
      <div className="gen-actions">
        <button className="primary" onClick={() => setSolved({ ...inputs })}>풀기</button>
        <button onClick={() => { setInputs({}); setSolved({}); }}>지우기</button>
        <label className="ck"><input type="checkbox" checked={allLabels} onChange={e => setAllLabels(e.target.checked)} /> 그릴 때 모든 변 길이 표시</label>
      </div>
      {result && <SolveOut res={result.res} onDraw={draw} />}
    </>
  );
}

function SolveOut({ res, onDraw }: { res: Solver.SolveResult; onDraw: (D: Solver.Derived) => void }) {
  if (res.error !== undefined) {
    const empty = res.error.startsWith('정보가 부족');
    return <>
      {!empty && <div className="err">{res.error}</div>}
      {res.steps && <div className="steps"><M html={res.steps.map(rh).join('<br>')} /></div>}
    </>;
  }
  return <>
    {res.notes.length > 0 && <div className="notes">{res.notes.map((n, i) => <div key={i}>{n}</div>)}</div>}
    {res.steps.length > 0 && <div className="steps"><M html={res.steps.map(rh).join('<br>')} /></div>}
    {res.sols.map((D, i) => (
      <div className="sol" key={i}>
        <h4>{res.sols.length > 1 ? `해 ${i + 1}` : '결과'}<button onClick={() => onDraw(D)}>이 삼각형 그리기</button></h4>
        <table><tbody>
          {(['a = BC', 'b = CA', 'c = AB'] as const).map((lab, k) => <tr key={lab}><td><i>{lab[0]}</i>{lab.slice(1)}</td><td><M html={H(D.s[k])} /></td><td className="dec">≈{Exact.dec(D.s[k])}</td></tr>)}
          {[0, 1, 2].map(k => <tr key={'a' + k}><td>∠<i>{'ABC'[k]}</i></td><td>{Exact.deg(D.ang[k])}</td><td className="dec">cos <M html={H(D.cos[k])} /> · sin <M html={H(D.sin[k])} /></td></tr>)}
          <tr><td>넓이 <i>S</i></td><td><M html={H(D.S)} /></td><td className="dec">≈{Exact.dec(D.S)}</td></tr>
          <tr><td>외접원 <i>R</i></td><td><M html={H(D.R)} /></td><td className="dec">≈{Exact.dec(D.R)}</td></tr>
          <tr><td>내접원 <i>r</i></td><td><M html={H(D.r)} /></td><td className="dec">≈{Exact.dec(D.r)}</td></tr>
          <tr><td>높이 <i>h</i></td><td colSpan={2}><M html={D.h.map(H).join(', ')} /></td></tr>
          <tr><td>중선 <i>m</i></td><td colSpan={2}><M html={D.m.map(H).join(', ')} /></td></tr>
          <tr><td>각이등분선 <i>t</i></td><td colSpan={2}><M html={D.t.map(H).join(', ')} /></td></tr>
        </tbody></table>
      </div>
    ))}
  </>;
}
