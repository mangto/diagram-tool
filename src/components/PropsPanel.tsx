import type { ReactNode } from 'react';
import * as Exact from '../lib/exact';
import * as G from '../lib/geom';
import type { Obj, ObjType, Style } from '../lib/types';
import { M, useEditor } from './common';

export const TYPE_NAMES: Record<ObjType, string> = {
  point: '점', pointOn: '선/원 위의 점', midpoint: '중점', intersect: '교점', foot: '수선의 발', circumcenter: '외심', incenter: '내심',
  segment: '선분', line: '직선', ray: '반직선', perp: '수선', parallel: '평행선', perpBis: '수직이등분선', angleBis: '각의 이등분선', angleRay: '각 작도 반직선',
  circleCP: '원', circleCR: '원 (반지름 지정)', compass: '원 (컴퍼스)', circum: '외접원', incircle: '내접원', angle: '각 표시', polygon: '다각형', text: '글자',
};

export function displayName(o: Obj, get: (id: string) => Obj | undefined): string {
  const nm = (id: string) => get(id)?.name || '·';
  if (o.name) return o.name;
  if (o.type === 'segment' || o.type === 'line' || o.type === 'ray') return nm(o.parents[0]) + nm(o.parents[1]);
  if (o.type === 'angle') return '∠' + o.parents.map(nm).join('');
  if (o.type === 'polygon') return o.parents.map(nm).join('');
  return '';
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="pr"><span>{label}</span>{children}</div>;

function Select<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <select value={String(value)} onChange={e => { const o = options.find(([v]) => String(v) === e.target.value); if (o) onChange(o[0]); }}>
      {options.map(([v, t]) => <option key={String(v)} value={String(v)}>{t}</option>)}
    </select>
  );
}

/** 수식 입력칸: 2√3 같은 값을 받아서 숫자로 반영 */
function ExprInput({ text, onText }: { text: string; onText: (raw: string, n: number) => void }) {
  const ed = useEditor();
  const n = Exact.parse(text);
  return <input className={isFinite(n) ? '' : 'bad'} value={text} onChange={e => onText(e.target.value, Exact.parse(e.target.value))} onBlur={() => ed.commit()} />;
}

/** 여러 개 선택했을 때: 공통 속성만 한꺼번에 */
function MultiPanel() {
  const ed = useEditor();
  const objs = ed.sel.map(id => ed.scene.get(id)).filter((x): x is Obj => !!x);
  const setAll = <K extends keyof Style>(k: K, v: Style[K], filter: (o: Obj) => boolean = () => true) =>
    ed.update(() => { for (const o of objs) if (filter(o)) o.style[k] = v; }, true);
  const lines = (o: Obj) => o.g?.k === 'L' || o.g?.k === 'C';
  const pts = objs.filter(o => o.g?.k === 'P').length, ln = objs.filter(lines).length;
  return (
    <div className="props">
      <div className="ph">
        <span>여러 개 선택<b>{objs.length}개</b></span>
        <button onClick={() => ed.selectMany([])} title="선택 해제">×</button>
      </div>
      <div className="info">점 {pts}개 · 선/원 {ln}개 · 기타 {objs.length - pts - ln}개<br /><span className="muted">끌면 함께 이동 · 회전 도구로 선택한 것만 회전</span></div>
      <Row label="색"><Select value={'' as string} options={[['', '바꾸기…'], ['#111', '검정'], ['#777', '회색'], ['#bbb', '연회색'], ['#1f5fd6', '파랑'], ['#d33', '빨강']]} onChange={v => { if (v) setAll('color', v); }} /></Row>
      {ln > 0 && <Row label="선">
        <Select value={0 as number} options={[[0, '굵기…'], [1, '얇게'], [1.5, '보통'], [2.2, '굵게']]} onChange={v => { if (v) setAll('w', v, lines); }} />
        <button onClick={() => setAll('dash', true, lines)}>점선</button>
        <button onClick={() => setAll('dash', false, lines)}>실선</button>
      </Row>}
      {pts > 0 && <Row label="점 이름">
        <button onClick={() => setAll('showLabel', true, o => o.g?.k === 'P')}>보이기</button>
        <button onClick={() => setAll('showLabel', false, o => o.g?.k === 'P')}>숨기기</button>
      </Row>}
      {objs.some(o => o.style.lo) && <Row label="라벨"><button onClick={() => setAll('lo', undefined)}>자동 위치로</button></Row>}
      <div className="btns">
        <button onClick={() => { ed.update(() => { for (const o of objs) o.style.hidden = true; ed.sel = []; }, true); ed.ui.toast('숨김: 측정 탭에서 다시 보이게 할 수 있습니다'); }}>숨기기</button>
        <button className="danger" onClick={() => ed.removeSelected()}>모두 삭제</button>
      </div>
    </div>
  );
}

export function PropsPanel() {
  const ed = useEditor();
  if (ed.sel.length > 1) return <MultiPanel />;
  const o = ed.scene.get(ed.selected);
  if (!o) return null;
  const g = o.g, s = o.style;
  const set = <K extends keyof Style>(k: K, v: Style[K], commit = true) => ed.update(() => { o.style[k] = v; }, commit);
  const textField = (k: 'text', placeholder: string) => (
    <input value={s[k] || ''} placeholder={placeholder}
      onChange={e => ed.update(() => { o.style.text = e.target.value; if (e.target.value) o.style.labelMode = 'text'; })}
      onBlur={() => ed.commit()} />
  );

  return (
    <div className="props">
      <div className="ph">
        <span>{TYPE_NAMES[o.type]}<b>{displayName(o, id => ed.scene.get(id))}</b></span>
        <button onClick={() => ed.select(null)} title="닫기">×</button>
      </div>
      {!g && <div className="info">현재 위치에서 정의되지 않습니다 (교점 없음 등).</div>}

      {g?.k === 'P' && <>
        <Row label="이름">
          <input value={o.name || ''} onChange={e => ed.update(() => { o.name = e.target.value; })} onBlur={() => ed.commit()} />
          <label className="ck"><input type="checkbox" checked={s.showLabel !== false} onChange={e => set('showLabel', e.target.checked)} />표시</label>
        </Row>
        {o.type === 'point' && <Row label="좌표">
          <ExprInput text={o.data.xe ?? Exact.fmtInput(o.data.x!)} onText={(raw, n) => ed.update(() => { o.data.xe = raw; if (isFinite(n)) o.data.x = n; })} />
          <ExprInput text={o.data.ye ?? Exact.fmtInput(o.data.y!)} onText={(raw, n) => ed.update(() => { o.data.ye = raw; if (isFinite(n)) o.data.y = n; })} />
        </Row>}
        <div className="info">(<M html={Exact.fmtH(g.x)} />, <M html={Exact.fmtH(g.y)} />)</div>
      </>}

      {o.type === 'segment' && g?.k === 'L' && <>
        <div className="info">길이 = <M html={Exact.fmtH(G.dist(g.a, g.b))} /> <span className="muted">(≈{Exact.dec(G.dist(g.a, g.b))})</span></div>
        <Row label="길이 표시"><Select value={s.labelMode || 'none'} options={[['none', '없음'], ['auto', '실제 길이'], ['text', '직접 입력']]} onChange={v => set('labelMode', v)} /></Row>
        <Row label="표시 글자">{textField('text', '예: 3, x, 2a, \\frac{3}{2}')}</Row>
        <Row label="같은 길이"><Select value={s.ticks || 0} options={[[0, '없음'], [1, '| 1개'], [2, '|| 2개'], [3, '||| 3개']]} onChange={v => set('ticks', v)} /></Row>
      </>}

      {o.type === 'angle' && g?.k === 'A' && <>
        <div className="info">크기 = {Exact.deg(g.deg)}<br />cos = <M html={Exact.fmtH(Math.cos(g.deg * Math.PI / 180))} />, sin = <M html={Exact.fmtH(Math.sin(g.deg * Math.PI / 180))} /></div>
        <Row label="각 표시"><Select value={s.labelMode || 'auto'} options={[['none', '없음'], ['auto', '실제 각도'], ['text', '직접 입력']]} onChange={v => set('labelMode', v)} /></Row>
        <Row label="표시 글자">{textField('text', '예: θ, α, \\theta, 2\\alpha')}</Row>
        <Row label="호 개수"><Select value={s.arcs || 1} options={[[1, '1'], [2, '2'], [3, '3']]} onChange={v => set('arcs', v)} /></Row>
        <Row label="반지름"><input type="range" min={8} max={60} value={s.r || 20} onChange={e => set('r', +e.target.value, false)} onPointerUp={() => ed.commit()} /></Row>
        <Row label="">
          <label className="ck"><input type="checkbox" checked={s.right !== false} onChange={e => set('right', e.target.checked)} />90°면 직각 표시</label>
          <label className="ck"><input type="checkbox" checked={!!s.fill} onChange={e => set('fill', e.target.checked)} />색칠</label>
        </Row>
      </>}

      {g?.k === 'C' && <>
        <div className="info">반지름 = <M html={Exact.fmtH(g.r)} /><br />중심 (<M html={Exact.fmtH(g.c.x)} />, <M html={Exact.fmtH(g.c.y)} />)</div>
        {o.type === 'circleCR' && <Row label="반지름">
          <ExprInput text={o.data.expr ?? Exact.fmtInput(o.data.r!)} onText={(raw, n) => ed.update(() => { o.data.expr = raw; if (n > 0) o.data.r = n; })} />
        </Row>}
      </>}

      {o.type === 'angleRay' && <Row label="각도 (°)">
        <ExprInput text={o.data.expr ?? Exact.dec(o.data.deg!, 6).replace('−', '-')} onText={(raw, n) => ed.update(() => { o.data.expr = raw; if (isFinite(n)) o.data.deg = n; })} />
      </Row>}

      {o.type === 'polygon' && g?.k === 'G' && <>
        <div className="info">넓이 = <M html={Exact.fmtH(G.polyArea(g.pts))} /></div>
        <Row label="채우기"><Select value={s.fo ?? 0.1} options={[[0, '없음'], [0.06, '아주 연하게'], [0.1, '연하게'], [0.2, '보통'], [0.35, '진하게']]} onChange={v => set('fo', v)} /></Row>
      </>}

      {o.type === 'text' && <>
        <div className="info muted">LaTeX: <code>{'$\\frac{1}{2}$'}</code> 처럼 $ 로 감싸거나 <code>{'\\ ^ _'}</code> 를 쓰면 수식으로 표시</div>
        <Row label="내용"><input value={o.data.text || ''} onChange={e => ed.update(() => { o.data.text = e.target.value; })} onBlur={() => ed.commit()} /></Row>
        <Row label="크기"><Select value={s.fs || 16} options={[[13, '작게'], [16, '보통'], [20, '크게'], [26, '아주 크게']]} onChange={v => set('fs', v)} /></Row>
      </>}

      <Row label="색"><Select value={s.color || '#111'} options={[['#111', '검정'], ['#777', '회색'], ['#bbb', '연회색'], ['#1f5fd6', '파랑'], ['#d33', '빨강']]} onChange={v => set('color', v)} /></Row>
      {(g?.k === 'L' || g?.k === 'C') && <Row label="선">
        <Select value={s.w || 1.5} options={[[1, '얇게'], [1.5, '보통'], [2.2, '굵게']]} onChange={v => set('w', v)} />
        <label className="ck"><input type="checkbox" checked={!!s.dash} onChange={e => set('dash', e.target.checked)} />점선</label>
      </Row>}
      {(s.lo) && <Row label="라벨"><button onClick={() => set('lo', undefined)}>자동 위치로</button></Row>}
      <div className="btns">
        <button onClick={() => { ed.update(() => { o.style.hidden = true; ed.selected = null; }, true); ed.ui.toast('숨김: 측정 탭에서 다시 보이게 할 수 있습니다'); }}>숨기기</button>
        <button className="danger" onClick={() => ed.removeObj(o.id)}>삭제</button>
      </div>
    </div>
  );
}
