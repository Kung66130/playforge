/**
 * Integer-satang monetary helpers and Section 07 Owner Revenue & Breakeven Calculator.
 * All ledger and order values use integer satang (1 THB = 100 satang) to avoid float drift.
 */

export function bahtToSatang(baht: number): number {
  if (!Number.isFinite(baht)) return 0;
  return Math.round(baht * 100);
}

export function satangToBaht(satang: number): number {
  return satang / 100;
}

export function formatBaht(satang: number, opts?: { alwaysDecimals?: boolean }): string {
  const negative = satang < 0;
  const abs = Math.abs(Math.round(satang));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeFormatted = whole.toLocaleString("en-US");

  const amountStr =
    opts?.alwaysDecimals || frac !== 0
      ? `${wholeFormatted}.${frac.toString().padStart(2, "0")}`
      : wholeFormatted;

  return `${negative ? "-" : ""}฿${amountStr}`;
}

export interface SplitResult {
  totalSatang: number;
  commissionBps: number;
  platformFeeSatang: number;
  sellerNetSatang: number;
}

/**
 * Deterministic rounding guaranteeing platformFeeSatang + sellerNetSatang === totalSatang.
 * Examples at 15% (1500 bps):
 *   4900  (฿49)  -> platform 735  (฿7.35),  seller 4165  (฿41.65)
 *   14900 (฿149) -> platform 2235 (฿22.35), seller 12665 (฿126.65)
 *   49900 (฿499) -> platform 7485 (฿74.85), seller 42415 (฿424.15)
 */
export function computeOrderSplit(totalSatang: number, commissionBps: number): SplitResult {
  const safeTotal = Math.max(0, Math.round(totalSatang));
  const safeBps = Math.max(0, Math.min(10000, Math.round(commissionBps)));
  const platformFeeSatang = Math.round((safeTotal * safeBps) / 10000);
  const sellerNetSatang = safeTotal - platformFeeSatang;
  return {
    totalSatang: safeTotal,
    commissionBps: safeBps,
    platformFeeSatang,
    sellerNetSatang,
  };
}

export interface PaymentChannelConfig {
  id: string;
  label: string;
  sharePct: number; // e.g. 65
  percentFee: number; // e.g. 1.65 (%)
  fixedFeeBaht: number; // e.g. 0 or 10 THB
  feeBearer: "platform" | "seller";
}

export interface OwnerCalculatorInput {
  priceBaht: number;
  monthlyUnits: number;
  commissionPct: number;
  refundUnits: number;
  monthlyFixedCostBaht: number;
  variableCostPerUnitBaht: number;
  channels: PaymentChannelConfig[];
}

export interface OwnerCalculatorResult {
  priceSatang: number;
  monthlyUnits: number;
  refundUnits: number;
  netUnits: number;
  refundRatePct: number;
  gmvGrossSatang: number;
  refundedGmvSatang: number;
  gmvNetSatang: number;
  grossPlatformCommissionSatang: number;
  netPlatformCommissionSatang: number;
  totalSellerGrossBeforeChannelFeeSatang: number;
  totalPlatformPaymentFeeSatang: number;
  totalSellerPaymentFeeSatang: number;
  totalVariableCostSatang: number;
  monthlyFixedCostSatang: number;
  // Per-unit metrics (exact Section 07 formulas)
  avgCommissionAfterRefundPerUnitSatang: number;
  platformPaymentFeePerUnitSatang: number;
  variableCostPerUnitSatang: number;
  contributionMarginPerUnitSatang: number;
  breakevenUnitsPerMonth: number | null;
  breakevenMessage: string;
  monthlyPlatformNetAfterAllCostsSatang: number;
  normalizedChannelShares: { id: string; label: string; effectiveSharePct: number; feePerTxSatang: number; bearer: "platform" | "seller" }[];
  warnings: string[];
}

/**
 * Implements Section 07 Owner Revenue & Breakeven Calculator:
 * - Contribution margin per unit = avg platform commission after refunds - platform-borne payment fee per unit - other variable cost per unit
 * - Breakeven units/month = ceil(monthly fixed cost / contribution margin per unit)
 * - If contribution margin <= 0, returns null with explicit no-breakeven message
 * - Checks low-price game edge case where fixed per-transaction fees erode platform margin
 */
export function calculateOwnerEconomics(input: OwnerCalculatorInput): OwnerCalculatorResult {
  const priceSatang = Math.max(0, bahtToSatang(input.priceBaht));
  const monthlyUnits = Math.max(0, Math.round(input.monthlyUnits));
  const refundUnits = Math.max(0, Math.min(monthlyUnits, Math.round(input.refundUnits)));
  const netUnits = Math.max(0, monthlyUnits - refundUnits);
  const refundRatePct = monthlyUnits > 0 ? (refundUnits / monthlyUnits) * 100 : 0;

  const commissionBps = Math.max(0, Math.min(10000, Math.round(input.commissionPct * 100)));
  const monthlyFixedCostSatang = Math.max(0, bahtToSatang(input.monthlyFixedCostBaht));
  const variableCostPerUnitSatang = Math.max(0, bahtToSatang(input.variableCostPerUnitBaht));

  const perOrderSplit = computeOrderSplit(priceSatang, commissionBps);

  const gmvGrossSatang = priceSatang * monthlyUnits;
  const refundedGmvSatang = priceSatang * refundUnits;
  const gmvNetSatang = gmvGrossSatang - refundedGmvSatang;

  const grossPlatformCommissionSatang = perOrderSplit.platformFeeSatang * monthlyUnits;
  const netPlatformCommissionSatang = perOrderSplit.platformFeeSatang * netUnits;
  const totalSellerGrossBeforeChannelFeeSatang = perOrderSplit.sellerNetSatang * netUnits;

  const totalShare = input.channels.reduce((acc, c) => acc + Math.max(0, c.sharePct), 0);
  const normalizedChannelShares = input.channels.map((ch) => {
    const effectiveSharePct =
      totalShare > 0 ? (Math.max(0, ch.sharePct) / totalShare) * 100 : 0;
    const pctFeeSatang = Math.round((priceSatang * Math.max(0, ch.percentFee)) / 100);
    const fixedFeeSatang = Math.max(0, bahtToSatang(ch.fixedFeeBaht));
    return {
      id: ch.id,
      label: ch.label,
      effectiveSharePct,
      feePerTxSatang: pctFeeSatang + fixedFeeSatang,
      bearer: ch.feeBearer,
    };
  });

  // Payment fees are typically incurred per processed order (even if later refunded)
  const weightedPlatformFeePerUnitFloat = normalizedChannelShares.reduce(
    (sum, ch) =>
      sum + (ch.bearer === "platform" ? ch.feePerTxSatang * (ch.effectiveSharePct / 100) : 0),
    0
  );
  const weightedSellerFeePerUnitFloat = normalizedChannelShares.reduce(
    (sum, ch) =>
      sum + (ch.bearer === "seller" ? ch.feePerTxSatang * (ch.effectiveSharePct / 100) : 0),
    0
  );

  const platformPaymentFeePerUnitSatang = Math.round(weightedPlatformFeePerUnitFloat);
  const totalPlatformPaymentFeeSatang = Math.round(weightedPlatformFeePerUnitFloat * monthlyUnits);
  const totalSellerPaymentFeeSatang = Math.round(weightedSellerFeePerUnitFloat * monthlyUnits);
  const totalVariableCostSatang = variableCostPerUnitSatang * monthlyUnits;

  // Per-unit average commission after refund ratio
  const retentionRatio = monthlyUnits > 0 ? netUnits / monthlyUnits : 1;
  const avgCommissionAfterRefundPerUnitSatang = Math.round(
    perOrderSplit.platformFeeSatang * retentionRatio
  );

  const contributionMarginPerUnitSatang =
    avgCommissionAfterRefundPerUnitSatang -
    platformPaymentFeePerUnitSatang -
    variableCostPerUnitSatang;

  let breakevenUnitsPerMonth: number | null = null;
  let breakevenMessage = "";

  if (contributionMarginPerUnitSatang <= 0) {
    breakevenUnitsPerMonth = null;
    breakevenMessage =
      "ไม่มีจุดคุ้มทุนภายใต้สมมติฐานนี้ เนื่องจากส่วนเหลือต่อชุดไม่เป็นบวก";
  } else if (monthlyFixedCostSatang === 0) {
    breakevenUnitsPerMonth = 0;
    breakevenMessage = "คุ้มทุนตั้งแต่ชุดแรก (ต้นทุนคงที่รายเดือนเป็น ฿0)";
  } else {
    breakevenUnitsPerMonth = Math.ceil(monthlyFixedCostSatang / contributionMarginPerUnitSatang);
    breakevenMessage = `ต้องขายอย่างน้อย ${breakevenUnitsPerMonth.toLocaleString("en-US")} ชุด/เดือน เพื่อคุ้มทุนคงที่รายเดือน`;
  }

  const monthlyPlatformNetAfterAllCostsSatang =
    netPlatformCommissionSatang -
    totalPlatformPaymentFeeSatang -
    totalVariableCostSatang -
    monthlyFixedCostSatang;

  const warnings: string[] = [];
  if (Math.abs(totalShare - 100) > 0.01 && input.channels.length > 0) {
    warnings.push(
      `สัดส่วนช่องทางชำระรวมกันได้ ${totalShare.toFixed(1)}% ระบบได้ปรับสัดส่วนเทียบเป็น 100% ให้อัตโนมัติ`
    );
  }
  const hasFixedFeePlatformChannel = input.channels.some(
    (c) => c.feeBearer === "platform" && c.fixedFeeBaht > 0 && c.sharePct > 0
  );
  if (hasFixedFeePlatformChannel && priceSatang <= 5900) {
    warnings.push(
      "คำเตือนเกมราคาต่ำ: มีค่าธรรมเนียมคงที่ต่อรายการที่แพลตฟอร์มรับผิดชอบ ซึ่งอาจทำให้ส่วนเหลือต่อชุดติดลบหรือบางมากในเกมราคาต่ำกว่า ฿59"
    );
  }
  if (contributionMarginPerUnitSatang <= 0) {
    warnings.push(
      "ส่วนเหลือต่อชุดไม่เป็นบวก แนะนำปรับอัตราคอมมิชชัน ผู้รับภาระค่าธรรมเนียม หรือกำหนดราคาขั้นต่ำต่อรายการ"
    );
  }

  return {
    priceSatang,
    monthlyUnits,
    refundUnits,
    netUnits,
    refundRatePct,
    gmvGrossSatang,
    refundedGmvSatang,
    gmvNetSatang,
    grossPlatformCommissionSatang,
    netPlatformCommissionSatang,
    totalSellerGrossBeforeChannelFeeSatang,
    totalPlatformPaymentFeeSatang,
    totalSellerPaymentFeeSatang,
    totalVariableCostSatang,
    monthlyFixedCostSatang,
    avgCommissionAfterRefundPerUnitSatang,
    platformPaymentFeePerUnitSatang,
    variableCostPerUnitSatang,
    contributionMarginPerUnitSatang,
    breakevenUnitsPerMonth,
    breakevenMessage,
    monthlyPlatformNetAfterAllCostsSatang,
    normalizedChannelShares,
    warnings,
  };
}
