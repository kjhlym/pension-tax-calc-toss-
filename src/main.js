/**
 * 월급·연금 실수령 계산기 — 화면 로직 (2026년 공개 요율·세율표 기준 참고용)
 * ------------------------------------------------------------------
 *   tax-rules.js 2026년 세법·요율 (단일 출처)
 *   calc.js      순수 계산 함수
 *   ads.js       앱인토스 전면형·보상형 광고 어댑터
 *   storage.js   localStorage 안전 래퍼
 *
 * 입력값은 기기 안에서만 계산하고 서버로 보내지 않습니다.
 */
import { RULES } from './tax-rules.js';
import {
  cardDeduction,
  marginalRate,
  pensionTakeHome,
  yearEndSettlement,
} from './calc.js';
import { store } from './storage.js';
import { createAdManager } from './ads.js';

const $ = (id) => document.getElementById(id);

/* ────────────────────────── 표시 도우미 ────────────────────────── */
const fmtWon = (n) => `${Math.round(Number(n) || 0).toLocaleString('ko-KR')}원`;
const fmtNeg = (n) => `-${fmtWon(n)}`;
const pct = (r) => `${(r * 100).toFixed(1).replace(/\.0$/, '')}%`;
const fmtShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 100_000_000) {
    const eok = v / 100_000_000;
    return `${eok.toFixed(2).replace(/0$/, '').replace(/\.$/, '')}억 원`;
  }
  return `${Math.round(v / 10_000).toLocaleString('ko-KR')}만 원`;
};
const num = (value, fallback = 0) => {
  const n = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
};
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ─────────────────────────── 상태 ─────────────────────────────── */
const K = {
  tab: 'pt_tab',
  gross: 'pt_gross',
  dependents: 'pt_dep',
  children: 'pt_children',
  pension: 'pt_pension',
  irp: 'pt_irp',
  credit: 'pt_credit',
  debit: 'pt_debit',
  prepaid: 'pt_prepaid',
  age: 'pt_age',
  public: 'pt_public',
  private: 'pt_private',
  pnDependents: 'pt_pn_dep',
  lifetime: 'pt_lifetime',
  plan: 'pt_plan_date',
};

const DEFAULTS = {
  tab: 'yearend',
  gross: 50_000_000,
  dependents: 1,
  children: 0,
  pensionSavings: 6_000_000,
  irp: 3_000_000,
  creditCard: 15_000_000,
  debitCard: 5_000_000,
  prepaid: null,
  age: 65,
  publicMonthly: 1_000_000,
  privateMonthly: 500_000,
  pnDependents: 0,
  lifetime: false,
};

const storedNumber = (key, fallback) => {
  const raw = store.get(key, null);
  if (raw === null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

const state = {
  tab: store.get(K.tab, DEFAULTS.tab),
  gross: storedNumber(K.gross, DEFAULTS.gross),
  dependents: storedNumber(K.dependents, DEFAULTS.dependents),
  children: storedNumber(K.children, DEFAULTS.children),
  pensionSavings: storedNumber(K.pension, DEFAULTS.pensionSavings),
  irp: storedNumber(K.irp, DEFAULTS.irp),
  creditCard: storedNumber(K.credit, DEFAULTS.creditCard),
  debitCard: storedNumber(K.debit, DEFAULTS.debitCard),
  prepaid: store.get(K.prepaid, '') === '' ? null : storedNumber(K.prepaid, null),
  age: storedNumber(K.age, DEFAULTS.age),
  publicMonthly: storedNumber(K.public, DEFAULTS.publicMonthly),
  privateMonthly: storedNumber(K.private, DEFAULTS.privateMonthly),
  pnDependents: storedNumber(K.pnDependents, DEFAULTS.pnDependents),
  lifetime: store.get(K.lifetime, 'false') === 'true',
};

const save = (key, value) => store.set(K[key], value == null ? '' : value);

/* ─────────────────────── 입력 요소 연결 ───────────────────────── */
const AMOUNT_FIELDS = [
  ['ye-gross', 'gross'],
  ['ye-pension', 'pensionSavings'],
  ['ye-irp', 'irp'],
  ['ye-credit', 'creditCard'],
  ['ye-debit', 'debitCard'],
  ['pn-public', 'publicMonthly'],
  ['pn-private', 'privateMonthly'],
];
const COUNT_FIELDS = [
  ['ye-dependents', 'dependents', 10],
  ['ye-children', 'children', 6],
  ['pn-dependents', 'pnDependents', 10],
];

function setInputValues() {
  $('ye-gross').value = state.gross;
  $('ye-dependents').value = state.dependents;
  $('ye-children').value = state.children;
  $('ye-pension').value = state.pensionSavings;
  $('ye-irp').value = state.irp;
  $('ye-credit').value = state.creditCard;
  $('ye-debit').value = state.debitCard;
  $('ye-prepaid').value = state.prepaid == null ? '' : state.prepaid;
  $('pn-age').value = state.age;
  $('pn-public').value = state.publicMonthly;
  $('pn-private').value = state.privateMonthly;
  $('pn-dependents').value = state.pnDependents;
}

function bindInputs() {
  for (const [id, key] of AMOUNT_FIELDS) {
    const el = $(id);
    el.addEventListener('input', () => {
      state[key] = Math.max(0, num(el.value, 0));
      save(key, state[key]);
      render();
    });
    el.addEventListener('blur', () => {
      el.value = state[key];
    });
  }

  for (const [id, key, max] of COUNT_FIELDS) {
    const el = $(id);
    el.addEventListener('input', () => {
      state[key] = Math.min(max, Math.max(0, Math.round(num(el.value, 0))));
      save(key, state[key]);
      render();
    });
    el.addEventListener('blur', () => {
      el.value = state[key];
    });
  }

  document.querySelectorAll('[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.step;
      const delta = Number(btn.dataset.delta);
      const max = key === 'children' ? 6 : 10;
      state[key] = Math.min(max, Math.max(0, state[key] + delta));
      save(key, state[key]);
      setInputValues();
      render();
    });
  });

  $('ye-prepaid').addEventListener('input', (event) => {
    const raw = event.target.value.trim();
    state.prepaid = raw === '' ? null : Math.max(0, num(raw, 0));
    save('prepaid', state.prepaid);
    render();
  });

  $('ye-prepaid-reset').addEventListener('click', () => {
    state.prepaid = null;
    save('prepaid', null);
    $('ye-prepaid').value = '';
    render();
  });

  $('pn-age').addEventListener('input', (event) => {
    state.age = Math.min(95, Math.max(50, Math.round(num(event.target.value, 65))));
    save('age', state.age);
    render();
  });

  document.querySelectorAll('#seg-lifetime button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lifetime = btn.dataset.lifetime === 'true';
      save('lifetime', state.lifetime);
      paintLifetimeSeg();
      render();
    });
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      // [광고 없음] 탭 이동은 자유롭게. 전면 광고는 띄우지 않습니다.
      // (2026-12-16 심사 반려: "유저가 예상하기 어려운 시점에 광고가 노출돼요" → 자동 전면 광고 제거,
      //  광고는 아래 보상형 카드의 명시적 CTA로만 재생합니다.)
      switchTab(btn.dataset.tab);
    });
  });
}

/** 광고 상태를 알려 주는 안내 띠(오류·준비 중). 자동으로 광고를 띄우지 않습니다. */
function showAdToast(text) {
  const el = $('ad-toast');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
}

function hideAdToast() {
  const el = $('ad-toast');
  if (el) el.hidden = true;
}

function paintLifetimeSeg() {
  document.querySelectorAll('#seg-lifetime button').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.lifetime === 'true') === state.lifetime);
  });
}

function switchTab(tab) {
  state.tab = tab;
  save('tab', tab);
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `panel-${tab}`);
  });
}

/* ─────────────────────── 렌더 도우미 ──────────────────────────── */
function row(label, value, cls = '') {
  return `<div class="row ${cls}"><span class="k">${label}</span><span class="v">${value}</span></div>`;
}
const group = (label) => `<div class="row-group">${label}</div>`;
const tip = (tone, html) => `<div class="tip ${tone}">${html}</div>`;

/* ─────────────────────── 월급 실수령 참고 렌더 ────────────────────────── */
function renderYearEnd() {
  const r = yearEndSettlement({
    gross: state.gross,
    dependents: state.dependents,
    children: state.children,
    pensionSavings: state.pensionSavings,
    irp: state.irp,
    creditCard: state.creditCard,
    debitCard: state.debitCard,
    prepaid: state.prepaid,
  });

  // 요약
  const isRefund = r.refund >= 0;
  const amountEl = $('ye-amount');
  amountEl.textContent = fmtWon(Math.abs(r.refund));
  amountEl.classList.toggle('is-refund', isRefund);
  amountEl.classList.toggle('is-due', !isRefund);
  $('ye-label').textContent = isRefund ? '예상 차액 (돌려받을 금액)' : '예상 차액 (더 낼 수 있는 금액)';
  $('ye-sub').textContent = `결정세액 ${fmtWon(r.totalTax)} (국세 ${fmtWon(r.finalTax)} + 지방세) · 기납부 ${fmtWon(
    r.prepaid,
  )}${r.prepaidEstimated ? '(추정)' : ''}`;
  $('ye-final').textContent = fmtWon(r.finalTax);
  $('ye-local').textContent = fmtWon(r.localTax);

  // 입력 힌트
  $('hint-gross').textContent = `${fmtShort(r.gross)} · 근로소득공제 ${fmtShort(r.earned)}`;
  $('hint-pension').textContent = `${fmtShort(state.pensionSavings)} (공제 인정 ${fmtShort(
    Math.min(state.pensionSavings, r.caps.pensionSavings),
  )})`;
  $('hint-irp').textContent = `${fmtShort(state.irp)}`;
  $('hint-credit').textContent = `${fmtShort(state.creditCard)}`;
  $('hint-debit').textContent = `${fmtShort(state.debitCard)}`;
  $('hint-prepaid').textContent = r.prepaidEstimated
    ? `자동 추정 ${fmtWon(r.prepaid)} — 원천징수영수증 값으로 고칠 수 있어요`
    : `직접 입력 ${fmtWon(r.prepaid)}`;

  $('pension-rate-badge').textContent = `${pct(r.pensionCredit.rate * (1 + RULES.localIncomeTaxRate))} 공제`;
  const room = r.savings.pensionRoom;
  $('pension-room-line').innerHTML =
    room > 0
      ? `공제 대상 <b>${fmtWon(r.pensionCredit.subject)}</b> · 남은 한도 <b>${fmtWon(room)}</b> (연금저축 600만 · 합산 900만 원)`
      : `공제 대상 <b>${fmtWon(r.pensionCredit.subject)}</b> · 올해 한도를 모두 채웠어요`;

  $('card-limit-badge').textContent = `한도 ${fmtShort(r.card.limit)}`;
  $('card-threshold-line').innerHTML =
    r.card.remainToThreshold > 0
      ? `공제 시작까지 <b>${fmtWon(r.card.remainToThreshold)}</b> 남았어요 (총급여 25% = ${fmtWon(
          r.card.threshold,
        )})`
      : `공제액 <b>${fmtWon(r.card.amount)}</b> · 한도 여유 ${fmtWon(r.savings.cardRoom)}`;

  // 계산 내역
  const rows = [];
  rows.push(group('소득'));
  rows.push(row('총급여', fmtWon(r.gross)));
  rows.push(row('근로소득공제', fmtNeg(r.earned), 'minus'));
  rows.push(row('근로소득금액', fmtWon(r.earnedIncome)));

  rows.push(group('소득공제'));
  rows.push(row(`인적공제 (${1 + state.dependents}명 × 150만)`, fmtNeg(r.personal), 'minus'));
  rows.push(row('국민연금 보험료 (4.75%)', fmtNeg(r.pensionDeduction), 'minus'));
  if (r.option === 'special') {
    rows.push(row('건강·장기요양·고용보험료', fmtNeg(r.specialDeduction.total), 'minus'));
  }
  rows.push(row('신용카드 등 사용액', fmtNeg(r.card.amount), 'minus'));
  rows.push(row('과세표준', fmtWon(r.taxable), 'total'));

  rows.push(group('세액'));
  rows.push(row(`산출세액 (한계세율 ${pct(marginalRate(r.taxable))})`, fmtWon(r.calculated)));
  rows.push(row('근로소득세액공제', fmtNeg(r.laborCredit), 'minus'));
  rows.push(row('연금계좌 세액공제', fmtNeg(r.pensionCreditApplied), 'minus'));
  if (r.standardCredit > 0) rows.push(row('표준세액공제', fmtNeg(r.standardCredit), 'minus'));
  rows.push(row('결정세액 (국세)', fmtWon(r.finalTax), 'total'));
  rows.push(row('지방소득세 (10%)', fmtWon(r.localTax)));
  rows.push(row('기납부세액', fmtWon(r.prepaid)));
  rows.push(
    row(
      isRefund ? '예상 차액 (돌려받을 금액)' : '예상 차액 (더 낼 수 있는 금액)',
      fmtWon(Math.abs(r.refund)),
      `total ${isRefund ? 'emphasis' : 'emphasis-due'}`,
    ),
  );
  $('ye-rows').innerHTML = rows.join('');

  // 참고 포인트
  const tips = [];
  if (room > 0) {
    let msg = `연금계좌에 <b>${fmtWon(room)}</b>을 더 넣으면 세금이 <b>${fmtWon(
      r.savings.pensionRoomValue,
    )}</b> 줄어요(지방소득세 포함 ${pct(r.pensionCredit.rate * 1.1)}). 12월 31일까지 넣으면 올해 공제됩니다.`;
    if (r.savings.pensionRoomUsableValue < r.savings.pensionRoomValue) {
      msg += ` 다만 지금은 낼 세금이 <b>${fmtWon(
        r.savings.remainingCreditRoom,
      )}</b> 남아 실제로 줄어드는 금액은 <b>${fmtWon(r.savings.pensionRoomUsableValue)}</b>까지예요.`;
      tips.push(tip('warn', msg));
    } else {
      tips.push(tip('good', msg));
    }
  } else {
    tips.push(
      tip('info', '올해 연금계좌 <b>900만 원</b>을 모두 채웠어요. 12월 31일을 넘긴 납입분은 내년 공제로 넘어갑니다.'),
    );
  }

  if (r.card.remainToThreshold > 0) {
    tips.push(
      tip(
        'warn',
        `카드로 <b>${fmtWon(r.card.remainToThreshold)}</b>을 더 써야 소득공제가 시작돼요. 총급여의 25%(${fmtWon(
          r.card.threshold,
        )})를 넘는 금액부터 공제됩니다.`,
      ),
    );
  } else if (r.savings.cardRoom > 0) {
    tips.push(
      tip(
        'good',
        `카드 공제 한도가 <b>${fmtWon(r.savings.cardRoom)}</b> 남았어요. 체크카드·현금영수증은 30%로 신용카드(15%)의 두 배씩 쌓입니다.`,
      ),
    );
  } else {
    tips.push(tip('info', '카드 공제 한도를 모두 채웠어요. 더 써도 올해 소득공제는 늘지 않습니다.'));
  }

  if (r.pensionCreditLeftOnTable > 0) {
    tips.push(
      tip(
        'bad',
        `연금계좌 세액공제 <b>${fmtWon(r.pensionCreditLeftOnTable)}</b>은 낼 세금이 모자라 적용되지 못했어요.`,
      ),
    );
  }

  tips.push(
    tip(
      'info',
      `2026년 요율: 국민연금 <b>9.5%</b>(근로자 4.75%) · 건강보험 <b>7.19%</b>(3.595%) · 장기요양 0.9448% · 고용보험 1.8%(0.9%)`,
    ),
  );
  $('ye-tips').innerHTML = tips.join('');

  renderPlan(r);
  return r;
}

/* ─────────────────── 보상형 광고: 내 조건 맞춤 참고안 ───────────────── */
const ads = createAdManager();
let planUnlocked = store.get(K.plan, '') === todayKey();
let lastYearEnd = null;

function renderPlan(r) {
  if (r) lastYearEnd = r;
  const list = $('plan-list');
  const result = r || lastYearEnd;
  if (!planUnlocked || !result) {
    list.hidden = true;
    return;
  }
  const items = [];
  const { savings, pensionCredit } = result;

  if (savings.pensionRoom > 0) {
    items.push({
      t: `연금계좌 ${fmtWon(savings.pensionRoom)} 채우기`,
      d: `세액공제 여력 ${fmtWon(
        Math.min(savings.pensionRoom * pensionCredit.rate, savings.remainingCreditRoom),
      )} · 지방소득세 포함 세금 약 ${fmtWon(savings.pensionRoomUsableValue)} 감소 · 12/31 마감`,
    });
  } else {
    items.push({ t: '연금계좌 한도 소진', d: '900만 원을 채웠습니다. 내년 1월 납입은 2027년 공제로 잡힙니다.' });
  }

  if (state.creditCard >= 1_000_000) {
    const shifted = cardDeduction({
      gross: state.gross,
      credit: state.creditCard - 1_000_000,
      debit: state.debitCard + 1_000_000,
      children: state.children,
    });
    const delta = shifted.amount - result.card.amount;
    items.push({
      t: '신용카드 100만 원을 체크카드로 옮기면',
      d:
        delta > 0
          ? `소득공제 +${fmtWon(delta)} → 세금 약 ${fmtWon(delta * marginalRate(result.taxable) * 1.1)} 감소`
          : '이미 한도에 걸려 추가 효과가 없습니다.',
    });
  }

  if (state.pensionSavings > pensionCredit.caps.pensionSavings) {
    items.push({
      t: '연금저축 600만 원 초과분은 IRP로',
      d: '연금저축만으로는 600만 원까지만 공제됩니다. IRP에 넣으면 합산 900만 원까지 인정됩니다.',
    });
  }

  items.push({
    t: '예상 결과',
    d: `결정세액 ${fmtWon(result.totalTax)} · ${result.refund >= 0 ? '돌려받을 금액' : '더 낼 수 있는 금액'} ${fmtWon(
      Math.abs(result.refund),
    )} · 추가 감소 여지 ${fmtWon(savings.pensionRoomUsableValue)}`,
  });

  list.innerHTML = items
    .map((it) => `<div class="plan-item"><div class="t">${it.t}</div><div class="d">${it.d}</div></div>`)
    .join('');
  list.hidden = false;
}

/* ─────────────── 보상형 광고: 내 조건 맞춤 참고안 ───────────────
 * 2026-12-16 심사 반려("유저가 예상하기 어려운 시점에 광고가 노출돼요") 대응:
 *  - 전면 광고를 자동으로 띄우지 않습니다(탭 이동·입력·계산에는 광고 없음).
 *  - 광고는 이 카드의 '📺 광고 보고 맞춤 참고안 열기' 버튼을 누를 때만, 보상형 한 편만 재생됩니다.
 *  - 버튼 바로 아래 안내 문구로 광고가 언제·얼마나 나오는지 미리 알립니다.
 */

const REWARD_LABEL = '📺 광고 보고 맞춤 참고안 열기';
const REWARD_HINT =
  '광고 한 편을 끝까지 보면 참고안이 열려요. 광고를 중간에 닫아도 계산 결과는 그대로 남아 있고, 참고안은 하루 한 번만 광고로 열 수 있어요.';
const UNLOCKED_HINT =
  '오늘의 참고안이 열려 있어요. 참고안은 하루 한 번, 보상형 광고 한 편으로 열립니다.';

function paintRewardState() {
  const btn = $('reward-btn');
  const hint = $('reward-hint');
  if (!btn) return;
  btn.hidden = Boolean(planUnlocked);
  btn.disabled = false;
  btn.textContent = REWARD_LABEL;
  if (hint) hint.textContent = planUnlocked ? UNLOCKED_HINT : REWARD_HINT;
}

async function initAds() {
  const card = $('reward-card');
  const btn = $('reward-btn');
  const supported = await ads.init();

  if (!supported) {
    // 브라우저 미리보기·광고 미지원 토스 앱: 광고 카드를 숨기고 계산만 제공합니다.
    if (planUnlocked) {
      card.hidden = false;
      paintRewardState();
      renderPlan();
    } else {
      card.hidden = true;
    }
    return;
  }

  card.hidden = false;
  // 광고가 언제 나오는지 앱을 열자마자 알 수 있게 탭 아래 안내를 보입니다.
  const notice = $('ad-notice');
  if (notice) notice.hidden = false;
  ads.preload('rewarded');
  paintRewardState();

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = '광고 여는 중…';
    const rewarded = await ads.showRewarded();
    if (rewarded) {
      planUnlocked = true;
      store.set(K.plan, todayKey());
      renderPlan();
      paintRewardState();
    } else {
      btn.disabled = false;
      btn.textContent = '광고를 볼 수 없어요';
      showAdToast('광고를 재생하지 못했어요. 잠시 후 버튼을 다시 눌러 주세요.');
      setTimeout(() => {
        hideAdToast();
        paintRewardState();
      }, 2200);
    }
  });
}

/* ────────────────────── 실수령 연금 렌더 ──────────────────────── */
function renderPension() {
  const p = pensionTakeHome({
    age: state.age,
    publicMonthly: state.publicMonthly,
    privateMonthly: state.privateMonthly,
    dependents: state.pnDependents,
    lifetime: state.lifetime,
  });

  $('pn-age-out').textContent = `${state.age}세`;
  $('hint-age').textContent =
    state.age < RULES.privatePensionTax.minAge
      ? '55세 미만 인출은 연금소득세가 아닌 기타소득세 16.5%가 적용됩니다'
      : '55세 이상·가입 5년 이상·연금수령한도 내 인출을 가정합니다';

  $('hint-public').textContent = `${fmtShort(state.publicMonthly)} × 12 = ${fmtShort(p.publicAnnual)}`;
  $('hint-private').textContent = `${fmtShort(state.privateMonthly)} × 12 = ${fmtShort(p.privateAnnual)}`;

  $('pn-amount').textContent = fmtWon(p.monthlyNet);
  $('pn-amount').classList.toggle('is-refund', p.monthlyNet > 0);
  $('pn-amount').classList.remove('is-due');
  $('pn-sub').textContent = `세전 ${fmtWon(state.publicMonthly + state.privateMonthly)} · 세금 ${fmtWon(
    p.monthlyTax,
  )} · 건보료 ${fmtWon(p.monthlyHealthTotal)}`;
  $('pn-tax').textContent = fmtWon(p.monthlyTax);
  $('pn-health').textContent = fmtWon(p.monthlyHealthTotal);

  const rows = [];
  rows.push(group('공적연금 (국민연금)'));
  rows.push(row('연 수령액', fmtWon(p.publicAnnual)));
  rows.push(row('연금소득공제', fmtNeg(p.publicTax.deduction), 'minus'));
  rows.push(row('연금소득금액', fmtWon(p.publicTax.pensionIncome)));
  rows.push(row(`인적공제 (${1 + state.pnDependents}명${state.age >= 70 ? ' + 경로우대' : ''})`, fmtNeg(p.publicTax.personal), 'minus'));
  rows.push(row('과세표준', fmtWon(p.publicTax.taxable)));
  rows.push(row(`산출세액 (${pct(marginalRate(p.publicTax.taxable))})`, fmtWon(p.publicTax.calculated)));
  rows.push(row('표준세액공제', fmtNeg(p.publicTax.standardCredit), 'minus'));
  rows.push(row('공적연금 세금 (지방세 포함)', fmtWon(p.publicTax.total), 'total'));

  rows.push(group('사적연금 (연금저축·IRP)'));
  rows.push(row('연 수령액', fmtWon(p.privateAnnual)));
  const rateLabel =
    p.rateSource === 'lifetime'
      ? '종신형 3.3%'
      : p.rateSource === 'early'
        ? '55세 미만 16.5%'
        : p.rateSource === 'over-limit'
          ? '1,500만 초과 16.5%'
          : `나이 세율 ${pct(p.privateRate)}`;
  rows.push(row('적용 세율', rateLabel));
  rows.push(row('사적연금 세금', fmtWon(p.privateTax), 'total'));

  if (p.combinedTotal != null) {
    rows.push(group('1,500만 원 초과: 유리한 과세 선택'));
    rows.push(row('16.5% 분리과세 (공적연금 포함)', fmtWon(p.separatedTotal)));
    rows.push(row('종합과세 (공적연금 포함)', fmtWon(p.combinedTotal)));
    rows.push(
      row(
        '선택',
        p.useCombined ? '종합과세' : '16.5% 분리과세',
        `total ${p.useCombined ? 'emphasis' : 'emphasis-due'}`,
      ),
    );
  }

  rows.push(group('건강보험'));
  rows.push(row('피부양자 소득요건 (연 2,000만)', p.dependentPossible ? '충족' : '초과'));
  if (!p.dependentPossible) {
    rows.push(row('월 건강보험료 (공적연금 50%)', fmtWon(p.monthlyHealth)));
    rows.push(row('월 장기요양보험료', fmtWon(p.monthlyLongTermCare)));
  }
  rows.push(row('월 건보료 합계', fmtWon(p.monthlyHealthTotal)));

  rows.push(group('월 기준'));
  rows.push(row('세전 수령액', fmtWon(state.publicMonthly + state.privateMonthly)));
  rows.push(row('월 세금', fmtNeg(p.monthlyTax), 'minus'));
  rows.push(row('월 건보료', fmtNeg(p.monthlyHealthTotal), 'minus'));
  rows.push(row('월 세후 실수령액', fmtWon(p.monthlyNet), 'total emphasis'));
  rows.push(row('연 세후', fmtWon(p.annualNet)));

  $('pn-rows').innerHTML = rows.join('');

  // 경계선 점검
  const alerts = [];
  if (state.age < RULES.privatePensionTax.minAge) {
    alerts.push(
      tip(
        'bad',
        '55세 미만 인출은 연금소득세(3.3~5.5%)가 아니라 <b>기타소득세 16.5%</b>가 적용됩니다. 55세 이후·가입 5년 이상·연금수령한도 내 인출만 저율과세됩니다.',
      ),
    );
  }

  if (p.privateAnnual > 0) {
    if (p.privateAnnual <= p.thresholds.privateSeparatedLimit) {
      const margin = p.thresholds.privateSeparatedMargin;
      let msg = `사적연금 연 ${fmtWon(p.privateAnnual)}은 1,500만 원 이하라 <b>${pct(
        p.privateRate,
      )}</b> 분리과세로 끝납니다.`;
      if (margin < 3_000_000) {
        msg += ` <b>${fmtWon(margin)}</b>만 더 받아도 1,500만 원을 넘어 16.5% 또는 종합과세로 바뀝니다.`;
        alerts.push(tip('warn', msg));
      } else {
        msg += ` 1,500만 원까지 여유 ${fmtWon(margin)}.`;
        alerts.push(tip('good', msg));
      }
    } else {
      const diff = Math.abs(p.separatedTotal - p.combinedTotal);
      alerts.push(
        tip(
          p.useCombined ? 'good' : 'warn',
          `사적연금이 연 1,500만 원을 넘어 전액이 16.5% 또는 종합과세 대상입니다. 계산 결과 <b>${
            p.useCombined ? '종합과세' : '16.5% 분리과세'
          }</b>가 ${fmtWon(diff)} 유리합니다. 5월 종합소득세 정산에서 선택할 수 있어요.`,
        ),
      );
    }
  }

  if (p.dependentPossible) {
    let msg = `연 소득 합계 ${fmtWon(p.totalAnnual)}으로 피부양자 소득요건(2,000만 원) 이내입니다. 재산세 과세표준 5.4억 원 이하 등 재산요건도 충족해야 건보료가 0원입니다.`;
    if (p.thresholds.dependentMargin < 2_000_000) {
      msg += ` <b>${fmtWon(p.thresholds.dependentMargin)}</b>만 늘어도 지역가입자로 바뀝니다.`;
      alerts.push(tip('warn', msg));
    } else {
      alerts.push(tip('good', msg));
    }
  } else {
    const detail =
      p.publicAnnual > 0
        ? `공적연금의 50%만 반영해 월 건보료 ${fmtWon(p.monthlyHealthTotal)}로 계산했고, 재산분 보험료는 빠져 있습니다.`
        : '사적연금은 건보료 부과 대상이 아니라 소득분 보험료가 0원입니다. 재산분 보험료는 별도로 부과됩니다.';
    alerts.push(
      tip(
        'warn',
        `연 소득 합계 ${fmtWon(p.totalAnnual)}으로 2,000만 원을 넘어 <b>지역가입자</b>로 전환됩니다. ${detail}`,
      ),
    );
  }

  if (p.thresholds.nextBand) {
    const nb = p.thresholds.nextBand;
    const saving =
      p.privateAnnual > 0 && p.privateAnnual <= p.thresholds.privateSeparatedLimit
        ? Math.round(p.privateAnnual * (p.privateRate - nb.rate))
        : null;
    alerts.push(
      tip(
        'info',
        `${nb.age}세가 되면 사적연금 세율이 <b>${pct(nb.rate)}</b>로 낮아집니다${
          saving ? ` (연 약 ${fmtWon(saving)} 감소)` : ''
        }.`,
      ),
    );
  }

  if (state.lifetime) {
    alerts.push(
      tip('info', '종신형 계약은 2026년 1월 1일 이후 수령분부터 4.4% → <b>3.3%</b>로 낮아졌습니다(중도해지 불가 계약).'),
    );
  }

  $('pn-alerts').innerHTML = alerts.join('');
  return p;
}

/* ───────────────────────── 기준 안내 ──────────────────────────── */
function paintFootNotes() {
  const updated = RULES.asOf.replace(/-/g, '.');
  $('sub-line').textContent = `${RULES.year}년 공개 요율·세율표 기준 · 참고용 (${updated} 확인)`;
  $('head-badge').textContent = `${RULES.year}`;

  $('ye-foot').innerHTML = `* ${RULES.year}년 귀속 기준. 근로소득공제·기본세율·근로소득세액공제·연금계좌 세액공제(900만 원)·신용카드 공제(자녀 수별 한도)는 국세청·법령 원문에서 확인했습니다. 4대보험은 국민연금 9.5%(근로자 4.75%), 건강보험 7.19%(3.595%), 장기요양 0.9448%, 고용보험 0.9%를 적용했습니다. 의료비·교육비·기부금·월세·자녀세액공제, 주택자금공제, 부양가족 요건 심사는 반영하지 않은 참고용 계산입니다.`;

  $('pn-foot').innerHTML = `* 공적연금은 연금소득공제(한도 900만 원) → 인적공제 → 기본세율(6~45%) → 표준세액공제 7만 원으로 계산하고 지방소득세 10%를 더했습니다. 사적연금은 55~69세 5.5% / 70~79세 4.4% / 80세 이상·종신형 3.3%로 분리과세하고, 연 1,500만 원을 넘으면 16.5% 분리과세와 종합과세를 비교해 유리한 쪽을 보여 줍니다. 건보료는 피부양자 소득요건(연 2,000만 원) 초과 시 지역가입자 소득분(공적연금 50% × 7.19% + 장기요양 13.14%)만 계산했고 재산분·경감은 빠져 있습니다. 실제 세액은 공단·국세청 고지로 확인하세요.`;
}

/* ─────────────────────────── 실행 ────────────────────────────── */
function render() {
  renderYearEnd();
  renderPension();
}

function boot() {
  setInputValues();
  paintLifetimeSeg();
  paintFootNotes();
  switchTab(state.tab === 'pension' ? 'pension' : 'yearend');
  bindInputs();
  render();
  initAds().catch(() => {});
}

boot();
