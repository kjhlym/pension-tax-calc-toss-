/**
 * 계산 코어 (순수 함수)
 * ------------------------------------------------------------------
 * 화면·네트워크와 분리되어 있어 그대로 테스트할 수 있습니다.
 *   - 연말정산: 근로소득공제 → 소득공제 → 산출세액 → 세액공제 → 환급/추징
 *   - 연금 수령: 공적연금(종합과세) + 사적연금(분리과세/종합과세) + 건강보험
 * 세율·한도는 모두 tax-rules.js 에서 읽습니다.
 */
import { RULES } from './tax-rules.js';

const floorWon = (n) => Math.floor(n);
const clamp0 = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

/** 구간표(base + 초과분 × rate, 상한 cap) 공통 계산 */
function bracketValue(amount, table) {
  const value = clamp0(Number(amount));
  let prev = 0;
  for (const b of table.brackets) {
    if (value <= b.upTo) {
      const raw = b.base + Math.round((value - prev) * b.rate);
      return table.cap == null ? raw : Math.min(raw, table.cap);
    }
    prev = b.upTo;
  }
  const last = table.brackets[table.brackets.length - 1];
  const raw = last.base + Math.round((value - prev) * last.rate);
  return table.cap == null ? raw : Math.min(raw, table.cap);
}

/* ────────────────────────────── 세율 ────────────────────────────── */

/** 과세표준 → 산출세액 (기본세율 6~45%, 원 미만 절사) */
export function basicTax(taxable) {
  const t = clamp0(Number(taxable));
  if (t === 0) return 0;
  for (const b of RULES.basicRate.brackets) {
    if (t <= b.upTo) return Math.max(0, Math.round(t * b.rate) - b.progressive);
  }
  const last = RULES.basicRate.brackets[RULES.basicRate.brackets.length - 1];
  return Math.max(0, Math.round(t * last.rate) - last.progressive);
}

/** 과세표준의 한계세율(표시용) */
export function marginalRate(taxable) {
  const t = clamp0(Number(taxable));
  for (const b of RULES.basicRate.brackets) {
    if (t <= b.upTo) return b.rate;
  }
  return 0.45;
}

/* ─────────────────────── 소득공제 (근로) ────────────────────────── */

/** 근로소득공제 (한도 2,000만 원) */
export function earnedIncomeDeduction(gross) {
  return bracketValue(gross, RULES.earnedIncomeDeduction);
}

/** 인적공제: 본인 + 부양가족 1인당 150만 원 (+ 70세 이상 경로우대 100만 원) */
export function personalDeduction({ dependents = 0, taxpayerAge = null } = {}) {
  const p = RULES.personalDeduction;
  const count = 1 + Math.max(0, Math.floor(dependents));
  let amount = count * p.perPerson;
  if (taxpayerAge != null && taxpayerAge >= p.seniorAge) amount += p.senior;
  return amount;
}

/** 연금보험료공제: 국민연금 근로자 부담분(4.75%), 기준소득월액 상한 반영 */
export function nationalPensionDeduction(gross) {
  const np = RULES.socialInsurance.nationalPension;
  const base = Math.min(clamp0(gross), np.incomeCapMonthly * 12);
  return Math.round(base * np.employee);
}

/** 특별소득공제: 건강보험료 + 노인장기요양보험료 + 고용보험료 (근로자 부담) */
export function healthEmploymentDeduction(gross) {
  const si = RULES.socialInsurance;
  const g = clamp0(gross);
  const health = Math.round(g * si.health.employee);
  const longTermCare = Math.round(health * si.longTermCare.ratioToHealth);
  const employment = Math.round(g * si.employment.employee);
  return { health, longTermCare, employment, total: health + longTermCare + employment };
}

/* ───────────────────── 신용카드 등 소득공제 ─────────────────────── */

/** 카드 공제 기본한도 (2026년: 자녀 수에 따라 가산) */
export function cardDeductionLimit({ gross = 0, children = 0 } = {}) {
  const c = RULES.cardDeduction;
  const key = clamp0(gross) <= c.limitGrossThreshold ? 'low' : 'high';
  const kids = Math.min(2, Math.max(0, Math.floor(children)));
  return c.limits[key][kids];
}

/**
 * 신용카드 등 사용금액 소득공제.
 * 총급여의 25%를 넘는 사용액부터, 공제율이 낮은 신용카드분을 먼저 차감합니다.
 */
export function cardDeduction({ gross = 0, credit = 0, debit = 0, children = 0 } = {}) {
  const c = RULES.cardDeduction;
  const limit = cardDeductionLimit({ gross, children });
  const threshold = clamp0(gross) * c.thresholdRate;
  const creditAmount = clamp0(credit);
  const debitAmount = clamp0(debit);
  const total = creditAmount + debitAmount;

  if (total <= threshold) {
    return {
      threshold,
      limit,
      total,
      eligibleCredit: 0,
      eligibleDebit: 0,
      raw: 0,
      amount: 0,
      remainToThreshold: Math.max(0, threshold - total),
      room: limit,
    };
  }

  const creditUsed = Math.min(creditAmount, threshold);
  const remain = threshold - creditUsed;
  const eligibleCredit = creditAmount - creditUsed;
  const eligibleDebit = Math.max(0, debitAmount - remain);
  const raw = Math.round(eligibleCredit * c.creditRate) + Math.round(eligibleDebit * c.debitRate);
  const amount = floorWon(Math.min(raw, limit));

  return {
    threshold,
    limit,
    total,
    eligibleCredit,
    eligibleDebit,
    raw: floorWon(raw),
    amount,
    remainToThreshold: 0,
    room: Math.max(0, limit - amount),
  };
}

/* ───────────────────────── 세액공제 ─────────────────────────────── */

/** 근로소득세액공제: 산출세액 기준 공제액과 총급여 기준 한도 중 작은 값 */
export function laborTaxCredit(calculatedTax, gross) {
  const c = RULES.laborTaxCredit;
  const tax = clamp0(calculatedTax);
  const g = clamp0(gross);

  const base =
    tax <= c.threshold ? Math.round(tax * c.rateLow) : c.baseHigh + Math.round((tax - c.threshold) * c.rateHigh);
  let limit = c.limits[c.limits.length - 1].floor;
  for (const l of c.limits) {
    if (g <= l.upTo) {
      limit = l.fixed != null ? l.fixed : Math.max(l.floor, l.start - (g - l.from) * l.slope);
      break;
    }
  }
  return Math.max(0, Math.min(floorWon(base), limit));
}

/** 연금계좌 세액공제: 연금저축 600만 + IRP = 900만 원 한도, 15%/12% */
export function pensionAccountCredit({ gross = 0, pensionSavings = 0, irp = 0 } = {}) {
  const c = RULES.pensionAccountCredit;
  const savings = Math.min(clamp0(pensionSavings), c.pensionSavingsCap);
  const subject = Math.min(savings + clamp0(irp), c.totalCap);
  const rate = clamp0(gross) <= c.grossThreshold ? c.rateLow : c.rateHigh;
  const credit = Math.round(subject * rate);
  return {
    subject,
    rate,
    credit,
    withLocal: floorWon(credit * (1 + RULES.localIncomeTaxRate)),
    remainingRoom: Math.max(0, c.totalCap - subject),
    caps: { pensionSavings: c.pensionSavingsCap, total: c.totalCap },
  };
}

/* ───────────────────── 연말정산 전체 계산 ───────────────────────── */

/**
 * @param {object} input
 * @param {number} input.gross 총급여 (연, 원)
 * @param {number} input.dependents 부양가족 수 (본인 제외)
 * @param {number} input.children 20세 이하 자녀 수 (카드 공제 한도용)
 * @param {number} input.pensionSavings 연금저축 납입액 (연)
 * @param {number} input.irp IRP·DC 본인 추가납입액 (연)
 * @param {number} input.creditCard 신용카드 사용액 (연)
 * @param {number} input.debitCard 체크카드·현금영수증 사용액 (연)
 * @param {number|null} input.prepaid 기납부세액 (null 이면 자동 추정)
 */
export function yearEndSettlement({
  gross = 0,
  dependents = 0,
  children = 0,
  pensionSavings = 0,
  irp = 0,
  creditCard = 0,
  debitCard = 0,
  prepaid = null,
} = {}) {
  const g = clamp0(gross);
  const earned = earnedIncomeDeduction(g);
  const earnedIncome = g - earned;
  const personal = personalDeduction({ dependents });
  const pensionDeduction = nationalPensionDeduction(g);
  const specialDeduction = healthEmploymentDeduction(g);
  const card = cardDeduction({ gross: g, credit: creditCard, debit: debitCard, children });
  const pensionCredit = pensionAccountCredit({ gross: g, pensionSavings, irp });

  // 특별소득공제(건강·고용보험료)와 표준세액공제(13만 원)는 택 1 → 유리한 쪽
  const baseIncome = Math.max(0, earnedIncome - personal - pensionDeduction - card.amount);
  const withSpecial = finalize({
    taxable: Math.max(0, baseIncome - specialDeduction.total),
    gross: g,
    pensionCredit: pensionCredit.credit,
    standardCredit: 0,
  });
  const withStandard = finalize({
    taxable: baseIncome,
    gross: g,
    pensionCredit: pensionCredit.credit,
    standardCredit: RULES.standardTaxCredit.worker,
  });
  const chosen = withSpecial.final <= withStandard.final ? withSpecial : withStandard;
  const useSpecial = chosen === withSpecial;

  const prepaidUsed = prepaid == null ? estimatePrepaid({ gross: g, dependents }) : clamp0(prepaid);
  const refund = prepaidUsed - chosen.total;

  const remainingCreditRoom = Math.max(
    0,
    chosen.calculated - chosen.laborCredit - chosen.standardCredit - chosen.pensionApplied,
  );
  // 절세액은 지방소득세(10%) 감소분까지 포함해 보여 줍니다(체감 16.5% / 13.2%).
  const creditWithLocal = pensionCredit.rate * (1 + RULES.localIncomeTaxRate);
  const roomValue = Math.round(pensionCredit.remainingRoom * creditWithLocal);
  const usableValue = Math.round(
    Math.min(pensionCredit.remainingRoom * pensionCredit.rate, remainingCreditRoom) *
      (1 + RULES.localIncomeTaxRate),
  );

  return {
    gross: g,
    earned,
    earnedIncome,
    personal,
    pensionDeduction,
    specialDeduction,
    card,
    pensionCredit,
    option: useSpecial ? 'special' : 'standard',
    taxable: chosen.taxable,
    calculated: chosen.calculated,
    laborCredit: chosen.laborCredit,
    standardCredit: chosen.standardCredit,
    pensionCreditApplied: chosen.pensionApplied,
    pensionCreditLeftOnTable: Math.max(0, pensionCredit.credit - chosen.pensionApplied),
    finalTax: chosen.final,
    localTax: chosen.local,
    totalTax: chosen.total,
    prepaid: prepaidUsed,
    prepaidEstimated: prepaid == null,
    refund,
    savings: {
      pensionRoom: pensionCredit.remainingRoom,
      pensionRoomValue: roomValue,
      pensionRoomUsableValue: usableValue,
      remainingCreditRoom,
      cardRoom: card.room,
      cardRemainToThreshold: card.remainToThreshold,
      cardLimit: card.limit,
    },
    caps: {
      pensionSavings: pensionCredit.caps.pensionSavings,
      pensionTotal: pensionCredit.caps.total,
    },
  };
}

/** 산출세액 · 세액공제 · 결정세액 마무리 */
function finalize({ taxable, gross, pensionCredit, standardCredit }) {
  const calculated = basicTax(taxable);
  const laborCredit = laborTaxCredit(calculated, gross);
  const afterLabor = Math.max(0, calculated - laborCredit - standardCredit);
  const pensionApplied = Math.min(pensionCredit, afterLabor);
  const final = Math.max(0, afterLabor - pensionApplied);
  const local = Math.round(final * RULES.localIncomeTaxRate);
  return {
    taxable,
    calculated,
    laborCredit,
    standardCredit,
    pensionApplied,
    final,
    local,
    total: final + local,
  };
}

/**
 * 기납부세액 자동 추정.
 * 회사가 매달 떼는 간이세액표는 근로소득공제·기본공제·국민연금·표준세액공제 수준을 반영하므로,
 * 카드·연금계좌 공제가 없는 상태의 결정세액을 기납부액으로 봅니다(참고용).
 */
export function estimatePrepaid({ gross = 0, dependents = 0 } = {}) {
  const g = clamp0(gross);
  const earnedIncome = g - earnedIncomeDeduction(g);
  const base = Math.max(0, earnedIncome - personalDeduction({ dependents }) - nationalPensionDeduction(g));
  const special = healthEmploymentDeduction(g);
  const a = finalize({ taxable: Math.max(0, base - special.total), gross: g, pensionCredit: 0, standardCredit: 0 });
  const b = finalize({ taxable: base, gross: g, pensionCredit: 0, standardCredit: RULES.standardTaxCredit.worker });
  return a.final <= b.final ? a.total : b.total;
}

/* ────────────────────── 연금 수령 계산 ─────────────────────────── */

/** 연금소득공제 (한도 900만 원) */
export function pensionIncomeDeduction(total) {
  return bracketValue(total, RULES.pensionIncomeDeduction);
}

/** 사적연금 연금소득세율: 종신형 3.3% / 80세↑ 3.3% / 70~79세 4.4% / 55~69세 5.5% / 55세 미만 16.5% */
export function privatePensionRate({ age = 65, lifetime = false } = {}) {
  const t = RULES.privatePensionTax;
  if (lifetime) return t.lifetimeRate;
  for (const band of t.ageRates) {
    if (age >= band.minAge) return band.rate;
  }
  return t.earlyWithdrawalRate;
}

/**
 * 공적연금(또는 연금소득 합산) 세금.
 * 연금소득공제 → 인적공제 → 기본세율 → 표준세액공제 7만 원(근로소득 없는 종합소득자).
 */
export function pensionIncomeTax({ total = 0, dependents = 0, age = null } = {}) {
  const annual = clamp0(total);
  const deduction = pensionIncomeDeduction(annual);
  const pensionIncome = Math.max(0, annual - deduction);
  const personal = personalDeduction({ dependents, taxpayerAge: age });
  const taxable = Math.max(0, pensionIncome - personal);
  const calculated = basicTax(taxable);
  const standardCredit = Math.min(RULES.standardTaxCredit.nonWorkerGeneral, calculated);
  const final = Math.max(0, calculated - standardCredit);
  const local = Math.round(final * RULES.localIncomeTaxRate);
  return {
    annual,
    deduction,
    pensionIncome,
    personal,
    taxable,
    calculated,
    standardCredit,
    final,
    local,
    total: final + local,
  };
}

/**
 * 실수령 연금: 공적연금 + 사적연금 - 세금 - 건강보험료
 * @param {object} input
 * @param {number} input.age 수령 나이
 * @param {number} input.publicMonthly 국민연금 월 수령액 (세전)
 * @param {number} input.privateMonthly 연금저축·IRP 월 수령액 (세전)
 * @param {number} input.dependents 부양가족 수 (본인 제외)
 * @param {boolean} input.lifetime 종신형 연금(3.3%) 여부
 */
export function pensionTakeHome({
  age = 65,
  publicMonthly = 0,
  privateMonthly = 0,
  dependents = 0,
  lifetime = false,
} = {}) {
  const t = RULES.privatePensionTax;
  const publicAnnual = clamp0(publicMonthly) * 12;
  const privateAnnual = clamp0(privateMonthly) * 12;
  const totalAnnual = publicAnnual + privateAnnual;

  const publicTax = pensionIncomeTax({ total: publicAnnual, dependents, age });
  const rate = privatePensionRate({ age, lifetime });

  // 사적연금 과세: ①연금소득세(분리과세) ②1,500만 원 초과 시 종합과세 선택
  const separatedRate =
    age < t.minAge
      ? t.earlyWithdrawalRate
      : privateAnnual > t.separatedLimit
        ? t.separatedFlatRate
        : rate;
  const separatedPrivateTax = Math.round(privateAnnual * separatedRate);
  const combinedTax =
    age >= t.minAge && privateAnnual > t.separatedLimit
      ? pensionIncomeTax({ total: totalAnnual, dependents, age })
      : null;

  const separatedTotal = publicTax.total + separatedPrivateTax;
  const combinedTotal = combinedTax ? combinedTax.total : null;
  const useCombined = combinedTotal != null && combinedTotal < separatedTotal;

  const taxTotal = useCombined ? combinedTotal : separatedTotal;
  const privateTax = useCombined ? Math.max(0, combinedTotal - publicTax.total) : separatedPrivateTax;

  // 건강보험: 피부양자 소득요건(연 2,000만 원) 판정 후, 초과 시 지역가입자 소득분
  const h = RULES.healthInsurance;
  const dependentPossible = totalAnnual <= h.dependentIncomeLimit;
  const chargeablePublic = publicAnnual * h.publicPensionReflectRate; // 공적연금 50%만 반영
  const monthlyHealth = dependentPossible ? 0 : (chargeablePublic / 12) * h.rate;
  const monthlyLongTermCare = monthlyHealth * (h.ltcRate / h.rate);
  const monthlyHealthTotal = monthlyHealth + monthlyLongTermCare;

  const monthlyTax = taxTotal / 12;
  const monthlyNet = clamp0(publicMonthly) + clamp0(privateMonthly) - monthlyTax - monthlyHealthTotal;

  const nextBand = t.ageRates
    .slice()
    .sort((a, b) => a.minAge - b.minAge)
    .find((band) => band.minAge > age);

  return {
    age,
    lifetime,
    publicAnnual,
    privateAnnual,
    totalAnnual,
    publicTax,
    privateTax,
    privateRate: separatedRate,
    rateSource: lifetime
      ? 'lifetime'
      : age < t.minAge
        ? 'early'
        : privateAnnual > t.separatedLimit
          ? 'over-limit'
          : 'age',
    separatedTotal,
    combinedTotal,
    combinedBreakdown: combinedTax,
    useCombined,
    taxTotal,
    monthlyTax,
    dependentPossible,
    monthlyHealth,
    monthlyLongTermCare,
    monthlyHealthTotal,
    monthlyNet,
    annualNet: monthlyNet * 12,
    thresholds: {
      privateSeparatedLimit: t.separatedLimit,
      privateSeparatedMargin: Math.max(0, t.separatedLimit - privateAnnual),
      dependentIncomeLimit: h.dependentIncomeLimit,
      dependentMargin: Math.max(0, h.dependentIncomeLimit - totalAnnual),
      nextBand: nextBand ? { age: nextBand.minAge, rate: nextBand.rate } : null,
    },
  };
}
