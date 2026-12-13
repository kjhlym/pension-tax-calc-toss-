/**
 * 단일 파일 미리보기 생성
 * ------------------------------------------------------------------
 * dist/ 번들(CSS·JS)을 index.html 한 파일에 인라인해, 서버 없이 브라우저에서
 * 바로 열어 볼 수 있는 파일을 만듭니다. (앱인토스 업로드용은 .ait 쪽입니다)
 *   → preview/pension-tax-calc-preview.html
 *
 * 광고 SDK 는 동적 import 라서 파일로 열면 조용히 비활성화되고 계산은 그대로 동작합니다.
 * 실행: npm run build && node scripts/make-preview.mjs
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const dist = `${root}/dist`;
const assets = readdirSync(`${dist}/assets`);

let html = readFileSync(`${dist}/index.html`, 'utf8');

const cssFile = assets.find((f) => f.endsWith('.css'));
const jsFile = assets.find((f) => /^index-.*\.js$/.test(f));
if (!cssFile || !jsFile) throw new Error('dist/assets 에서 CSS/JS 번들을 찾지 못했습니다');

const css = readFileSync(`${dist}/assets/${cssFile}`, 'utf8');
const js = readFileSync(`${dist}/assets/${jsFile}`, 'utf8');

html = html.replace(/<link[^>]+rel="stylesheet"[^>]*>/, `<style>\n${css}\n</style>`);
html = html.replace(/<script[^>]+type="module"[^>]+src="[^"]+"[^>]*><\/script>/, `<script type="module">\n${js}\n</script>`);

if (/src="\.\/assets|href="\.\/assets/.test(html)) {
  throw new Error('인라인되지 않은 자산 참조가 남아 있습니다');
}

mkdirSync(`${root}/preview`, { recursive: true });
const out = `${root}/preview/pension-tax-calc-preview.html`;
writeFileSync(out, html);
console.log(`✅ ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} kB)`);
