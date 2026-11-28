/* 평가원 스타일 특수 상황 예시 모음 */
import * as G from './geom';
import type { Builder } from './builder';

export interface Example { cat: string; title: string; desc: string; facts: string[]; build: (b: Builder) => void }

export const EXAMPLES: Example[] = (() => {
  const r2 = Math.SQRT2, r3 = Math.sqrt(3), r6 = Math.sqrt(6), r7 = Math.sqrt(7);
  const E: Example[] = [];
  const add = (cat: string, title: string, desc: string, facts: string[], build: (b: Builder) => void) => E.push({ cat, title, desc, facts, build });
  const C1 = '120° · 60° 삼각형', C2 = '45° · 135° · 30° · 150°', C3 = '세 각이 특수각 (사인법칙)',
    C4 = '유리수 코사인', C5 = '원 · 다각형', C6 = '중선 · 이등분선 · 작도';

  /* ---------------- 120° · 60° ---------------- */
  add(C1, '120°, 3·5·7 삼각형', 'AB = 3, AC = 5, ∠A = 120° → BC = 7. 가장 많이 쓰이는 정수 삼각형.', [
    'BC² = 3² + 5² − 2·3·5·cos120° = 9 + 25 + 15 = 49 → BC = 7',
    'sin A : sin B : sin C = 7 : 5 : 3 (사인법칙)',
    'cos B = 11/14, cos C = 13/14',
    'S = ½·3·5·sin120° = 15√3/4',
    'R = 7/(2sin120°) = 7√3/3,  r = √3/2',
  ], b => { b.triangle({ a: 7, b: 5, c: 3, ang: { A: 'auto' } }); });

  add(C1, '120°, 7·8·13 삼각형', 'AB = 7, AC = 8, ∠A = 120° → BC = 13.', [
    'BC² = 7² + 8² + 7·8 = 169 → BC = 13',
    'cos B = 11/13, cos C = 23/26',
    'S = ½·7·8·sin120° = 14√3',
    'R = 13/(2sin120°) = 13√3/3,  r = √3',
  ], b => { b.triangle({ a: 13, b: 8, c: 7, ang: { A: 'auto' } }); });

  add(C1, '120°의 이등분선 (3, 6 → 2)', 'AB = 3, AC = 6, ∠A = 120°, AD 는 ∠A 의 이등분선 → AD = 2.', [
    'BC² = 3² + 6² + 3·6 = 63 → BC = 3√7',
    '넓이: ½·3·6·sin120° = ½·3·AD·sin60° + ½·6·AD·sin60° → AD = 2',
    '120° 이등분선의 성질: 1/AD = 1/AB + 1/AC',
    'BD : DC = AB : AC = 1 : 2 → BD = √7, DC = 2√7',
  ], b => {
    const T = b.triangle({ a: 3 * r7, b: 6, c: 3 });
    const bis = b.angleBis(T.B, T.A, T.C, { hidden: true });
    const D = b.inter(bis, T.sBC, 0, 'D');
    b.seg(T.A, D, { label: 'auto' });
    b.angle(T.B, T.A, D, { label: 'auto' }); b.angle(D, T.A, T.C, { label: 'auto' });
  });

  add(C1, '60°, 5·7·8 삼각형 + 외접원', 'AB = 5, AC = 8, ∠A = 60° → BC = 7. 외접원 반지름까지 깔끔.', [
    'BC² = 5² + 8² − 5·8 = 49 → BC = 7',
    'cos B = 1/7, cos C = 11/14',
    'R = 7/(2sin60°) = 7√3/3',
    'S = ½·5·8·sin60° = 10√3,  r = √3',
  ], b => {
    const T = b.triangle({ a: 7, b: 8, c: 5, ang: { A: 'auto' } });
    b.circle3(T.A, T.B, T.C, { color: '#555' }); b.center3(T.A, T.B, T.C, 'O');
  });

  add(C1, '두 가지 경우 (AB = 8, ∠B = 60°, AC = 7)', '두 변과 끼인각이 아닌 각이 주어지면 삼각형이 두 개. 중심 A, 반지름 7 인 원이 반직선과 두 점에서 만남.', [
    'AC² = AB² + BC² − 2·AB·BC·cos60° → 49 = 64 + x² − 8x',
    'x² − 8x + 15 = 0 → BC = 3 또는 5',
    'AC₁ = AC₂ = 7 → 삼각형 AC₁C₂ 는 이등변, C₁C₂ = 2',
    '∠AC₁B + ∠AC₂B = 180° (sin 값이 같음)',
    'cos∠BAC₁ = 13/14,  cos∠BAC₂ = 11/14',
  ], b => {
    const B = b.pt('B', 0, 0), A = b.pt('A', 4, 4 * r3), X = b.pt('X', 9, 0, { hidden: true });
    const ray = b.ray(B, X, { hidden: true });
    const cir = b.circleCR(A, 7, { dash: true, color: '#999' });
    const C1p = b.inter(ray, cir, 0, 'C₁'), C2p = b.inter(ray, cir, 1, 'C₂');
    b.seg(A, B, { label: 'auto' }); b.seg(B, C1p, { label: 'auto' }); b.seg(C1p, C2p, { label: 'auto' });
    b.seg(A, C1p, { label: 'auto' }); b.seg(A, C2p, { label: 'auto' });
    b.angle(A, B, C1p, { label: 'auto' });
  });

  add(C1, '정삼각형 위의 점 (8, 3 → 7)', '한 변이 8 인 정삼각형 ABC, BD = 3 인 점 D → AD = 7. 점 D 는 BC 위에서 드래그 가능.', [
    'AD² = 8² + 3² − 2·8·3·cos60° = 49 → AD = 7',
    'CD = 5 쪽에서 봐도 AD² = 8² + 5² − 8·5 = 49',
    'cos∠ADB = −1/7,  cos∠ADC = 1/7',
    '삼각형 ABD 의 외접원 반지름 = 7/(2sin60°) = 7√3/3',
  ], b => {
    const A = b.pt('A', 4, 4 * r3), B = b.pt('B', 0, 0), C = b.pt('C', 8, 0);
    const bc = b.seg(B, C, { hidden: true });
    b.seg(A, B, { label: 'auto' }); b.seg(A, C);
    const D = b.on(bc, 3 / 8, 'D');
    b.seg(B, D, { label: 'auto' }); b.seg(D, C, { label: 'auto' }); b.seg(A, D, { label: 'auto' });
    b.angle(A, B, D, { label: 'auto' });
  });

  add(C1, '변을 공유하는 두 삼각형 (120° / 60°)', 'BC 위의 점 D 에 대해 AD = 5, BD = 3, DC = 8, ∠ADB = 120° → AB = AC = 7.', [
    'AB² = 5² + 3² − 2·5·3·cos120° = 49 → AB = 7',
    'AC² = 5² + 8² − 2·5·8·cos60° = 49 → AC = 7',
    '삼각형 ABC 는 AB = AC = 7, BC = 11 인 이등변삼각형',
    'cos B = (11/2)/7 = 11/14',
  ], b => {
    const D = b.pt('D', 0, 0), B = b.pt('B', -3, 0), C = b.pt('C', 8, 0), A = b.pt('A', 2.5, 2.5 * r3);
    b.seg(B, D, { label: 'auto' }); b.seg(D, C, { label: 'auto' });
    b.seg(A, B, { label: 'auto' }); b.seg(A, C, { label: 'auto' }); b.seg(A, D, { label: 'auto' });
    b.angle(A, D, B, { label: 'auto' }); b.angle(A, D, C, { label: 'auto' });
  });

  /* ---------------- 45° · 135° · 30° · 150° ---------------- */
  add(C2, '45°, 3√2·7 → 5', 'AB = 3√2, AC = 7, ∠A = 45° → BC = 5. 나머지 각의 sin 이 3/5 로 깔끔.', [
    'BC² = (3√2)² + 7² − 2·3√2·7·cos45° = 18 + 49 − 42 = 25 → BC = 5',
    'cos C = 4/5, sin C = 3/5',
    'cos B = −√2/10 (B 는 둔각)',
    'S = ½·3√2·7·sin45° = 21/2',
    'R = 5/(2sin45°) = 5√2/2',
  ], b => { b.triangle({ a: 5, b: 7, c: 3 * r2, ang: { A: 'auto' } }); });

  add(C2, '135°, 5√2·7 → 13', 'AB = 5√2, AC = 7, ∠A = 135° → BC = 13.', [
    'BC² = 50 + 49 − 2·5√2·7·cos135° = 99 + 70 = 169 → BC = 13',
    'cos C = 12/13, sin C = 5/13',
    'cos B = 17√2/26',
    'S = ½·5√2·7·sin135° = 35/2,  R = 13√2/2',
  ], b => { b.triangle({ a: 13, b: 7, c: 5 * r2, ang: { A: 'auto' } }); });

  add(C2, '150°, 2·2√3 → 2√7', 'AB = 2, AC = 2√3, ∠A = 150°.', [
    'BC² = 4 + 12 − 2·2·2√3·cos150° = 16 + 12 = 28 → BC = 2√7',
    'S = ½·2·2√3·sin150° = √3',
    'R = 2√7/(2sin150°) = 2√7',
    'cos B = 5√7/14',
  ], b => { b.triangle({ a: 2 * r7, b: 2 * r3, c: 2, ang: { A: 'auto' } }); });

  add(C2, '30°·30°·120° 이등변삼각형', 'AB = AC = 2, ∠A = 120°, H 는 A 에서 BC 에 내린 수선의 발.', [
    'BC² = 2² + 2² − 2·2·2·cos120° = 12 → BC = 2√3',
    'AH = AB·sin30° = 1,  BH = CH = √3',
    'R = 2√3/(2sin120°) = 2 (= AB)',
    'S = ½·2√3·1 = √3',
  ], b => {
    const T = b.triangle({ a: 2 * r3, b: 2, c: 2, lab: ['auto', 'auto', 'auto'], ticks: [0, 1, 1], ang: { A: 'auto', B: 'auto' } });
    b.foot(T.A, T.sBC, 'H', { label: 'auto', dash: true });
  });

  add(C2, '30°·60°·90° 직각삼각형과 높이', 'AB = 4, ∠A = 30°, ∠C = 90°, H 는 C 에서 AB 에 내린 수선의 발.', [
    'AC = 4cos30° = 2√3,  BC = 4sin30° = 2',
    'CH = √3,  AH = 3,  HB = 1',
    'AC² = AH·AB,  BC² = BH·BA',
  ], b => {
    const A = b.pt('A', 0, 0), B = b.pt('B', 4, 0), C = b.pt('C', 3, r3);
    const ab = b.seg(A, B, { label: 'auto' }); b.seg(A, C, { label: 'auto' }); b.seg(C, B, { label: 'auto' });
    b.angle(C, A, B, { label: 'auto' }); b.angle(A, C, B);
    b.foot(C, ab, 'H', { label: 'auto', dash: true });
  });

  /* ---------------- 세 각이 특수각 ---------------- */
  add(C3, '30°·45°·105° 삼각형', '∠B = 45°, ∠C = 30°, AB = 2 → 2R = 4. 105° = 60° + 45° 로 sin 값이 깔끔.', [
    '사인법칙: BC/sin105° = CA/sin45° = AB/sin30° = 4 (= 2R)',
    'sin105° = sin75° = (√6+√2)/4 → BC = √6+√2,  CA = 2√2',
    '수선의 발 H: AH = BH = √2,  CH = √6',
    'S = ½·(√6+√2)·√2 = √3+1',
  ], b => {
    const T = b.triangle({ a: r6 + r2, b: 2 * r2, c: 2, ang: { A: 'auto', B: 'auto', C: 'auto' } });
    b.foot(T.A, T.sBC, 'H', { label: 'auto', dash: true });
  });

  add(C3, '45°·60°·75° 삼각형', '∠B = 60°, ∠C = 45°, 2R = 4.', [
    '사인법칙: BC/sin75° = CA/sin60° = AB/sin45° = 4',
    'BC = √6+√2,  CA = 2√3,  AB = 2√2',
    'AH = CH = √6,  BH = √2',
    'S = ½·(√6+√2)·√6 = 3+√3,  R = 2',
  ], b => {
    const T = b.triangle({ a: r6 + r2, b: 2 * r3, c: 2 * r2, ang: { A: 'auto', B: 'auto', C: 'auto' } });
    b.foot(T.A, T.sBC, 'H', { label: 'auto', dash: true });
  });

  add(C3, '15° 만들기 (30° 이등변 이용)', '∠C = 90°, BC = 1, CD = √3, AD = BD = 2 → ∠BAC = 15°.', [
    'BD = 2, ∠BDC = 30° (30°·60°·90°)',
    'AD = BD → ∠DAB = ∠DBA = 15° (외각 30° = 15° + 15°)',
    'AB² = (2+√3)² + 1² = 8+4√3 → AB = √6+√2',
    'sin15° = (√6−√2)/4,  cos15° = (√6+√2)/4,  tan15° = 2−√3',
  ], b => {
    const C = b.pt('C', 0, 0), B = b.pt('B', 0, 1), D = b.pt('D', r3, 0), A = b.pt('A', 2 + r3, 0);
    b.seg(C, B, { label: 'auto' }); b.seg(C, D, { label: 'auto' }); b.seg(D, A, { label: 'auto' });
    b.seg(A, B, { label: 'auto' }); b.seg(B, D, { label: 'auto' });
    b.angle(B, C, D); b.angle(B, D, C, { label: 'auto' }); b.angle(B, A, D, { label: 'auto' });
  });

  add(C3, '정오각형과 황금비 (36°·72°·108°)', '한 변이 2 인 정오각형 ABCDE → 대각선 AC = 1+√5.', [
    '∠ABC = 108°',
    'AC² = 2² + 2² − 2·2·2·cos108° = 6+2√5 → AC = 1+√5',
    'cos36° = (1+√5)/4,  cos72° = (√5−1)/4',
    'AC : AB = (1+√5) : 2 (황금비)',
  ], b => {
    const R = 1 / Math.sin(36 * Math.PI / 180);
    const ids = ['A', 'B', 'C', 'D', 'E'].map((n, k) => { const t = (90 + 72 * k) * Math.PI / 180; return b.pt(n, R * Math.cos(t), R * Math.sin(t)); });
    for (let k = 0; k < 5; k++) b.seg(ids[k], ids[(k + 1) % 5], k === 0 ? { label: 'auto' } : {});
    b.seg(ids[0], ids[2], { label: 'auto', dash: true });
    b.angle(ids[0], ids[1], ids[2], { label: 'auto' });
  });

  /* ---------------- 유리수 코사인 ---------------- */
  add(C4, '4·5·6 삼각형 (C = 2A)', 'BC = 4, CA = 5, AB = 6. 가장 큰 각이 가장 작은 각의 정확히 2배.', [
    'cos A = (5² + 6² − 4²)/(2·5·6) = 3/4',
    'cos C = (4² + 5² − 6²)/(2·4·5) = 1/8 = 2cos²A − 1 → C = 2A',
    'cos B = 9/16',
    'S = 15√7/4,  R = 8√7/7,  r = √7/2',
  ], b => { b.triangle({ a: 4, b: 5, c: 6, ang: { A: 'θ', C: '2θ' } }); });

  add(C4, '2·3·4 삼각형 (cos = −1/4)', 'AB = 2, CA = 3, BC = 4. 둔각의 cos 이 −1/4.', [
    'cos A = (3² + 2² − 4²)/(2·3·2) = −1/4 → sin A = √15/4',
    'cos B = 11/16,  cos C = 7/8',
    'S = ½·2·3·√15/4 = 3√15/4',
    'R = 4/(2·√15/4) = 8√15/15',
  ], b => { b.triangle({ a: 4, b: 3, c: 2, ang: { A: 'θ' } }); });

  add(C4, '3·3·2 이등변 (cos = 1/3)', 'CA = CB = 3, AB = 2 → 밑각의 cos 이 1/3, sin 이 2√2/3.', [
    'cos A = cos B = 1/3,  sin A = 2√2/3',
    'CH = 2√2 (H 는 AB 의 중점)',
    'cos C = 7/9',
    'S = 2√2,  R = 9√2/8',
  ], b => {
    const A = b.pt('A', -1, 0), B = b.pt('B', 1, 0), C = b.pt('C', 0, 2 * r2);
    const ab = b.seg(A, B, { label: 'auto' }); b.seg(B, C, { label: 'auto', ticks: 1 }); b.seg(C, A, { label: 'auto', ticks: 1 });
    b.foot(C, ab, 'H', { label: 'auto', dash: true });
    b.angle(C, A, B, { label: 'θ' }); b.angle(A, B, C, { label: 'θ' });
  });

  add(C4, '13·14·15 삼각형', 'AB = 13, BC = 14, CA = 15. 높이 12, 넓이 84, 내접원 반지름 4.', [
    'H: BH = 5, HC = 9, AH = 12 (5·12·13 과 9·12·15 직각삼각형)',
    'S = ½·14·12 = 84',
    'R = abc/(4S) = 65/8,  r = 2S/(a+b+c) = 4',
    'cos B = 5/13,  cos C = 3/5',
  ], b => {
    const T = b.triangle({ a: 14, b: 15, c: 13 });
    b.foot(T.A, T.sBC, 'H', { label: 'auto', dash: true });
    b.incircle(T.A, T.B, T.C, { color: '#666' }); b.incenter(T.A, T.B, T.C, 'I');
  });

  /* ---------------- 원 · 다각형 ---------------- */
  add(C5, '원에 내접하는 사각형 (60° / 120°)', 'AB = 5, BC = 8, ∠B = 60° / CD = 3, DA = 5, ∠D = 120°. 대각선 AC = 7 을 공유.', [
    'AC² = 5² + 8² − 2·5·8·cos60° = 49',
    'AC² = 3² + 5² − 2·3·5·cos120° = 49 ✓ (∠B + ∠D = 180°)',
    '톨레미: AC·BD = AB·CD + AD·BC → BD = 55/7',
    'R = AC/(2sin60°) = 7√3/3,  넓이 = 10√3 + 15√3/4 = 55√3/4',
  ], b => {
    const pA = { x: 2.5, y: 2.5 * r3 }, pC = { x: 8, y: 0 };
    const B = b.pt('B', 0, 0), C = b.pt('C', 8, 0), A = b.pt('A', pA.x, pA.y);
    const pD = G.ccOpp(pA, 5, pC, 3, { x: 0, y: 0 });
    const D = b.pt('D', pD!.x, pD!.y);
    b.seg(A, B, { label: 'auto' }); b.seg(B, C, { label: 'auto' }); b.seg(C, D, { label: 'auto' }); b.seg(D, A, { label: 'auto' });
    b.seg(A, C, { label: 'auto', dash: true });
    b.circle3(A, B, C, { color: '#555' });
    b.angle(A, B, C, { label: 'auto' }); b.angle(A, D, C, { label: 'auto' });
  });

  add(C5, '원주각과 사인법칙 (BC = 3, ∠A = 60°)', '반지름 √3 인 원, 현 BC = 3. 점 A 를 원 위에서 드래그해도 ∠BAC = 60° 유지.', [
    'BC = 2R·sin A → 3 = 2R·sin60° → R = √3',
    '중심각 ∠BOC = 120° = 2∠BAC',
    '점 A, B, C 모두 원 위에서 드래그 가능 (원주각 확인용)',
  ], b => {
    const O = b.pt('O', 0, 0);
    const cir = b.circleCR(O, r3);
    const B = b.on(cir, 7 * Math.PI / 6, 'B'), C = b.on(cir, -Math.PI / 6, 'C'), A = b.on(cir, Math.PI / 2 + 0.35, 'A');
    b.seg(A, B); b.seg(A, C); b.seg(B, C, { label: 'auto' });
    b.seg(O, B, { dash: true }); b.seg(O, C, { dash: true });
    b.angle(B, A, C, { label: 'auto' }); b.angle(B, O, C, { label: 'auto' });
  });

  add(C5, '정육각형의 대각선', '한 변이 2 인 정육각형 ABCDEF → AC = 2√3, AD = 4.', [
    'AC² = 2² + 2² − 2·2·2·cos120° = 12 → AC = 2√3',
    'AD = 4 (외접원의 지름)',
    '∠ACD = 90°  (AC² + CD² = AD²)',
  ], b => {
    const ids = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, k) => { const t = (240 + 60 * k) * Math.PI / 180; return b.pt(n, 2 * Math.cos(t), 2 * Math.sin(t)); });
    for (let k = 0; k < 6; k++) b.seg(ids[k], ids[(k + 1) % 6], k === 0 ? { label: 'auto' } : {});
    b.seg(ids[0], ids[2], { label: 'auto', dash: true }); b.seg(ids[0], ids[3], { label: 'auto', dash: true });
    b.angle(ids[0], ids[1], ids[2], { label: 'auto' }); b.angle(ids[0], ids[2], ids[3]);
  });

  add(C5, '지름 위의 원주각 (6·8·10)', 'AB 가 지름(10)인 원 위의 점 C, AC = 6, BC = 8.', [
    '∠ACB = 90° (지름에 대한 원주각)',
    'R = 5,  CH = 6·8/10 = 24/5',
    'AH = 6²/10 = 18/5,  HB = 32/5',
  ], b => {
    const O = b.pt('O', 0, 0), A = b.pt('A', -5, 0), B = b.pt('B', 5, 0), C = b.pt('C', -1.4, 4.8);
    b.circleCP(O, A, { color: '#555' });
    const ab = b.seg(A, B); b.seg(A, C, { label: 'auto' }); b.seg(C, B, { label: 'auto' });
    b.angle(A, C, B);
    b.foot(C, ab, 'H', { label: 'auto', dash: true });
  });

  /* ---------------- 중선 · 이등분선 · 작도 ---------------- */
  add(C6, '중선 정리 (7·8·9 → AM = 7)', 'BC = 8, CA = 7, AB = 9, M 은 BC 의 중점 → AM = 7.', [
    'AB² + AC² = 2(AM² + BM²) → 81 + 49 = 2(AM² + 16) → AM = 7',
    '삼각형 AMC 는 AM = AC = 7 인 이등변삼각형',
    'cos B = 2/3,  cos C = 2/7',
  ], b => {
    const T = b.triangle({ a: 8, b: 7, c: 9, lab: ['none', 'auto', 'auto'] });
    const M = b.mid(T.B, T.C, 'M');
    b.seg(T.A, M, { label: 'auto' });
    b.seg(T.B, M, { ticks: 1, label: 'auto' }); b.seg(M, T.C, { ticks: 1, label: 'auto' });
  });

  add(C6, '작도 시연: 두 변과 끼인각 (SAS)', '반직선 → 반지름 3 인 원 → 120° 각 작도 → 반지름 5 인 원. 점 A, P 를 드래그해도 관계 유지.', [
    '① 반직선 AP 와 중심 A·반지름 3 인 원의 교점 → B',
    '② 각 작도 도구: 반직선 AP 에서 120° 회전한 반직선',
    '③ 중심 A·반지름 5 인 원과의 교점 → C',
    'BC² = 3² + 5² + 3·5 = 49 → BC = 7',
  ], b => {
    const A = b.pt('A', 0, 0), P = b.pt('P', 1, 0);
    const ray1 = b.ray(A, P, { color: '#999' });
    const c3 = b.circleCR(A, 3, { dash: true, color: '#aaa' }), c5 = b.circleCR(A, 5, { dash: true, color: '#aaa' });
    const B = b.inter(ray1, c3, 1, 'B');
    const ray2 = b.angleRay(A, P, 120, { color: '#999' });
    const C = b.inter(ray2, c5, 1, 'C');
    b.seg(A, B, { label: 'auto' }); b.seg(A, C, { label: 'auto' }); b.seg(B, C, { label: 'auto' });
    b.angle(B, A, C, { label: 'auto' });
  });

  return E;
})();
