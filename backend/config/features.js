const parseBooleanFlag = (value) => {
  if (value == null) return null;

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;

  return null;
};

export const isDiscountWaitlistEnabled = (() => {
  const explicitFlag = parseBooleanFlag(process.env.DISCOUNT_WAITLIST_ENABLED);

  if (explicitFlag !== null) {
    return explicitFlag;
  }

  const isProductionRuntime =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.RENDER === "true" ||
    Boolean(process.env.RENDER_EXTERNAL_URL || process.env.RENDER_SERVICE_ID);

  return !isProductionRuntime;
})();

export const getPartPaymentConfig = () => {
  const explicitFlag = parseBooleanFlag(process.env.PART_PAYMENT_ENABLED);
  const enabled = explicitFlag !== null ? explicitFlag : false;

  const parsedDepositPercent = Number(process.env.PART_PAYMENT_DEPOSIT_PERCENT);
  const depositPercent =
    Number.isFinite(parsedDepositPercent) &&
    parsedDepositPercent >= 1 &&
    parsedDepositPercent <= 99
      ? Math.round(parsedDepositPercent)
      : 50;

  const rawFulfillmentMode = String(
    process.env.PART_PAYMENT_FULFILLMENT_MODE || "pickup",
  )
    .trim()
    .toLowerCase();
  const fulfillmentMode = ["pickup", "delivery", "both"].includes(
    rawFulfillmentMode,
  )
    ? rawFulfillmentMode
    : "pickup";

  const pickupLabel =
    String(process.env.PART_PAYMENT_PICKUP_LABEL || "").trim() ||
    "Exhibition Pickup";

  const pickupNote =
    String(process.env.PART_PAYMENT_PICKUP_NOTE || "").trim() ||
    `Pay ${depositPercent}% now to reserve your piece and pay the remaining ${100 - depositPercent}% in person at the exhibition upon pickup, or pay 100% upfront for exhibition pickup with no delivery fee.`;

  return {
    enabled,
    depositPercent,
    fulfillmentMode,
    allowFullPaymentPickup: true,
    pickupLabel,
    pickupNote,
  };
};

export const isPartPaymentEnabled = () => getPartPaymentConfig().enabled;

export const isCodEnabled = () =>
  parseBooleanFlag(process.env.COD_ENABLED) === true;
