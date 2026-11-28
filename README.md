# 도형 설계 도구

평가원 사인·코사인법칙 문제용 "특수한 상황"(특수각 + 깔끔한 길이)을 찾고, 정확한 그림을 그리는 도구입니다.
React + Vite + TypeScript.

**사용하기: https://mangto.github.io/diagram-tool/** (휴대폰에서도 동작, 홈 화면에 추가 가능)

## 실행

```
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ 에 배포용 정적 파일
```

## 구성

- `src/lib/exact.ts` — 수치 → 정확값 인식 (정수, 분수, a√b/c, (a+b√c)/d, √(a+b√c)), 수식 파서
- `src/lib/solver.ts` — 삼각형 풀이, 깔끔한 상황 탐색 (특수각+두 변 / 세 변 정수 / 세 각 특수각 / 내접 사각형)
- `src/lib/examples.ts` — 예시 상황 26개
- `src/lib/scene.ts`, `geom.ts`, `render.ts` — 작도 모델(의존 관계), 기하 계산, SVG 그리기
- `src/editor/` — 작도 도구·드래그·되돌리기·내보내기 (React 와 무관한 코어)
- `src/components/` — 화면 (툴바, 캔버스, 속성 패널, 탭들)
