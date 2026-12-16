/**
 * 화면 로직 통합 점검 (jsdom)
 * ------------------------------------------------------------------
 * 실제 index.html 골격에 src/main.js 를 붙여 부팅·렌더·입력 반응을 확인합니다.
 * (레이아웃 엔진은 없으므로 픽셀 배치는 별도 계산으로 확인합니다.)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const html = readFileSync(`${root}/index.html`, 'utf8');

const dom = new JSDOM(html, {
  url: 'https://example.com/',
  pretendToBeVisual: true,
  runScripts: 'outside-only',
});
const { window } = dom;

global.window = window;
global.document = window.document;
global.HTMLElement = window.HTMLElement;
global.Event = window.Event;
global.CustomEvent = window.CustomEvent;
global.localStorage = window.localStorage;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

let checks = 0;
let failures = 0;
const eq = (label, actual, expected) => {
  checks += 1;
  if (String(actual) !== String(expected)) {
    failures += 1;
    console.error(`✗ ${label}\n   기대: ${expected}\n   실제: ${actual}`);
  }
};
const ok = (label, cond) => {
  checks += 1;
  if (!cond) {
    failures += 1;
    console.error(`✗ ${label}`);
  }
};
const $ = (id) => window.document.getElementById(id);
const text = (id) => $(id).textContent.trim();

await import(`${root}/src/main.js`);
await new Promise((r) => setTimeout(r, 60));

/* 1. 기본 화면(총급여 5,000만 · 부양가족 1 · 연금저축 600만 + IRP 300만) */
eq('기본 차액 라벨', text('ye-label'), '예상 차액 (돌려받을 금액)');
eq('기본 차액', text('ye-amount'), '1,794,375원');
eq('기본 결정세액', text('ye-final'), '932,445원');
eq('기본 지방소득세', text('ye-local'), '93,245원');
ok('계산 내역 렌더', $('ye-rows').innerHTML.includes('과세표준'));
ok('절세 포인트 렌더', $('ye-tips').innerHTML.includes('연금계좌'));
ok('연금 탭 렌더', $('pn-amount').textContent.trim().length > 0);
ok('계산 내역에 요율 문구', $('ye-tips').innerHTML.includes('9.5%'));

/* 1-b. 광고 안내 UI (2026-12-16 반려 대응: 광고는 명시적 CTA로만) */
ok('광고 카드 기본 숨김(브라우저·미지원)', $('reward-card').hidden === true);
ok('전면 광고 안내 띠 기본 숨김', $('ad-toast').hidden === true);
ok('광고 안내 문구에 CTA 명시', $('ad-notice').textContent.includes('광고 보고 맞춤 참고안 열기'));
ok('광고 안내 문구에 자동 노출 없음 명시', $('ad-notice').textContent.includes('광고가 나오지 않아요'));
ok('리워드 버튼 문구에 광고 표시', $('reward-btn').textContent.includes('📺') && $('reward-btn').textContent.includes('광고'));
ok('리워드 안내는 버튼 바로 아래', $('reward-btn').nextElementSibling === $('reward-hint'));
ok('리워드 안내에 광고 시청 조건 표시', $('reward-hint').textContent.includes('광고 한 편을 끝까지'));

/* 2. 입력 반응: 총급여 8,000만 */
const gross = $('ye-gross');
gross.value = '80000000';
gross.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
ok('총급여 변경 후 재계산', text('ye-amount') !== '1,794,375원');
ok('총급여 힌트 갱신', $('hint-gross').textContent.includes('8,000만'));
ok('세액공제율 13.2% 표시', text('pension-rate-badge').includes('13.2%'));

/* 3. 부양가족 스테퍼 */
const depBefore = Number($('ye-dependents').value);
window.document.querySelector('[data-step="dependents"][data-delta="1"]').dispatchEvent(new window.Event('click', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
eq('부양가족 +1', Number($('ye-dependents').value), depBefore + 1);

/* 4. 기납부세액 직접 입력 → 차액 = 기납부 - 결정세액 */
const prepaid = $('ye-prepaid');
prepaid.value = '3000000';
prepaid.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
eq('기납부 직접 입력 반영', $('hint-prepaid').textContent.includes('3,000,000원'), true);

/* 5. 탭 전환 */
window.document.querySelector('.tab-btn[data-tab="pension"]').dispatchEvent(new window.Event('click', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
ok('연금 패널 활성', $('panel-pension').classList.contains('active'));
ok('연말 패널 비활성', !$('panel-yearend').classList.contains('active'));

/* 6. 연금 입력 반응 (나이 75세·부양가족 1·국민연금 200만·사적 150만) */
window.document
  .querySelector('[data-step="pnDependents"][data-delta="1"]')
  .dispatchEvent(new window.Event('click', { bubbles: true }));
$('pn-age').value = '75';
$('pn-age').dispatchEvent(new window.Event('input', { bubbles: true }));
$('pn-public').value = '2000000';
$('pn-public').dispatchEvent(new window.Event('input', { bubbles: true }));
$('pn-private').value = '1500000';
$('pn-private').dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((r) => setTimeout(r, 40));
eq('나이 표시', text('pn-age-out'), '75세');
eq('월 세후 실수령', text('pn-amount'), '3,141,819원');
ok('1,500만 초과 비교 표시', $('pn-rows').innerHTML.includes('종합과세'));
ok('지역가입자 경고', $('pn-alerts').innerHTML.includes('지역가입자'));

/* 7. 종신형 토글 */
window.document.querySelector('#seg-lifetime button[data-lifetime="true"]').dispatchEvent(new window.Event('click', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
ok('종신형 안내 표시', $('pn-alerts').innerHTML.includes('종신형'));

/* 8. localStorage 저장 확인 */
ok('탭 상태 저장', window.localStorage.getItem('pt_tab') === 'pension');
ok('총급여 저장', window.localStorage.getItem('pt_gross') === '80000000');

if (failures === 0) console.log(`✅ 화면 점검 ${checks}건 모두 통과`);
else {
  console.error(`❌ ${checks}건 중 ${failures}건 실패`);
  process.exitCode = 1;
}
