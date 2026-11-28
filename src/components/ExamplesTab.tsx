import { useState } from 'react';
import { EXAMPLES } from '../lib/examples';
import { editor } from '../editor/Editor';
import { R } from './common';

export function ExamplesTab({ initialOpen }: { initialOpen: number | null }) {
  const [open, setOpen] = useState<number | null>(initialOpen);
  const cats = [...new Set(EXAMPLES.map(e => e.cat))];
  return (
    <>
      <p className="hint">클릭하면 그림이 그려지고 핵심 계산이 펼쳐집니다. 점을 드래그해 변형하거나, 라벨을 끌어 위치를 옮길 수 있습니다. 총 {EXAMPLES.length}개.</p>
      {cats.map(c => (
        <div key={c}>
          <h3 className="cat">{c}</h3>
          {EXAMPLES.map((e, i) => e.cat !== c ? null : (
            <div key={i} className={'ex' + (open === i ? ' open' : '')} onClick={() => { editor.loadExample(i); setOpen(i); }}>
              <div className="ex-t"><R t={e.title} /></div>
              <div className="ex-d"><R t={e.desc} /></div>
              {open === i && <ol className="ex-f">{e.facts.map((f, k) => <li key={k}><R t={f} /></li>)}</ol>}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
