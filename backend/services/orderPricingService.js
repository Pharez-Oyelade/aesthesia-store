import mongoose from "mongoose";
import productModel from "../models/productModel.js";
import {
  getPartPaymentConfig,
  isDiscountWaitlistEnabled,
} from "../config/features.js";
import { resolveDiscountForCode } from "./discountService.js";
import { calculateOrderShipping } from "./shippingService.js";
import {
  getOrderItemSetPiece,
  isSetPieceSoldOut,
  resolveProductOptionImages,
  resolveProductOptionPricing,
} from "../utils/setPieceHelpers.js";

export const PLUS_SIZE_FEE = 20000;
export const PLUS_SIZE_THRESHOLD = 18;
export const CUSTOM_COLOR_OPTION = "Custom Color";
export const CUSTOM_COLOR_FEE = 20000;

export const isPlusSize = (size) => {
  const numericSize = parseInt(size, 10);
  return !Number.isNaN(numericSize) && numericSize >= PLUS_SIZE_THRESHOLD;
};

export const isCustomColor = (color) =>
  typeof color === "string" &&
  color.trim().toLowerCase() === CUSTOM_COLOR_OPTION.toLowerCase();

export const normalizePaymentPlan = (value) =>
  String(value || "full").trim().toLowerCase() === "part" ? "part" : "full";

export const normalizeFulfillmentMethod = (value) =>
  String(value || "delivery").trim().toLowerCase() === "pickup"
    ? "pickup"
    : "delivery";

const getLineProductId = (item) =>
  item?._id || item?.productId || item?.itemId || item?.id || null;

/**
 * Authoritative server-side order pricing, eligibility, shipping, discount,
 * and part-payment deposit calculator. Never trusts client-submitted prices.
 */
export async function calculateAuthoritativeOrder({
  items = [],
  address = {},
  discountCode = "",
  paymentPlan = "full",
  fulfillmentMethod = "delivery",
} = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      success: false,
      statusCode: 400,
      message: "Order must contain at least one item",
    };
  }

  const normalizedPlan = normalizePaymentPlan(paymentPlan);
  const normalizedFulfillment = normalizeFulfillmentMethod(fulfillmentMethod);
  const partPaymentConfig = getPartPaymentConfig();

  // Extract and validate product IDs
  const productIds = [];
  for (const item of items) {
    const rawId = getLineProductId(item);
    const idStr = rawId ? String(rawId).trim() : "";
    if (!idStr || !mongoose.Types.ObjectId.isValid(idStr)) {
      return {
        success: false,
        statusCode: 400,
        message: "Order contains an invalid product reference",
      };
    }
    productIds.push(idStr);
  }

  const uniqueIds = [...new Set(productIds)];
  const products = await productModel.find({ _id: { $in: uniqueIds } }).lean();
  const productsById = new Map(products.map((p) => [String(p._id), p]));

  let itemsSubtotal = 0;
  let totalPlusSizeFee = 0;
  let totalCustomColorFee = 0;
  const normalizedItems = [];
  const ineligiblePartPaymentProducts = [];

  for (const rawItem of items) {
    const idStr = String(getLineProductId(rawItem)).trim();
    const product = productsById.get(idStr);

    if (!product) {
      return {
        success: false,
        statusCode: 400,
        message: "One or more products in your cart are no longer available",
      };
    }

    if (product.soldOut) {
      return {
        success: false,
        statusCode: 400,
        message: `"${product.name}" is currently sold out`,
      };
    }

    const quantity = Number(rawItem?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return {
        success: false,
        statusCode: 400,
        message: `Invalid quantity for "${product.name}"`,
      };
    }

    const size = String(rawItem?.size || "").trim();
    const color = String(rawItem?.color || "").trim();
    const setPiece = getOrderItemSetPiece(rawItem);
    const { unitPrice, pieceLabel } = resolveProductOptionPricing(
      product,
      setPiece,
    );

    if (isSetPieceSoldOut(product, setPiece)) {
      return {
        success: false,
        statusCode: 400,
        message: `"${product.name}" (${pieceLabel || setPiece}) is currently sold out`,
      };
    }

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return {
        success: false,
        statusCode: 400,
        message: `Invalid price configuration for "${product.name}"`,
      };
    }

    const plusSizeFeePerUnit = isPlusSize(size) ? PLUS_SIZE_FEE : 0;
    const customColorFeePerUnit = isCustomColor(color) ? CUSTOM_COLOR_FEE : 0;

    const lineSubtotal = unitPrice * quantity;
    const linePlusSize = plusSizeFeePerUnit * quantity;
    const lineCustomColor = customColorFeePerUnit * quantity;
    const lineTotal = lineSubtotal + linePlusSize + lineCustomColor;

    itemsSubtotal += lineSubtotal;
    totalPlusSizeFee += linePlusSize;
    totalCustomColorFee += lineCustomColor;

    if (!product.partPaymentEnabled) {
      if (!ineligiblePartPaymentProducts.includes(product.name)) {
        ineligiblePartPaymentProducts.push(product.name);
      }
    }

    normalizedItems.push({
      _id: String(product._id),
      name: product.name,
      price: unitPrice,
      image: resolveProductOptionImages(product, setPiece).slice(0, 1),
      size,
      color,
      setPiece: pieceLabel || setPiece || "",
      additionalNotes: String(rawItem?.additionalNotes || "").trim(),
      measurements:
        rawItem?.measurements && typeof rawItem.measurements === "object"
          ? rawItem.measurements
          : {},
      note: String(rawItem?.customColorNote || rawItem?.note || "").trim(),
      customColorNote: String(
        rawItem?.customColorNote || rawItem?.note || "",
      ).trim(),
      plusSizeFee: plusSizeFeePerUnit,
      customColorFee: customColorFeePerUnit,
      partPaymentEnabled: Boolean(product.partPaymentEnabled),
      lineTotal,
      quantity,
    });
  }

  // Enforce exhibition / part-payment & pickup eligibility rules
  const requiresExhibitionEligibility =
    normalizedPlan === "part" || normalizedFulfillment === "pickup";

  if (requiresExhibitionEligibility) {
    if (!partPaymentConfig.enabled) {
      return {
        success: false,
        statusCode: 400,
        message:
          "Exhibition pickup and part payment are not currently available.",
      };
    }

    if (ineligiblePartPaymentProducts.length > 0) {
      return {
        success: false,
        statusCode: 400,
        message: `Part payment / exhibition pickup is not available for: ${ineligiblePartPaymentProducts.join(", ")}`,
        ineligibleProducts: ineligiblePartPaymentProducts,
      };
    }

    if (
      normalizedPlan === "part" &&
      partPaymentConfig.fulfillmentMode === "pickup" &&
      normalizedFulfillment !== "pickup"
    ) {
      return {
        success: false,
        statusCode: 400,
        message:
          "Part payment is currently only available with exhibition pickup.",
      };
    }
  }

  // Resolve discount server-side — reject explicitly submitted invalid/expired codes
  // so customers are never silently charged a higher undiscounted amount.
  const trimmedDiscountCode = String(discountCode || "").trim();
  let discount = null;
  if (isDiscountWaitlistEnabled && trimmedDiscountCode) {
    discount = await resolveDiscountForCode({
      code: trimmedDiscountCode,
      items: normalizedItems,
    });

    if (!discount?.success) {
      return {
        success: false,
        statusCode: 400,
        message:
          discount?.message ||
          "Discount code is invalid or expired. Please remove it and try again.",
      };
    }
  }

  const discountAmount = discount?.success
    ? Number(discount.discountAmount) || 0
    : 0;
  const resolvedDiscountCode = discount?.success ? discount.code : null;
  const discountCampaignId = discount?.success ? discount.campaignId : null;
  const isDeliveryFree = Boolean(discount?.success && discount.isDeliveryFree);

  // Authoritative shipping calculation
  const shippingResult = calculateOrderShipping({
    address,
    items: normalizedItems,
    productsById,
    fulfillmentMethod: normalizedFulfillment,
    isDeliveryFree,
  });

  if (!shippingResult.valid) {
    return {
      success: false,
      statusCode: 400,
      message: shippingResult.message || "Invalid shipping destination",
    };
  }

  const shippingFee = shippingResult.shippingFee;
  const preDiscountTotal =
    itemsSubtotal + totalPlusSizeFee + totalCustomColorFee + shippingFee;
  const totalAmount = Math.max(preDiscountTotal - discountAmount, 0);

  if (totalAmount <= 0) {
    return {
      success: false,
      statusCode: 400,
      message: "Order total must be greater than 0",
    };
  }

  // Deposit / split calculation (extra fees included in 50/50 split)
  const depositPercentage =
    normalizedPlan === "part" ? partPaymentConfig.depositPercent : 100;
  const depositAmount =
    normalizedPlan === "part"
      ? Math.ceil((totalAmount * depositPercentage) / 100)
      : totalAmount;
  const balanceDue = Math.max(totalAmount - depositAmount, 0);

  return {
    success: true,
    items: normalizedItems,
    paymentPlan: normalizedPlan,
    fulfillmentMethod: normalizedFulfillment,
    pickupLabel:
      normalizedFulfillment === "pickup" ? partPaymentConfig.pickupLabel : "",
    itemsSubtotal,
    plusSizeFee: totalPlusSizeFee,
    customColorFee: totalCustomColorFee,
    shippingFee,
    isInternational: shippingResult.isInternational,
    discountCode: resolvedDiscountCode,
    discountAmount,
    discountCampaignId,
    isDeliveryFree,
    preDiscountTotal,
    totalAmount,
    depositPercentage,
    depositAmount,
    amountDueNow: depositAmount,
    balanceDue,
  };
}
