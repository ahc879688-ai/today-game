import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 링크 미리보기 이미지는 전체 주소가 있어야 한다. 주소를 옮기면 SITE_URL로 바꿔서 빌드한다.
const siteUrl = (process.env.SITE_URL ?? 'https://ahc879688-ai.github.io/today-game/').replace(/\/*$/, '/');

export default defineConfig({
  base: './', // 어느 폴더에 올려도 되게 한다
  plugins: [react(), { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl) }],
  build: { rolldownOptions: { input: ['index.html', 'vote.html'] } },
});
