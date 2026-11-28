import { useEffect, useRef, useState } from 'react';
import { editor } from './editor/Editor';
import { Board, Toolbar } from './components/Board';
import { ExamplesTab } from './components/ExamplesTab';
import { GeneratorTab } from './components/GeneratorTab';
import { SolverTab, type SvInputs } from './components/SolverTab';
import { MeasureTab } from './components/MeasureTab';
import { download, useEditor } from './components/common';
import * as Exact from './lib/exact';

type Tab = 'examples' | 'gen' | 'solve' | 'measure';
type AskState = { title: string; label: string; value: string; resolve: (v: string | null) => void } | null;

// 처음 켤 때: 저장된 작업이 있으면 복원, 없으면 첫 예시
const restored = editor.restore();
let firstOpen: number | null = null;
if (!restored) { editor.loadExample(0); firstOpen = 0; }

function TopBar({ side, toggleSide }: { side: boolean; toggleSide: () => void }) {
  const ed = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = ed.ui.toast;
  const [menu, setMenu] = useState(false);
  const png = async () => { const b = await ed.pngBlob(); if (!b) toast('그릴 것이 없습니다'); return b; };
  const copyImg = async () => {
    try { const b = await png(); if (!b) return; await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('이미지를 복사했습니다 — 한글/워드에 Ctrl+V'); }
    catch { toast('이 브라우저에서는 복사가 막혀 있습니다. PNG 저장을 사용하세요.'); }
  };
  const savePng = async () => { const b = await png(); if (b) download('도형.png', b); };
  return (
    <header className="topbar">
      <button className={'icon-btn ham' + (side ? ' on' : '')} title={side ? '옆 패널 숨기기' : '옆 패널 보이기'} aria-label="옆 패널 열고 닫기" onClick={toggleSide}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
      </button>
      <div className="brand"><span className="logo">△</span><b>도형 설계 도구</b><small>사인·코사인법칙 특수 상황 · 작도</small></div>
      <div className="top-actions">
        <label className="switch"><input type="checkbox" checked={ed.grid} onChange={e => ed.setGrid(e.target.checked)} /><span className="sl" /><span className="long">좌표평면</span><span className="short">좌표</span></label>
        <label className="switch"><input type="checkbox" checked={ed.snap} onChange={e => ed.setSnap(e.target.checked)} /><span className="sl" /><span className="long">격자에 맞춤</span><span className="short">격자</span></label>
        <span className="sep" />
        <button className="icon-btn" title="되돌리기 (Ctrl+Z)" onClick={() => ed.undo()}>↶</button>
        <button className="icon-btn" title="다시 실행 (Ctrl+Y)" onClick={() => ed.redo()}>↷</button>
        <span className="sep desk" />
        <button className="desk" title="그림 전체가 보이게" onClick={() => ed.fit()}>화면 맞춤</button>
        <button className="desk" title="PNG 이미지를 클립보드로 (한글에 바로 붙여넣기)" onClick={copyImg}>이미지 복사</button>
        <button className="desk" title="PNG 파일로 저장" onClick={savePng}>PNG</button>
        <button className="icon-btn more-btn" title="더보기" onClick={() => setMenu(!menu)}>⋯</button>
        {menu && <div className="menu-backdrop" onClick={() => setMenu(false)} />}
        <div className={'top-extra' + (menu ? ' open' : '')} onClick={() => setMenu(false)}>
        <button className="mob" title="그림 전체가 보이게" onClick={() => ed.fit()}>화면 맞춤</button>
        <button title="각도를 입력해서 그림 전체(또는 선택한 것)를 회전" onClick={async () => {
          const v = await ed.ui.ask('회전', '회전할 각도 (°, 반시계 방향 +, 예: 30, -45, 90)', '15');
          if (v === null) return;
          const d = Exact.parse(v); if (!isFinite(d)) { toast('각도를 확인하세요'); return; }
          if (ed.rotateBy(d)) toast(`${ed.sel.length ? '선택한 것을' : '그림 전체를'} ${Exact.dec(d, 2)}° 회전했습니다`);
        }}>회전…</button>
        <label className="menu-ck" title="모든 점 이름·길이·각도를 LaTeX(수식) 글꼴로 표시" onClick={e => e.stopPropagation()}>
          <input type="checkbox" checked={ed.texAll} onChange={e => ed.setTexAll(e.target.checked)} />LaTeX 글꼴
        </label>
        <button onClick={() => { ed.clearAll(); toast('새 그림 (Ctrl+Z 로 되돌리기)'); }}>새 그림</button>
        <span className="sep" />
        <button className="mob" onClick={copyImg}>이미지 복사</button>
        <button className="mob" onClick={savePng}>PNG 저장</button>
        <button onClick={async () => { const ex = await ed.exportSVG(); if (!ex) return toast('그릴 것이 없습니다'); download('도형.svg', new Blob([ex.svg], { type: 'image/svg+xml' })); }}>SVG 저장</button>
        <span className="sep" />
        <button title="작업 파일(.json) 저장" onClick={() => download('도형.json', new Blob([ed.saveJSON()], { type: 'application/json' }))}>작업 파일 저장</button>
        <button title="작업 파일 열기" onClick={() => fileRef.current?.click()}>작업 파일 열기</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return;
          try { ed.loadJSON(JSON.parse(await f.text())); toast('불러왔습니다'); } catch { toast('파일을 읽을 수 없습니다'); }
          e.target.value = '';
        }} />
        </div>
      </div>
    </header>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('examples');
  const [ask, setAsk] = useState<AskState>(null);
  const [toastMsg, setToastMsg] = useState<{ msg: string; n: number } | null>(null);
  const [svIn, setSvIn] = useState<SvInputs>({});
  const [svSolved, setSvSolved] = useState<SvInputs | null>(null);
  const askInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    editor.ui = {
      ask: (title, label, def = '') => new Promise(resolve => setAsk({ title, label, value: def, resolve })),
      toast: msg => setToastMsg(t => ({ msg, n: (t?.n || 0) + 1 })),
    };
  }, []);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToastMsg(null), 2200); return () => clearTimeout(t); }, [toastMsg]);
  useEffect(() => { if (ask) setTimeout(() => { askInput.current?.focus(); askInput.current?.select(); }, 0); }, [ask?.title]);

  const closeAsk = (v: string | null) => { ask?.resolve(v); setAsk(null); };
  const fill = (v: SvInputs) => { setSvIn(v); setSvSolved(v); };
  const TABS: [Tab, string][] = [['examples', '예시'], ['gen', '상황 생성기'], ['solve', '삼각형 풀이'], ['measure', '측정']];
  // 모바일: 패널은 아래에서 올라오는 시트. 닫으면 그림만 크게
  const [sheet, setSheet] = useState(false);
  // 데스크톱: 햄버거 버튼으로 옆 패널 숨기기 (상태 기억)
  const [side, setSide] = useState(() => localStorage.getItem('diagram-tool-side') !== '0');
  const toggleSide = () => setSide(v => { localStorage.setItem('diagram-tool-side', v ? '0' : '1'); return !v; });
  const [tall, setTall] = useState(false);
  const MNAV: [Tab | 'canvas', string, string][] = [
    ['canvas', '그림', '<path d="M4 19 12 5l8 14z"/>'],
    ['examples', '예시', '<path d="M5 4h10l4 4v12H5z"/><path d="M8 11h8M8 15h6"/>'],
    ['gen', '생성기', '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/><circle cx="12" cy="12" r="3"/>'],
    ['solve', '풀이', '<path d="M4 20 20 20 4 6z"/><path d="M8 20a4 4 0 0 0-4-4"/>'],
    ['measure', '측정', '<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'],
  ];
  const pickNav = (k: Tab | 'canvas') => {
    if (k === 'canvas') { setSheet(false); return; }
    if (sheet && tab === k) { setSheet(false); return; }
    setTab(k); setSheet(true);
  };

  return (
    <>
      <TopBar side={side} toggleSide={toggleSide} />
      <div className={'main' + (side ? '' : ' side-off')}>
        <aside className={'sidebar' + (sheet ? ' open' : '') + (tall ? ' tall' : '')}>
          <button className="sheet-handle" aria-label="패널 크기 바꾸기" onClick={() => setTall(!tall)}><span /></button>
          <nav className="tabs">
            {TABS.map(([k, t]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{t}</button>)}
          </nav>
          <section className={'tab' + (tab === 'examples' ? ' active' : '')}><ExamplesTab initialOpen={firstOpen} /></section>
          <section className={'tab' + (tab === 'gen' ? ' active' : '')}><GeneratorTab onFill={fill} /></section>
          <section className={'tab' + (tab === 'solve' ? ' active' : '')}><SolverTab inputs={svIn} setInputs={setSvIn} solved={svSolved} setSolved={setSvSolved} /></section>
          <section className={'tab' + (tab === 'measure' ? ' active' : '')}>{tab === 'measure' && <MeasureTab />}</section>
        </aside>
        <div className="workspace">
          <Toolbar />
          <Board />
        </div>
      </div>
      <nav className="mnav">
        {MNAV.map(([k, label, icon]) => {
          const active = k === 'canvas' ? !sheet : sheet && tab === k;
          return (
            <button key={k} className={active ? 'active' : ''} onClick={() => pickNav(k)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: icon }} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {ask && (
        <div className="modal" onMouseDown={e => { if (e.target === e.currentTarget) closeAsk(null); }}>
          <div className="mbox">
            <h3>{ask.title}</h3>
            <label>{ask.label}</label>
            <input ref={askInput} autoFocus autoComplete="off" value={ask.value}
              onChange={e => setAsk({ ...ask, value: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') closeAsk(ask.value); if (e.key === 'Escape') closeAsk(null); }} />
            <div className="mbtn"><button onClick={() => closeAsk(null)}>취소</button><button className="primary" onClick={() => closeAsk(ask.value)}>확인</button></div>
          </div>
        </div>
      )}
      <div className={'toast' + (toastMsg ? ' show' : '')}>{toastMsg?.msg}</div>
    </>
  );
}
