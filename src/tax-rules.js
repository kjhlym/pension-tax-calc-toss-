/**
 * 2026년 귀속 세법 · 사회보험 요율 (단일 출처)
 * ------------------------------------------------------------------
 * 검증일 2026-12-14. 값마다 근거를 주석으로 달았고, 자세한 출처 링크는
 * README.md 5장과 research/2026-연말정산-연금-기준-검증.md 에 정리했습니다.
 *
 * 이 파일의 숫자만 고치면 화면과 테스트가 함께 따라갑니다.
 * (구간표는 '그 구간 상한(upTo)'과 '구간 시작점에서의 값(base)'으로 표현합니다.)
 */

export const RULES_2026 = {
  year: 2026,
  asOf: '2026-12-14',

  /* ── 근로소득공제 (소득세법 §47, 한도 2,000만 원) ───────────────── */
  earnedIncomeDeduction: {
    cap: 20_000_000,
    brackets: [
      { upTo: 5_000_000, base: 0, rate: 0.7 },
      { upTo: 15_000_000, base: 3_500_000, rate: 0.4 },
      { upTo: 45_000_000, base: 7_500_000, rate: 0.15 },
      { upTo: 100_000_000, base: 12_000_000, rate: 0.05 },
      { upTo: Infinity, base: 14_750_000, rate: 0.02 },
    ],
  },

  /* ── 종합소득세 기본세율 (소득세법 §55) ─────────────────────────── */
  basicRate: {
    brackets: [
      { upTo: 14_000_000, rate: 0.06, progressive: 0 },
      { upTo: 50_000_000, rate: 0.15, progressive: 1_260_000 },
      { upTo: 88_000_000, rate: 0.24, progressive: 5_760_000 },
      { upTo: 150_000_000, rate: 0.35, progressive: 15_440_000 },
      { upTo: 300_000_000, rate: 0.38, progressive: 19_940_000 },
      { upTo: 500_000_000, rate: 0.4, progressive: 25_940_000 },
      { upTo: 1_000_000_000, rate: 0.42, progressive: 35_940_000 },
      { upTo: Infinity, rate: 0.45, progressive: 65_940_000 },
    ],
  },
  /** 개인지방소득세: 소득세의 10% */
  localIncomeTaxRate: 0.1,

  /* ── 인적공제 ──────────────────────────────────────────────────── */
  personalDeduction: {
    perPerson: 1_500_000, // 기본공제 1인당 150만 원
    senior: 1_000_000, // 경로우대(70세 이상) 100만 원
    seniorAge: 70,
  },

  /* ── 표준세액공제 (소득세법 §59의4⑨) ──────────────────────────── */
  standardTaxCredit: {
    worker: 130_000, // 근로소득자 13만 원
    nonWorkerGeneral: 70_000, // 근로소득 없는 종합소득자 7만 원
  },

  /* ── 근로소득세액공제 (소득세법 §59) ───────────────────────────── */
  laborTaxCredit: {
    rateLow: 0.55, // 산출세액 130만 원 이하
    threshold: 1_300_000,
    baseHigh: 715_000, // 130만 원 초과: 71만 5천 원 +
    rateHigh: 0.3, // 초과분의 30%
    limits: [
      { upTo: 33_000_000, fixed: 740_000 },
      { upTo: 70_000_000, start: 740_000, from: 33_000_000, slope: 0.008, floor: 660_000 },
      { upTo: 120_000_000, start: 660_000, from: 70_000_000, slope: 0.5, floor: 500_000 },
      { upTo: Infinity, start: 500_000, from: 120_000_000, slope: 0.5, floor: 200_000 },
    ],
  },

  /* ── 연금계좌 세액공제 (소득세법 §59의3) ───────────────────────── */
  pensionAccountCredit: {
    pensionSavingsCap: 6_000_000, // 연금저축 600만 원
    totalCap: 9_000_000, // 연금저축 + IRP 합산 900만 원
    rateLow: 0.15, // 총급여 5,500만 원 이하
    rateHigh: 0.12, // 총급여 5,500만 원 초과
    grossThreshold: 55_000_000,
  },

  /* ── 신용카드 등 사용금액 소득공제 (조특법 §126의2, 2026년 개정) ─ */
  cardDeduction: {
    thresholdRate: 0.25, // 총급여의 25% 초과분
    creditRate: 0.15,
    debitRate: 0.3,
    /** 기본한도 [자녀 0명, 1명, 2명 이상] — 2026년 사용분부터 자녀 수 가산 */
    limits: {
      low: [3_000_000, 3_500_000, 4_000_000], // 총급여 7,000만 원 이하
      high: [2_500_000, 2_750_000, 3_000_000], // 총급여 7,000만 원 초과
    },
    limitGrossThreshold: 70_000_000,
  },

  /* ── 연금소득공제 ( 소득세법 §47의2, 한도 900만 원 ) ───────────── */
  pensionIncomeDeduction: {
    cap: 9_000_000,
    brackets: [
      { upTo: 3_500_000, base: 0, rate: 1 },
      { upTo: 7_000_000, base: 3_500_000, rate: 0.4 },
      { upTo: 14_000_000, base: 4_900_000, rate: 0.2 },
      { upTo: Infinity, base: 6_300_000, rate: 0.1 },
    ],
  },

  /* ── 사적연금 연금소득세 (소득세법 §129, 지방소득세 포함) ──────── */
  privatePensionTax: {
    minAge: 55,
    ageRates: [
      { minAge: 80, rate: 0.033 },
      { minAge: 70, rate: 0.044 },
      { minAge: 55, rate: 0.055 },
    ],
    lifetimeRate: 0.033, // 종신계약: 2026.1.1 이후 연금수령분부터 3.3%
    separatedLimit: 15_000_000, // 연 1,500만 원
    separatedFlatRate: 0.165, // 초과 시 선택 분리과세 16.5%
    earlyWithdrawalRate: 0.165, // 55세 미만 등 연금외수령
  },

  /* ── 2026년 4대보험 (근로자 부담) ─────────────────────────────── */
  socialInsurance: {
    nationalPension: {
      total: 0.095,
      employee: 0.0475,
      incomeCapMonthly: 6_590_000, // 2026.7~2027.6 기준소득월액 상한
    },
    health: { total: 0.0719, employee: 0.03595 },
    longTermCare: { total: 0.009448, ratioToHealth: 0.009448 / 0.0719 },
    employment: { total: 0.018, employee: 0.009 },
  },

  /* ── 건강보험 (수급자·지역가입자) ──────────────────────────────── */
  healthInsurance: {
    rate: 0.0719,
    ltcRate: 0.009448,
    dependentIncomeLimit: 20_000_000, // 피부양자 소득요건 연 2,000만 원
    dependentPropertyLimit: 540_000_000, // 재산세 과세표준 5.4억 원
    dependentPropertyUpperLimit: 900_000_000, // 5.4억 초과 9억 이하 + 소득 1,000만 이하
    dependentIncomeWithProperty: 10_000_000,
    propertyPointValue: 211.5, // 2026년 부과점수당 금액
    publicPensionReflectRate: 0.5, // 공적연금은 50%만 반영
    privatePensionCharged: false, // 사적연금은 현행 실무상 부과 제외
  },

  /** 화면 하단에 그대로 노출하는 기준 안내 */
  sources: [
    { name: '소득세법 §47·§47의2·§55·§59·§59의3·§59의4·§129', url: 'https://www.law.go.kr' },
    { name: '국세청 근로소득·연금소득 안내', url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7889' },
    { name: '조세특례제한법 §126의2 (2026년 개정)', url: 'https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1032251007' },
    { name: '국민연금공단 4대보험료율 (2026.1월 기준)', url: 'https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0097M0.do?menuId=MN24001131' },
    { name: '건강보험공단 2026년도 보험료율', url: 'https://www.nhis.or.kr/nhis/etc/20251204_banner_pop01.do' },
    { name: '건강보험 피부양자 소득·재산요건', url: 'https://www.nhis.or.kr/nhis/policy/wbhada07400m01.do' },
  ],
};

export const RULES = RULES_2026;
