import { useEffect, useRef } from 'react';
import * as Exact from '../lib/exact';
import { TOOLS } from '../editor/tools';
import { useEditor } from './common';
import { PropsPanel } from './PropsPanel';

export function Toolbar() {
  const ed = useEditor();
  const groups: string[] = [...new Set(TOOLS.map(t => t.g))];
  return (
    <div className="toolbar">
      {groups.map(g => (
        <div className="tgroup" key={g}>
          <span className="tgname">{g}</span>
          {TOOLS.filter(t => t.g === g).map(t => (
            <button key={t.id} className={'tool' + (ed.tool === t.id ? ' active' : '')} title={`${t.name} — ${t.hints.join(' → ')}`} onClick={() => ed.setTool(t.id)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: t.icon }} />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Board() {
  const ed = useEditor();
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => ed.resize(el.clientWidth, el.clientHeight));
    ro.observe(el);
    const s = svg.current!;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const r = s.getBoundingClientRect(); ed.wheel(e.clientX - r.left, e.clientY - r.top, e.deltaY); };
    s.addEventListener('wheel', onWheel, { passive: false });
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || document.querySelector('.modal')) return;
      ed.keyDown(e);
    };
    document.addEventListener('keydown', onKey);
    return () => { ro.disconnect(); s.removeEventListener('wheel', onWheel); document.removeEventListener('keydown', onKey); };
  }, [ed]);

  const loc = (e: React.PointerEvent | React.MouseEvent) => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const st = ed.statusHint();

  // 터치: 손가락 하나 = 기존 조작, 두 개 = 확대/축소 + 이동
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; c: { x: number; y: number } } | null>(null);
  const pinchState = () => {
    const [a, b] = [...ptrs.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  const onDown = (e: React.PointerEvent) => {
    try { svg.current!.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    const [x, y] = loc(e);
    ptrs.current.set(e.pointerId, { x, y });
    if (ptrs.current.size === 2) { ed.cancelDrag(); pinch.current = pinchState(); return; }
    if (ptrs.current.size > 2) return;
    ed.pointerDown(x, y, e.button, e.pointerType === 'touch' || e.pointerType === 'pen', e.shiftKey || e.ctrlKey || e.metaKey);
  };
  const onMove = (e: React.PointerEvent) => {
    const [x, y] = loc(e);
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { x, y });
    if (pinch.current) {
      if (ptrs.current.size < 2) return;
      const p = pinchState(), prev = pinch.current;
      ed.pinch(prev.c, p.c, prev.d > 0 ? p.d / prev.d : 1);
      pinch.current = p; return;
    }
    ed.pointerMove(x, y);
  };
  const onUp = (e: React.PointerEvent) => {
    const [x, y] = loc(e);
    const had = ptrs.current.delete(e.pointerId);
    if (pinch.current) { if (ptrs.current.size === 0) { pinch.current = null; ed.persist(); } return; }
    if (had) ed.pointerUp(x, y);
  };

  return (
    <div className="board-wrap" ref={wrap}>
      <svg
        ref={svg}
        id="board"
        style={{ cursor: ed.cursor }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={e => { if (e.pointerType === 'mouse') ed.pointerLeave(); }}
        onDoubleClick={e => { const [x, y] = loc(e); void ed.dblclick(x, y); }}
        onContextMenu={e => e.preventDefault()}
        dangerouslySetInnerHTML={{ __html: ed.markup() }}
      />
      <PropsPanel />
      <div className="status">
        <span className="st-tool">{st.name}</span>
        <span className="st-hint">{st.hint}</span>
        <span className="st-coord">{ed.mouse ? `x ${Exact.dec(ed.mouse.x, 2)},  y ${Exact.dec(ed.mouse.y, 2)}` : ''}</span>
      </div>
    </div>
  );
}
