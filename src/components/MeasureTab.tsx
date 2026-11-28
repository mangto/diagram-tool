import { useState } from 'react';
import * as Exact from '../lib/exact';
import * as G from '../lib/geom';
import { M, useEditor } from './common';
import { TYPE_NAMES, displayName } from './PropsPanel';

export function MeasureTab() {
  const ed = useEditor();
  const [pairs, setPairs] = useState(false);
  const [pt, setPt] = useState({ name: '', x: '', y: '' });
  const sc = ed.scene, get = (id: string) => sc.get(id);
  const Row = ({ id, name, val, dec }: { id?: string; name: string; val: string; dec: string }) => (
    <tr onClick={() => id && ed.select(id)}><td className="nm">{name}</td><td><M html={val} /></td><td className="dec"><M html={dec} /></td></tr>
  );
  const segs = sc.objs.filter(o => o.type === 'segment' && o.g?.k === 'L');
  const angs = sc.objs.filter(o => o.type === 'angle' && o.g?.k === 'A');
  const circs = sc.objs.filter(o => o.g?.k === 'C');
  const polys = sc.objs.filter(o => o.type === 'polygon' && o.g?.k === 'G');
  const pts = sc.objs.filter(o => o.g?.k === 'P' && o.name && !o.style.hidden);
  const hidden = sc.objs.filter(o => o.style.hidden);

  const addPoint = () => {
    const x = Exact.parse(pt.x), y = Exact.parse(pt.y);
    if (!isFinite(x) || !isFinite(y)) { ed.ui.toast('좌표를 확인하세요 (예: 2√3, 3/2)'); return; }
    ed.addPointAt(pt.name.trim(), x, y, pt.x, pt.y);
    setPt({ name: '', x: '', y: '' });
  };

  return (
    <>
      <div className="addpt">
        <b>좌표로 점 추가</b>
        <div className="row">
          <input className="nm-in" placeholder="이름" value={pt.name} onChange={e => setPt({ ...pt, name: e.target.value })} />
          <span>(</span><input placeholder="x (예: 2√3)" value={pt.x} onChange={e => setPt({ ...pt, x: e.target.value })} onKeyDown={e => e.key === 'Enter' && addPoint()} />
          <span>,</span><input placeholder="y" value={pt.y} onChange={e => setPt({ ...pt, y: e.target.value })} onKeyDown={e => e.key === 'Enter' && addPoint()} />
          <span>)</span><button onClick={addPoint}>추가</button>
        </div>
      </div>
      <label className="ck"><input type="checkbox" checked={pairs} onChange={e => setPairs(e.target.checked)} /> 모든 점 사이 거리 보기</label>

      {!segs.length && !angs.length && !circs.length && !polys.length && <p className="empty">도형을 그리면 길이와 각이 여기 표시됩니다.</p>}
      {segs.length > 0 && <><h4>선분의 길이</h4><table className="mt"><tbody>
        {segs.map(o => { const g = o.g as Extract<typeof o.g, { k: 'L' }>; const L = G.dist(g!.a, g!.b); return <Row key={o.id} id={o.id} name={displayName(o, get)} val={Exact.fmtH(L)} dec={'≈' + Exact.dec(L)} />; })}
      </tbody></table></>}
      {angs.length > 0 && <><h4>각 (cos 값)</h4><table className="mt"><tbody>
        {angs.map(o => { const g = o.g as Extract<typeof o.g, { k: 'A' }>; return <Row key={o.id} id={o.id} name={displayName(o, get)} val={Exact.deg(g!.deg)} dec={'cos = ' + Exact.fmtH(Math.cos(g!.deg * Math.PI / 180))} />; })}
      </tbody></table></>}
      {circs.length > 0 && <><h4>원의 반지름</h4><table className="mt"><tbody>
        {circs.map(o => { const g = o.g as Extract<typeof o.g, { k: 'C' }>; return <Row key={o.id} id={o.id} name={TYPE_NAMES[o.type]} val={Exact.fmtH(g!.r)} dec={'≈' + Exact.dec(g!.r)} />; })}
      </tbody></table></>}
      {polys.length > 0 && <><h4>넓이</h4><table className="mt"><tbody>
        {polys.map(o => { const g = o.g as Extract<typeof o.g, { k: 'G' }>; const A = G.polyArea(g!.pts); return <Row key={o.id} id={o.id} name={displayName(o, get)} val={Exact.fmtH(A)} dec={'≈' + Exact.dec(A)} />; })}
      </tbody></table></>}
      {pairs && pts.length > 1 && <><h4>모든 점 사이 거리</h4><table className="mt"><tbody>
        {pts.flatMap((p, i) => pts.slice(i + 1).map(q => {
          const L = G.dist(p.g as { x: number; y: number }, q.g as { x: number; y: number });
          return <Row key={p.id + q.id} name={p.name! + q.name!} val={Exact.fmtH(L)} dec={'≈' + Exact.dec(L)} />;
        }))}
      </tbody></table></>}
      {hidden.length > 0 && <>
        <h4>숨긴 대상 {hidden.length}개</h4>
        <button onClick={() => ed.update(() => hidden.forEach(o => { delete o.style.hidden; }), true)}>모두 다시 보이기</button>
      </>}
    </>
  );
}
