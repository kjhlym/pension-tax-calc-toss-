/**
 * 계산 코어 회귀 테스트 (네트워크·화면 불필요)
 * ------------------------------------------------------------------
 * 2026년 귀속 세법·요율의 구간 경계값과, 손으로 계산한 연말정산·연금 사례를 고정값으로 검사합니다.
 * 실행: npm test  (= node scripts/check-calc.mjs)
 */
import {
  basicTax,
  marginalRate,
  earnedIncomeDeduction,
  personalDeduction,
  nationalPensionDeduction,
  healthEmploymentDeduction,
  cardDeduction,
  cardDeductionLimit,
  laborTaxCredit,
  pensionAccountCredit,
  yearEndSettlement,
  estimatePrepaid,
  pensionIncomeDeduction,
  privatePensionRate,
  pensionIncomeTax,
  pensionTakeHome,
} from '../src/calc.js';
import { RULES } from '../src/tax-rules.js';

let checks = 0;
let failures = 0;

function eq(label, actual, expected) {
  checks += 1;
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures += 1;
    console.error(`✗ ${label}\n   기대값: ${e}\n   실제값: ${a}`);
  }
}

function near(label, actual, expected, tolerance = 2) {
  checks += 1;
  if (!(Math.abs(actual - expected) <= tolerance)) {
    failures += 1;
    console.error(`✗ ${label}\n   기대값: ${expected} (±${tolerance})\n   실제값: ${actual}`);
  }
}

function ok(label, condition) {
  checks += 1;
  if (!condition) {
    failures += 1;
    console.error(`✗ ${label}`);
  }
}

/* ─────────────── 1. 기본세율 구간 경계 ─────────────── */
eq('기본세율 0원', basicTax(0), 0);
eq('기본세율 1,400만 원(6%)', basicTax(14_000_000), 840_000);
eq('기본세율 1,400만+1(15%)', basicTax(14_000_001), 840_000);
eq('기본세율 2,000만 원', basicTax(20_000_000), 1_740_000); // 국세청 사례
eq('기본세율 5,000만 원', basicTax(50_000_000), 6_240_000);
eq('기본세율 8,800만 원', basicTax(88_000_000), 15_360_000);
eq('기본세율 1억 5,000만 원', basicTax(150_000_000), 37_060_000);
eq('기본세율 3억 원', basicTax(300_000_000), 94_060_000);
eq('기본세율 5억 원', basicTax(500_000_000), 174_060_000);
eq('기본세율 10억 원', basicTax(1_000_000_000), 384_060_000);
eq('기본세율 11억 원(45%)', basicTax(1_100_000_000), 429_060_000);

// 누진공제 방식이 구간별 누적합과 같은지(독립 검산)
function cumulativeTax(amount) {
  let tax = 0;
  let prev = 0;
  for (const b of RULES.basicRate.brackets) {
    const top = Math.min(amount, b.upTo);
    if (top > prev) tax += (top - prev) * b.rate;
    prev = b.upTo;
    if (amount <= b.upTo) break;
  }
  return Math.floor(tax);
}
for (const amount of [3_000_000, 14_000_000, 27_500_000, 50_000_000, 73_000_000, 150_000_000, 420_000_000]) {
  near(`누진공제=누적합 ${amount.toLocaleString()}`, basicTax(amount), cumulativeTax(amount), 1);
}

eq('한계세율 1,000만', marginalRate(10_000_000), 0.06);
eq('한계세율 1,400만', marginalRate(14_000_000), 0.06);
eq('한계세율 1,400만+1', marginalRate(14_000_001), 0.15);
eq('한계세율 1억', marginalRate(100_000_000), 0.35);
eq('한계세율 12억', marginalRate(1_200_000_000), 0.45);

/* ─────────────── 2. 근로소득공제 구간 ─────────────── */
eq('근로소득공제 400만(70%)', earnedIncomeDeduction(4_000_000), 2_800_000);
eq('근로소득공제 500만', earnedIncomeDeduction(5_000_000), 3_500_000);
eq('근로소득공제 1,500만', earnedIncomeDeduction(15_000_000), 7_500_000);
eq('근로소득공제 3,380만(국세청 사례)', earnedIncomeDeduction(33_800_000), 10_320_000);
eq('근로소득공제 4,500만', earnedIncomeDeduction(45_000_000), 12_000_000);
eq('근로소득공제 5,000만', earnedIncomeDeduction(50_000_000), 12_250_000);
eq('근로소득공제 1억', earnedIncomeDeduction(100_000_000), 14_750_000);
eq('근로소득공제 1억 2,000만', earnedIncomeDeduction(120_000_000), 15_150_000);
eq('근로소득공제 3억 6,250만(한도 도달)', earnedIncomeDeduction(362_500_000), 20_000_000);
eq('근로소득공제 10억(한도 2,000만)', earnedIncomeDeduction(1_000_000_000), 20_000_000);
eq('근로소득공제 0원', earnedIncomeDeduction(0), 0);

/* ─────────────── 3. 인적공제 · 4대보험 ─────────────── */
eq('인적공제 본인만', personalDeduction({}), 1_500_000);
eq('인적공제 본인+2인', personalDeduction({ dependents: 2 }), 4_500_000);
eq('인적공제 70세 경로우대', personalDeduction({ dependents: 0, taxpayerAge: 70 }), 2_500_000);
eq('인적공제 69세는 경로우대 없음', personalDeduction({ dependents: 0, taxpayerAge: 69 }), 1_500_000);
eq('국민연금 5,000만(4.75%)', nationalPensionDeduction(50_000_000), 2_375_000);
eq('국민연금 상한(월 659만×12)', nationalPensionDeduction(100_000_000), Math.round(79_080_000 * 0.0475));

const si = healthEmploymentDeduction(50_000_000);
eq('건강보험료 5,000만(3.595%)', si.health, 1_797_500);
eq('장기요양 5,000만', si.longTermCare, 236_200);
eq('고용보험 5,000만(0.9%)', si.employment, 450_000);
eq('특별소득공제 합계', si.total, 1_797_500 + 236_200 + 450_000);

/* ─────────────── 4. 신용카드 소득공제 ─────────────── */
eq('카드 한도 6,000만·자녀0', cardDeductionLimit({ gross: 60_000_000, children: 0 }), 3_000_000);
eq('카드 한도 6,000만·자녀1', cardDeductionLimit({ gross: 60_000_000, children: 1 }), 3_500_000);
eq('카드 한도 6,000만·자녀2', cardDeductionLimit({ gross: 60_000_000, children: 2 }), 4_000_000);
eq('카드 한도 7,000만(이하 구간)', cardDeductionLimit({ gross: 70_000_000, children: 2 }), 4_000_000);
eq('카드 한도 7,000만+1·자녀0', cardDeductionLimit({ gross: 70_000_001, children: 0 }), 2_500_000);
eq('카드 한도 8,000만·자녀1', cardDeductionLimit({ gross: 80_000_000, children: 1 }), 2_750_000);
eq('카드 한도 8,000만·자녀2', cardDeductionLimit({ gross: 80_000_000, children: 2 }), 3_000_000);

const card1 = cardDeduction({ gross: 60_000_000, credit: 40_000_000, children: 2 });
eq('카드 6,000만·신용4,000만·자녀2 → 375만', card1.amount, 3_750_000);
eq('카드 6,000만·신용4,000만·자녀0 → 한도 300만', cardDeduction({ gross: 60_000_000, credit: 40_000_000 }).amount, 3_000_000);

const card2 = cardDeduction({ gross: 50_000_000, credit: 10_000_000, debit: 10_000_000 });
eq('카드 문턱 차감: 체크 750만×30%', card2.amount, 2_250_000);
eq('카드 문턱', card2.threshold, 12_500_000);

const card3 = cardDeduction({ gross: 50_000_000, credit: 12_500_000 });
eq('카드 사용액=문턱이면 공제 0', card3.amount, 0);
eq('카드 문턱까지 남은 금액 0', card3.remainToThreshold, 0);

const card4 = cardDeduction({ gross: 50_000_000, credit: 5_000_000, debit: 2_000_000 });
eq('카드 문턱 미달 공제 0', card4.amount, 0);
eq('카드 문턱까지 550만 남음', card4.remainToThreshold, 5_500_000);

const card5 = cardDeduction({ gross: 60_000_000, credit: 0, debit: 40_000_000 });
eq('체크카드만 4,000만(30%) → 한도 300만', card5.amount, 3_000_000);
eq('체크카드 raw 750만', card5.raw, 7_500_000);

/* ─────────────── 5. 근로소득세액공제 ─────────────── */
eq('근로세액공제 산출 130만·총급여3,000만', laborTaxCredit(1_300_000, 30_000_000), 715_000);
eq('근로세액공제 산출 200만·총급여6,000만', laborTaxCredit(2_000_000, 60_000_000), 660_000);
eq('근로세액공제 한도 4,000만=68.4만', laborTaxCredit(2_000_000, 40_000_000), 684_000);
eq('근로세액공제 한도 3,300만=74만', laborTaxCredit(5_000_000, 33_000_000), 740_000);
eq('근로세액공제 한도 7,000만=66만', laborTaxCredit(5_000_000, 70_000_000), 660_000);
eq('근로세액공제 한도 7,020만=56만', laborTaxCredit(5_000_000, 70_200_000), 560_000);
eq('근로세액공제 한도 7,120만=50만', laborTaxCredit(5_000_000, 71_200_000), 500_000);
eq('근로세액공제 한도 1억2,000만=50만', laborTaxCredit(5_000_000, 120_000_000), 500_000);
eq('근로세액공제 한도 1억3,000만=20만', laborTaxCredit(5_000_000, 130_000_000), 200_000);
eq('근로세액공제 산출 90만(55%)', laborTaxCredit(900_000, 30_000_000), 495_000);

/* ─────────────── 6. 연금계좌 세액공제 ─────────────── */
eq('연금저축 900만 → 600만까지만', pensionAccountCredit({ gross: 50_000_000, pensionSavings: 9_000_000 }).subject, 6_000_000);
eq('연금저축 600+IRP 400 → 900만', pensionAccountCredit({ gross: 50_000_000, pensionSavings: 6_000_000, irp: 4_000_000 }).subject, 9_000_000);
eq('총급여 5,500만 → 15%', pensionAccountCredit({ gross: 55_000_000, pensionSavings: 9_000_000 }).credit, 900_000);
eq('총급여 5,500만+1 → 12%', pensionAccountCredit({ gross: 55_000_001, pensionSavings: 9_000_000 }).credit, 720_000);
eq('900만 × 15% = 135만', pensionAccountCredit({ gross: 50_000_000, pensionSavings: 6_000_000, irp: 3_000_000 }).credit, 1_350_000);
eq('900만 × 13.2% 체감 118.8만', pensionAccountCredit({ gross: 80_000_000, pensionSavings: 6_000_000, irp: 3_000_000 }).withLocal, 1_188_000);
eq('남은 한도 300만', pensionAccountCredit({ gross: 50_000_000, pensionSavings: 4_000_000, irp: 2_000_000 }).remainingRoom, 3_000_000);

/* ─────────────── 7. 연말정산 전체 (손계산 고정값) ─────────────── */
const ye = yearEndSettlement({
  gross: 50_000_000,
  dependents: 1,
  children: 0,
  pensionSavings: 6_000_000,
  irp: 3_000_000,
  creditCard: 15_000_000,
  debitCard: 5_000_000,
});
eq('연말정산 근로소득공제', ye.earned, 12_250_000);
eq('연말정산 근로소득금액', ye.earnedIncome, 37_750_000);
eq('연말정산 카드공제', ye.card.amount, 1_875_000);
eq('연말정산 특별소득공제 선택', ye.option, 'special');
eq('연말정산 과세표준', ye.taxable, 28_016_300);
eq('연말정산 산출세액', ye.calculated, 2_942_445);
eq('연말정산 근로세액공제(66만 한도)', ye.laborCredit, 660_000);
eq('연말정산 연금계좌공제', ye.pensionCreditApplied, 1_350_000);
eq('연말정산 결정세액', ye.finalTax, 932_445);
eq('연말정산 지방소득세', ye.localTax, 93_245);
eq('연말정산 총부담', ye.totalTax, 1_025_690);
eq('기납부 자동 추정', ye.prepaid, 2_820_065);
eq('예상 환급액', ye.refund, 1_794_375);
eq('연금계좌 남은 한도 0', ye.savings.pensionRoom, 0);
eq('공제 여력(남은 세액)', ye.savings.remainingCreditRoom, 932_445);

// 같은 조건에서 연금계좌를 더 넣으면 환급이 늘어난다
const yeMore = yearEndSettlement({
  gross: 50_000_000,
  dependents: 1,
  pensionSavings: 0,
  irp: 0,
  creditCard: 15_000_000,
  debitCard: 5_000_000,
});
const yeMax = yearEndSettlement({
  gross: 50_000_000,
  dependents: 1,
  pensionSavings: 6_000_000,
  irp: 3_000_000,
  creditCard: 15_000_000,
  debitCard: 5_000_000,
});
ok('연금계좌 납입 시 환급 증가', yeMax.refund > yeMore.refund);
eq('연금계좌 미납입 시 남은 한도 900만', yeMore.savings.pensionRoom, 9_000_000);
eq('추가 납입 절세액(900만×16.5%)', yeMore.savings.pensionRoomValue, 1_485_000);

// 카드·연금이 없으면 자동 추정 기납부액과 결정세액이 같아 환급 0
const yePlain = yearEndSettlement({ gross: 45_000_000, dependents: 2 });
eq('공제 없을 때 환급 0', yePlain.refund, 0);
eq('자동 추정 사용 표시', yePlain.prepaidEstimated, true);

// 기납부세액을 직접 넣으면 그 값으로 환급 계산
const yePaid = yearEndSettlement({ gross: 45_000_000, dependents: 2, prepaid: 1_000_000 });
eq('기납부 직접 입력', yePaid.prepaid, 1_000_000);
eq('환급 = 기납부 - 결정세액', yePaid.refund, 1_000_000 - yePaid.totalTax);

// 총급여가 오르면 결정세액도 오른다(구간 내 단조성)
const a1 = yearEndSettlement({ gross: 30_000_000, dependents: 1 });
const a2 = yearEndSettlement({ gross: 60_000_000, dependents: 1 });
ok('총급여↑ → 세금↑', a2.totalTax > a1.totalTax);
ok('결정세액은 음수 아님', yearEndSettlement({ gross: 12_000_000, dependents: 5 }).finalTax >= 0);

// 저소득 구간: 산출세액보다 세액공제가 커도 0원 아래로 내려가지 않는다
const low = yearEndSettlement({ gross: 20_000_000, dependents: 0, pensionSavings: 9_000_000, creditCard: 20_000_000 });
eq('저소득 결정세액 0원', low.finalTax, 0);
eq('저소득 지방세 0원', low.localTax, 0);
ok('저소득 미적용 공제 표시', low.pensionCreditLeftOnTable >= 0);

eq('estimatePrepaid 0원', estimatePrepaid({ gross: 0 }), 0);

/* ─────────────── 8. 연금소득공제 · 세율 ─────────────── */
eq('연금소득공제 300만', pensionIncomeDeduction(3_000_000), 3_000_000);
eq('연금소득공제 350만', pensionIncomeDeduction(3_500_000), 3_500_000);
eq('연금소득공제 700만', pensionIncomeDeduction(7_000_000), 4_900_000);
eq('연금소득공제 1,200만(국세청 사례)', pensionIncomeDeduction(12_000_000), 5_900_000);
eq('연금소득공제 1,400만', pensionIncomeDeduction(14_000_000), 6_300_000);
eq('연금소득공제 2,000만', pensionIncomeDeduction(20_000_000), 6_900_000);
eq('연금소득공제 4,100만(한도 도달)', pensionIncomeDeduction(41_000_000), 9_000_000);
eq('연금소득공제 5,000만(한도)', pensionIncomeDeduction(50_000_000), 9_000_000);

eq('사적연금 세율 54세(중도)', privatePensionRate({ age: 54 }), 0.165);
eq('사적연금 세율 55세', privatePensionRate({ age: 55 }), 0.055);
eq('사적연금 세율 69세', privatePensionRate({ age: 69 }), 0.055);
eq('사적연금 세율 70세', privatePensionRate({ age: 70 }), 0.044);
eq('사적연금 세율 79세', privatePensionRate({ age: 79 }), 0.044);
eq('사적연금 세율 80세', privatePensionRate({ age: 80 }), 0.033);
eq('종신형 60세 3.3%', privatePensionRate({ age: 60, lifetime: true }), 0.033);

const pit = pensionIncomeTax({ total: 12_000_000, dependents: 0, age: 65 });
eq('공적연금 1,200만 연금소득금액', pit.pensionIncome, 6_100_000);
eq('공적연금 1,200만 과세표준', pit.taxable, 4_600_000);
eq('공적연금 1,200만 산출세액', pit.calculated, 276_000);
eq('공적연금 표준세액공제 7만', pit.standardCredit, 70_000);
eq('공적연금 결정세액', pit.final, 206_000);
eq('공적연금 지방세', pit.local, 20_600);

/* ─────────────── 9. 실수령 연금 (손계산 고정값) ─────────────── */
const p1 = pensionTakeHome({ age: 65, publicMonthly: 1_000_000, privateMonthly: 500_000 });
eq('연금 연간 공적수령액', p1.publicAnnual, 12_000_000);
eq('연금 공적세금 총액', p1.publicTax.total, 226_600);
eq('연금 사적세금(5.5%)', p1.privateTax, 330_000);
eq('연금 총세금', p1.taxTotal, 556_600);
eq('연금 피부양자 가능(1,800만)', p1.dependentPossible, true);
eq('연금 건보료 0', p1.monthlyHealthTotal, 0);
near('연금 월 세후 실수령', p1.monthlyNet, 1_453_617, 1);

const p2 = pensionTakeHome({ age: 75, publicMonthly: 2_000_000, privateMonthly: 1_500_000, dependents: 1 });
eq('연금 2 피부양자 초과', p2.dependentPossible, false);
eq('연금 2 공적세금', p2.publicTax.total, 761_200);
eq('연금 2 사적 분리과세 16.5%', p2.separatedTotal, 3_731_200);
eq('연금 2 종합과세', p2.combinedTotal, 3_322_000);
eq('연금 2 종합과세 선택', p2.useCombined, true);
eq('연금 2 사적세금(차액)', p2.privateTax, 2_560_800);
eq('연금 2 건보료(공적 50%)', Math.round(p2.monthlyHealth), 71_900);
eq('연금 2 장기요양', Math.round(p2.monthlyLongTermCare), 9_448);
near('연금 2 월 세후', p2.monthlyNet, 3_141_819, 1);
eq('연금 2 사적 1,500만 초과', p2.thresholds.privateSeparatedMargin, 0);

const p3 = pensionTakeHome({ age: 60, publicMonthly: 500_000, privateMonthly: 1_300_000 });
eq('연금 3 사적 1,560만 → 16.5% 분리', p3.privateRate, 0.165);
ok('연금 3 종합과세와 비교함', p3.combinedTotal != null);
eq('연금 3 연 소득 2,160만 → 피부양자 불가', p3.dependentPossible, false);

const p4 = pensionTakeHome({ age: 80, publicMonthly: 800_000, privateMonthly: 300_000, lifetime: true });
eq('연금 4 종신 3.3%', p4.privateRate, 0.033);
eq('연금 4 사적 360만×3.3%', p4.privateTax, Math.round(3_600_000 * 0.033));
eq('연금 4 다음 구간 없음', p4.thresholds.nextBand, null);

const p5 = pensionTakeHome({ age: 50, publicMonthly: 0, privateMonthly: 1_000_000 });
eq('55세 미만 인출 16.5%', p5.privateRate, 0.165);
eq('55세 미만 세금', p5.privateTax, Math.round(12_000_000 * 0.165));

const p6 = pensionTakeHome({ age: 65, publicMonthly: 0, privateMonthly: 0 });
eq('수령액 0이면 세후 0', p6.monthlyNet, 0);
ok('음수 없음', p1.monthlyNet > 0 && p2.monthlyNet > 0);

/* ─────────────── 10. 요율 상수 자체 검증 ─────────────── */
eq('2026 국민연금 9.5%', RULES.socialInsurance.nationalPension.total, 0.095);
eq('근로자 4.75%', RULES.socialInsurance.nationalPension.employee, 0.0475);
eq('2026 건강보험 7.19%', RULES.socialInsurance.health.total, 0.0719);
eq('2026 장기요양 0.9448%', RULES.socialInsurance.longTermCare.total, 0.009448);
eq('건보료 대비 장기요양 13.14%', Math.round(RULES.socialInsurance.longTermCare.ratioToHealth * 10000) / 100, 13.14);
eq('피부양자 소득요건 2,000만', RULES.healthInsurance.dependentIncomeLimit, 20_000_000);
eq('사적연금 분리과세 한도 1,500만', RULES.privatePensionTax.separatedLimit, 15_000_000);
eq('연금계좌 한도 900만', RULES.pensionAccountCredit.totalCap, 9_000_000);
eq('연금소득공제 한도 900만', RULES.pensionIncomeDeduction.cap, 9_000_000);

/* ─────────────── 결과 ─────────────── */
if (failures === 0) {
  console.log(`✅ 계산 테스트 ${checks}건 모두 통과`);
} else {
  console.error(`❌ ${checks}건 중 ${failures}건 실패`);
  process.exitCode = 1;
}
