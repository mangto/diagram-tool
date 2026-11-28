/* LaTeX → SVG (MathJax). 처음 필요할 때만 불러오고, 다 불러오면 화면을 다시 그리게 알림.
   글자 모양은 경로(path)로 들어가서 내보낸 SVG/PNG 에서도 그대로 보임 */

export interface TexBox { inner: string; vb: [number, number, number, number]; error: boolean }

type Conv = (tex: string) => TexBox;
let conv: Conv | null = null;
let loading: Promise<void> | null = null;
const cache = new Map<string, TexBox>();
const listeners = new Set<() => void>();

export const onTexReady = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const texLoaded = () => !!conv;

export function loadTex(): Promise<void> {
  if (conv) return Promise.resolve();
  if (!loading) loading = (async () => {
    const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }] = await Promise.all([
      import('mathjax-full/js/mathjax.js'),
      import('mathjax-full/js/input/tex.js'),
      import('mathjax-full/js/output/svg.js'),
      import('mathjax-full/js/adaptors/liteAdaptor.js'),
      import('mathjax-full/js/handlers/html.js'),
      import('mathjax-full/js/input/tex/base/BaseConfiguration.js'),
      import('mathjax-full/js/input/tex/ams/AmsConfiguration.js'),
      import('mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js'),
      import('mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js'),
    ]);
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const doc = mathjax.document('', {
      InputJax: new TeX({ packages: ['base', 'ams', 'newcommand', 'noundefined'] }),
      OutputJax: new SVG({ fontCache: 'none' }),
    });
    conv = (tex: string) => {
      // 분수가 너무 작아지지 않도록 \displaystyle (한 줄 배치는 그대로)
      const node = doc.convert('\\displaystyle ' + tex, { display: false, em: 16, ex: 8, containerWidth: 1000 });
      const html: string = adaptor.innerHTML(node);
      const m = /viewBox="([-\d.\s]+)"/.exec(html);
      const vb = (m ? m[1].trim().split(/\s+/).map(Number) : [0, -750, 1000, 1000]) as TexBox['vb'];
      const a = html.indexOf('>'), b = html.lastIndexOf('</svg>');
      const inner = a >= 0 && b > a ? html.slice(a + 1, b) : '';
      return { inner, vb, error: html.includes('data-mjx-error') || html.includes('merror') };
    };
    cache.clear();
    listeners.forEach(f => f());
  })().catch(err => { console.error('MathJax 로드 실패', err); loading = null; });
  return loading;
}

/** 변환 결과 (아직 불러오는 중이면 null 을 주고 불러오기 시작) */
export function texBox(tex: string): TexBox | null {
  if (!conv) { void loadTex(); return null; }
  let r = cache.get(tex);
  if (!r) {
    try { r = conv(tex); } catch { r = { inner: '', vb: [0, 0, 0, 0], error: true }; }
    if (cache.size > 400) cache.clear();
    cache.set(tex, r);
  }
  return r;
}

/* ---------- 라벨 문자열 해석 ----------
   - $…$ 가 있으면 그 부분만 수식, 나머지는 일반 글자
   - $ 없이 \ ^ _ { } 가 있으면 전체를 수식으로
   - 그 밖에는 null (기존 방식으로 그림) */
export type Piece = { tex: boolean; s: string };
export function splitLabel(txt: string): Piece[] | null {
  if (txt.includes('$')) {
    const out: Piece[] = [];
    const parts = txt.split(/(?<!\\)\$/);
    parts.forEach((s, i) => { if (s) out.push({ tex: i % 2 === 1, s }); });
    return out;
  }
  if (/[\\^_{}]/.test(txt)) return [{ tex: true, s: txt }];
  return null;
}
export const hasTex = (txt: string) => splitLabel(txt)?.some(p => p.tex) ?? false;

/** 일반 라벨(2√3, (1+√3)/2, 120°, P₁ …) → TeX */
export function plainToTeX(s: string): string {
  let t = s.replace(/−/g, '-');
  // (a)/k → \frac{a}{k},  a/k → \frac{a}{k}
  t = t.replace(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)\/(\d+)/g, '\\frac{$1}{$2}');
  t = t.replace(/(√\([^()]*\)|[0-9]*√[0-9]+|[0-9]+)\/(\d+)/g, '\\frac{$1}{$2}');
  // √(…) → \sqrt{…}, √n → \sqrt{n}
  for (let k = 0; k < 4 && t.includes('√('); k++) t = t.replace(/√\(([^()]*)\)/g, '\\sqrt{$1}');
  t = t.replace(/√([0-9a-zA-Z.]+)/g, '\\sqrt{$1}');
  t = t.replace(/°/g, '^{\\circ}');
  t = t.replace(/([₀-₉]+)/g, m => '_{' + [...m].map(c => String(c.charCodeAt(0) - 0x2080)).join('') + '}');
  t = t.replace(/θ/g, '\\theta ').replace(/α/g, '\\alpha ').replace(/β/g, '\\beta ').replace(/π/g, '\\pi ').replace(/ℓ/g, '\\ell ').replace(/·/g, '\\cdot ');
  t = t.replace(/\b(sin|cos|tan)\b/g, '\\$1 ');
  t = t.replace(/([가-힣][가-힣\s]*)/g, '\\text{$1}');
  return t;
}
