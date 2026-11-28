import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// MathJax 는 PACKAGE_VERSION 이 없으면 node 의 require 로 버전을 읽으려 해서 브라우저에서 깨짐
const MJ = { PACKAGE_VERSION: JSON.stringify('3.2.1') };

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  define: MJ,
  optimizeDeps: { esbuildOptions: { define: MJ } },
  // LaTeX(MathJax) 묶음은 수식을 쓸 때만 따로 불러옴
  build: { chunkSizeWarningLimit: 1500 },
});
