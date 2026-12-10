const parseBooleanFlag = (value) => {
  if (value == null) return null;

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;

  return null;
};

export const isDiscountWaitlistEnabled = (() => {
  const explicitFlag = parseBooleanFlag(
    import.meta.env.VITE_DISCOUNT_WAITLIST_ENABLED,
  );

  if (explicitFlag !== null) {
    return explicitFlag;
  }

  return import.meta.env.DEV;
})();

export const defaultPartPaymentConfig = {
  enabled:
    parseBooleanFlag(import.meta.env.VITE_PART_PAYMENT_ENABLED) === true,
  depositPercent: 50,
  fulfillmentMode: "pickup",
  allowFullPaymentPickup: true,
  pickupLabel:
    String(import.meta.env.VITE_PART_PAYMENT_PICKUP_LABEL || "").trim() ||
    "Exhibition Pickup",
  pickupNote:
    "Pay 50% now to reserve your piece and pay the remaining 50% in person at the exhibition upon pickup, or pay 100% upfront for exhibition pickup with no delivery fee.",
};
