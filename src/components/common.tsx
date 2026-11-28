import { useSyncExternalStore } from 'react';
import { editor } from '../editor/Editor';

/** 에디터 상태가 바뀔 때마다 다시 그리기 */
export function useEditor() {
  useSyncExternalStore(editor.subscribe, editor.getVersion);
  return editor;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 설명 문자열 → HTML: √ 윗줄, 영문 기울임 */
export function rh(str: string): string {
  let out = '', i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === '√') {
      const j = i + 1; let inner: string;
      if (str[j] === '(') {
        let depth = 0, k = j;
        for (; k < str.length; k++) { if (str[k] === '(') depth++; else if (str[k] === ')') { depth--; if (depth === 0) break; } }
        inner = str.slice(j + 1, k); i = k + 1;
      } else { let k = j; while (k < str.length && /[0-9]/.test(str[k])) k++; inner = str.slice(j, k); i = k; }
      out += `<span class="sq">√<span class="rad">${rh(inner)}</span></span>`;
      continue;
    }
    if (/[A-Za-zθα-ω]/.test(ch)) {
      let k = i; while (k < str.length && /[A-Za-zθα-ω]/.test(str[k])) k++;
      const w = str.slice(i, k);
      out += /^(sin|cos|tan|SAS|SSS)$/.test(w) ? esc(w) : `<i>${esc(w)}</i>`;
      i = k; continue;
    }
    let k = i; while (k < str.length && str[k] !== '√' && !/[A-Za-zθα-ω]/.test(str[k])) k++;
    out += esc(str.slice(i, k)); i = k;
  }
  return out;
}

/** 미리 만든 수식 HTML 출력 */
export function M({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
/** 설명 문자열을 수식처럼 표시 */
export function R({ t }: { t: string }) { return <M html={rh(t)} />; }

export function Chips<T extends string>({ items, value, onChange }: { items: [T, string][]; value: Record<string, boolean>; onChange: (v: Record<string, boolean>) => void }) {
  return (
    <div className="chips">
      {items.map(([k, label]) => (
        <label className="chip" key={k}>
          <input type="checkbox" checked={!!value[k]} onChange={e => onChange({ ...value, [k]: e.target.checked })} />
          <span><R t={label} /></span>
        </label>
      ))}
    </div>
  );
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
