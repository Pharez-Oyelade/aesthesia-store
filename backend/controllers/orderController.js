import crypto from "crypto";
import axios from "axios";
import { customAlphabet } from "nanoid";
import validator from "validator";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import subscriberModel from "../models/subscriberModel.js";
import campaignModel from "../models/campaignModel.js";
import {
  getPartPaymentConfig,
  isCodEnabled,
  isDiscountWaitlistEnabled,
} from "../config/features.js";
import { resolveDiscountForCode } from "../services/discountService.js";
import {
  calculateAuthoritativeOrder,
  normalizeFulfillmentMethod,
  normalizePaymentPlan,
} from "../services/orderPricingService.js";
import {
  sendBalancePaymentReceiptEmail,
  sendNewOrderAdminNotification,
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
} from "../services/emailService.js";

const generateRefSuffix = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  8,
);
const generatePickupSuffix = customAlphabet(
  "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
  6,
);

// Paystack strictly allows only alphanumeric characters, '-', '.', and '=' in transaction references
const createPaymentReference = (prefix = "AEST") =>
  `${prefix}-${Date.now()}-${generateRefSuffix()}`;

const createPickupCode = () => `AEST-${generatePickupSuffix()}`;

const CANONICAL_STATUS_MAP = {
  "pending payment": "Pending Payment",
  "order placed": "Order Placed",
  "order received": "Order Received",
  pending: "Pending",
  processing: "Processing",
  processed: "Processed",
  "ready for pickup": "Ready for Pickup",
  shipped: "Shipped",
  delivered: "Delivered",
  "picked up": "Picked Up",
  cancelled: "Cancelled",
  needs_recovery: "NEEDS_RECOVERY",
};

const VALID_BALANCE_METHODS = ["cash", "pos", "bank_transfer", "paystack"];

const validateContactAndAddress = (address, fulfillmentMethod, pickupLabel = "") => {
  if (!address || typeof address !== "object") {
    return { valid: false, message: "Contact information is required" };
  }

  const firstName = String(address.firstName || "").trim();
  const lastName = String(address.lastName || "").trim();
  const email = String(address.email || "").trim().toLowerCase();
  const phone = String(address.phone || "").trim();

  if (!firstName || !lastName) {
    return { valid: false, message: "First name and last name are required" };
  }
  if (!email || !validator.isEmail(email)) {
    return { valid: false, message: "Please provide a valid email address" };
  }
  if (!phone) {
    return { valid: false, message: "Phone number is required" };
  }

  if (fulfillmentMethod === "pickup") {
    return {
      valid: true,
      normalizedAddress: {
        firstName,
        lastName,
        email,
        phone,
        country: "Nigeria",
        state: "",
        city: "",
        street: "",
        deliveryLocation: pickupLabel || "Exhibition Pickup",
      },
    };
  }

  const country = String(address.country || "").trim();
  const street = String(address.street || "").trim();
  const city = String(address.city || "").trim();
  const state = String(address.state || "").trim();
  const deliveryLocation = String(address.deliveryLocation || "").trim();

  if (!country || !street || !city) {
    return {
      valid: false,
      message: "Please fill in all required delivery address fields",
    };
  }

  if (country === "Nigeria" && (!state || !deliveryLocation)) {
    return {
      valid: false,
      message: "Please select a state and delivery area for Nigerian delivery",
    };
  }

  return {
    valid: true,
    normalizedAddress: {
      firstName,
      lastName,
      email,
      phone,
      country,
      state: country === "Nigeria" ? state : "",
      city,
      street,
      deliveryLocation: country === "Nigeria" ? deliveryLocation : "",
    },
  };
};

const resolveCustomerEmail = async (order) => {
  if (order?.isGuest) {
    return order.guestEmail || order.address?.email || null;
  }
  if (order?.userId) {
    try {
      const user = await userModel.findById(order.userId).select("email").lean();
      if (user?.email) return user.email;
    } catch (error) {
      console.error("Failed to lookup user email:", error.message);
    }
  }
  return order?.address?.email || order?.guestEmail || null;
};

const markDiscountCodeUsedAtomically = async (code) => {
  if (!code) return;
  try {
    const subscriber = await subscriberModel.findOneAndUpdate(
      { code, status: { $ne: "used" } },
      { status: "used", usedAt: new Date() },
      { new: false },
    );

    if (subscriber) {
      await campaignModel.findByIdAndUpdate(subscriber.campaignId, {
        $inc: { usageCount: 1 },
      });
      return;
    }

    // Only increment multi-use campaign counter if no subscriber owns this code
    const existingSubscriber = await subscriberModel
      .findOne({ code })
      .select("_id")
      .lean();
    if (!existingSubscriber) {
      await campaignModel.findOneAndUpdate(
        { code, usageType: "multi-use" },
        { $inc: { usageCount: 1 } },
      );
    }
  } catch (discountError) {
    console.error("Failed to mark discount code as used:", discountError.message);
  }
};

const verifyPaystackTransactionWithRetry = async (reference) => {
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 1000;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const paystackRes = await axios.get(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          },
          timeout: 10000,
        },
      );
      return paystackRes.data?.data || null;
    } catch (error) {
      lastError = error;
      console.error(
        `Paystack verification attempt ${attempt} failed:`,
        error.message,
      );
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAY * attempt),
        );
      }
    }
  }

  const err = new Error(
    `Unable to verify payment after retries: ${lastError?.message || "unknown error"}`,
  );
  err.code = lastError?.code;
  throw err;
};

const buildOrderSummaryPayload = (order) => {
  const totalAmount = Number(order.totalAmount) || Number(order.amount) || 0;
  const amountPaid =
    typeof order.amountPaid === "number"
      ? order.amountPaid
      : order.payment
        ? totalAmount
        : 0;
  const balanceDue =
    typeof order.balanceDue === "number"
      ? order.balanceDue
      : Math.max(totalAmount - amountPaid, 0);

  return {
    orderId: order._id,
    pickupCode: order.pickupDetails?.pickupCode || null,
    pickupLabel: order.pickupDetails?.eventLabel || "",
    fulfillmentMethod: order.fulfillmentMethod || "delivery",
    paymentPlan: order.paymentPlan || "full",
    paymentStatus:
      order.paymentStatus || (order.payment ? "paid" : "unpaid"),
    status: order.status,
    totalAmount,
    amountPaid,
    balanceDue,
    depositPercentage: order.depositPercentage || 100,
  };
};

/**
 * Shared idempotent confirmation handler used by both POST /paystack/verify
 * and POST /webhook/paystack. Uses an atomic conditional update on the pending
 * payment entry so concurrent calls never double-credit or double-email.
 */
export const confirmOrderPayment = async ({
  reference,
  paymentData,
  source = "verify",
  deferNotifications = false,
}) => {
  if (!paymentData || paymentData.status !== "success") {
    return {
      success: false,
      statusCode: 400,
      message: `Payment ${paymentData?.status || "failed"}. Please try again.`,
    };
  }

  const currency = String(paymentData.currency || "").toUpperCase();
  if (currency !== "NGN") {
    return {
      success: false,
      statusCode: 400,
      message: `Unsupported payment currency: ${currency || "unknown"}`,
    };
  }

  const existingOrder = await orderModel.findOne({
    $or: [{ "payments.reference": reference }, { paymentReference: reference }],
  });

  if (!existingOrder) {
    return { success: false, notFound: true, message: "Order not found" };
  }

  const paymentEntry = Array.isArray(existingOrder.payments)
    ? existingOrder.payments.find((p) => p.reference === reference)
    : null;

  // Legacy order or already-confirmed payment entry
  if (!paymentEntry) {
    return {
      success: true,
      alreadyProcessed: true,
      order: existingOrder,
    };
  }

  if (paymentEntry.status === "success") {
    return {
      success: true,
      alreadyProcessed: true,
      order: existingOrder,
    };
  }

  const expectedKobo = Math.round(Number(paymentEntry.amount) * 100);
  const paidKobo = Number(paymentData.amount);
  if (!Number.isFinite(paidKobo) || paidKobo < expectedKobo) {
    console.error(
      `Underpayment detected (${source})! Reference: ${reference}, Expected: ${expectedKobo}, Paid: ${paidKobo}`,
    );
    return {
      success: false,
      statusCode: 400,
      underpaid: true,
      message: "Payment amount mismatch. Please contact support.",
    };
  }

  const confirmedNaira = Math.round(paidKobo) / 100;
  const previousPaid = (existingOrder.payments || [])
    .filter((p) => p.status === "success" && p.reference !== reference)
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const totalOrderAmount =
    Number(existingOrder.totalAmount) || Number(existingOrder.amount) || confirmedNaira;
  const newAmountPaid = previousPaid + confirmedNaira;
  const newBalanceDue = Math.max(totalOrderAmount - newAmountPaid, 0);
  const newPaymentStatus = newBalanceDue === 0 ? "paid" : "partially_paid";
  const nextOrderStatus =
    existingOrder.status === "Pending Payment"
      ? "Order Placed"
      : existingOrder.status;

  const sanitizedPaystackData = {
    reference: paymentData.reference,
    amount: paymentData.amount,
    currency: paymentData.currency,
    transactionDate: paymentData.transaction_date,
    channel: paymentData.channel,
    metadata: paymentData.metadata || null,
  };

  const paidAt = paymentData.paid_at
    ? new Date(paymentData.paid_at)
    : new Date();

  const updatedOrder = await orderModel.findOneAndUpdate(
    {
      _id: existingOrder._id,
      payments: { $elemMatch: { reference, status: "pending" } },
    },
    {
      $set: {
        "payments.$.status": "success",
        "payments.$.amount": confirmedNaira,
        "payments.$.paidAt": paidAt,
        "payments.$.recordedBy": source,
        "payments.$.paystackData": sanitizedPaystackData,
        amountPaid: newAmountPaid,
        balanceDue: newBalanceDue,
        paymentStatus: newPaymentStatus,
        payment: newBalanceDue === 0,
        status: nextOrderStatus,
        paystackData: sanitizedPaystackData,
      },
    },
    { new: true },
  );

  // Another concurrent handler already confirmed this payment
  if (!updatedOrder) {
    const freshOrder = await orderModel.findById(existingOrder._id);
    return {
      success: true,
      alreadyProcessed: true,
      order: freshOrder || existingOrder,
    };
  }

  // Side effects run ONLY for the single winner of the atomic transition
  if (updatedOrder.discountCode) {
    await markDiscountCodeUsedAtomically(updatedOrder.discountCode);
  }

  if (!updatedOrder.isGuest && updatedOrder.userId) {
    try {
      await userModel.findByIdAndUpdate(updatedOrder.userId, { cartData: {} });
    } catch (cartError) {
      console.error("Error clearing cart:", cartError.message);
    }
  }

  const sendNotifications = async () => {
    try {
      const emailTo = await resolveCustomerEmail(updatedOrder);
      if (emailTo) {
        await sendOrderConfirmationEmail({ to: emailTo, order: updatedOrder });
        await orderModel.findByIdAndUpdate(updatedOrder._id, {
          $set: { "notificationsSent.confirmationEmailAt": new Date() },
        });
      }
    } catch (emailError) {
      console.error("Order confirmation email error:", emailError.message);
    }

    try {
      await sendNewOrderAdminNotification({ order: updatedOrder });
      await orderModel.findByIdAndUpdate(updatedOrder._id, {
        $set: { "notificationsSent.adminAlertAt": new Date() },
      });
    } catch (adminError) {
      console.error("Admin order notification error:", adminError.message);
    }
  };

  if (!deferNotifications) {
    await sendNotifications();
  }

  return {
    success: true,
    alreadyProcessed: false,
    order: updatedOrder,
    ...(deferNotifications ? { dispatchNotifications: sendNotifications } : {}),
  };
};

// Public payment configuration endpoint
const getPaymentConfig = async (req, res) => {
  res.json({
    success: true,
    partPayment: getPartPaymentConfig(),
  });
};

// Server-side Paystack payment initialization (creates pending order & Paystack access_code)
const initializePaystackOrder = async (req, res) => {
  let pendingOrder = null;
  try {
    const {
      userId,
      items,
      address,
      discountCode = "",
      paymentPlan = "full",
      fulfillmentMethod = "delivery",
    } = req.body;
    const isGuest = req.isGuest || false;

    if (!isGuest && !userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required",
      });
    }

    const normalizedPlan = normalizePaymentPlan(paymentPlan);
    const normalizedFulfillment = normalizeFulfillmentMethod(fulfillmentMethod);
    const partPaymentConfig = getPartPaymentConfig();

    const contactValidation = validateContactAndAddress(
      address,
      normalizedFulfillment,
      partPaymentConfig.pickupLabel,
    );
    if (!contactValidation.valid) {
      return res.status(400).json({
        success: false,
        message: contactValidation.message,
      });
    }

    const pricing = await calculateAuthoritativeOrder({
      items,
      address: contactValidation.normalizedAddress,
      discountCode,
      paymentPlan: normalizedPlan,
      fulfillmentMethod: normalizedFulfillment,
    });

    if (!pricing.success) {
      return res.status(pricing.statusCode || 400).json({
        success: false,
        message: pricing.message,
        ...(pricing.ineligibleProducts && {
          ineligibleProducts: pricing.ineligibleProducts,
        }),
      });
    }

    const reference = createPaymentReference("AEST");
    const paymentType = pricing.paymentPlan === "part" ? "deposit" : "full";
    const pickupCode =
      pricing.fulfillmentMethod === "pickup" ? createPickupCode() : undefined;

    const orderPayload = {
      userId: isGuest ? null : userId,
      items: pricing.items,
      address: contactValidation.normalizedAddress,
      amount: pricing.totalAmount,
      itemsSubtotal: pricing.itemsSubtotal,
      plusSizeFee: pricing.plusSizeFee,
      customColorFee: pricing.customColorFee,
      shippingFee: pricing.shippingFee,
      totalAmount: pricing.totalAmount,
      depositPercentage: pricing.depositPercentage,
      depositAmount: pricing.depositAmount,
      amountPaid: 0,
      balanceDue: pricing.totalAmount,
      discountCode: pricing.discountCode,
      discountAmount: pricing.discountAmount,
      discountCampaignId: pricing.discountCampaignId,
      fulfillmentMethod: pricing.fulfillmentMethod,
      pickupDetails:
        pricing.fulfillmentMethod === "pickup"
          ? {
              eventLabel: pricing.pickupLabel,
              pickupCode,
              pickedUpAt: null,
            }
          : { eventLabel: "", pickedUpAt: null },
      paymentPlan: pricing.paymentPlan,
      paymentStatus: "unpaid",
      paymentMethod: "paystack",
      payment: false,
      paymentReference: reference,
      status: "Pending Payment",
      payments: [
        {
          type: paymentType,
          amount: pricing.amountDueNow,
          currency: "NGN",
          method: "paystack",
          status: "pending",
          reference,
          recordedBy: "system",
          note:
            pricing.paymentPlan === "part"
              ? `${pricing.depositPercentage}% upfront deposit`
              : "Full order payment",
        },
      ],
      date: Date.now(),
      isGuest,
      guestEmail: isGuest ? contactValidation.normalizedAddress.email : null,
    };

    pendingOrder = new orderModel(orderPayload);
    await pendingOrder.save();

    const paystackInitRes = await axios.post(
      "https://api.paystack.co/transaction/initialize",
      {
        email: contactValidation.normalizedAddress.email,
        amount: Math.round(pricing.amountDueNow * 100),
        currency: "NGN",
        reference,
        metadata: {
          orderId: String(pendingOrder._id),
          paymentType,
          paymentPlan: pricing.paymentPlan,
          fulfillmentMethod: pricing.fulfillmentMethod,
          pickupCode: pickupCode || null,
          isGuest,
          userId: isGuest ? null : String(userId),
        },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      },
    );

    const initData = paystackInitRes.data?.data;
    if (!paystackInitRes.data?.status || !initData?.access_code) {
      throw new Error(
        paystackInitRes.data?.message || "Failed to initialize Paystack checkout",
      );
    }

    return res.json({
      success: true,
      accessCode: initData.access_code,
      authorizationUrl: initData.authorization_url,
      reference,
      orderId: pendingOrder._id,
      pickupCode: pickupCode || null,
      pickupLabel: pricing.pickupLabel,
      paymentPlan: pricing.paymentPlan,
      fulfillmentMethod: pricing.fulfillmentMethod,
      totalAmount: pricing.totalAmount,
      amountDueNow: pricing.amountDueNow,
      balanceDue: pricing.balanceDue,
      depositPercentage: pricing.depositPercentage,
      shippingFee: pricing.shippingFee,
      discountAmount: pricing.discountAmount,
    });
  } catch (error) {
    console.error("Initialize Paystack order error:", error?.response?.data || error.message);

    // Clean up orphaned pending order if Paystack initialization failed
    if (pendingOrder?._id) {
      try {
        await orderModel.findByIdAndDelete(pendingOrder._id);
      } catch (cleanupError) {
        console.error("Failed to clean up pending order:", cleanupError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message:
        error?.response?.data?.message ||
        "Unable to initialize payment right now. Please try again.",
    });
  }
};

// Verify a server-initialized Paystack payment after checkout completion
const verifyPaystackOrder = async (req, res) => {
  try {
    const { reference } = req.body;

    if (!reference || typeof reference !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid payment reference",
      });
    }

    let paymentData;
    try {
      paymentData = await verifyPaystackTransactionWithRetry(reference);
    } catch (verifyError) {
      return res.status(502).json({
        success: false,
        message:
          "Unable to verify payment right now. Please contact support with reference: " +
          reference,
        reference,
      });
    }

    const result = await confirmOrderPayment({
      reference,
      paymentData,
      source: "verify",
    });

    if (!result.success) {
      return res.status(result.statusCode || 400).json({
        success: false,
        message: result.message || "Order verification failed",
        reference,
      });
    }

    return res.json({
      success: true,
      message: result.alreadyProcessed
        ? "Order already processed"
        : "Order placed successfully",
      isDuplicate: Boolean(result.alreadyProcessed),
      ...buildOrderSummaryPayload(result.order),
    });
  } catch (error) {
    console.error("Verify Paystack order error:", error);
    return res.status(500).json({
      success: false,
      message:
        "An error occurred while confirming your order. Please contact support if payment was deducted.",
      reference: req.body?.reference,
    });
  }
};

// Placing an order with cash on delivery (gated behind COD_ENABLED feature flag)
const placeOrder = async (req, res) => {
  if (!isCodEnabled()) {
    return res.status(403).json({
      success: false,
      message: "Cash on delivery is currently disabled. Please pay via Paystack.",
    });
  }

  try {
    const { userId, items, address, discountCode = "" } = req.body;
    const isGuest = req.isGuest || false;

    if (!isGuest && !userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required",
      });
    }

    const contactValidation = validateContactAndAddress(address, "delivery");
    if (!contactValidation.valid) {
      return res.status(400).json({
        success: false,
        message: contactValidation.message,
      });
    }

    const pricing = await calculateAuthoritativeOrder({
      items,
      address: contactValidation.normalizedAddress,
      discountCode,
      paymentPlan: "full",
      fulfillmentMethod: "delivery",
    });

    if (!pricing.success) {
      return res.status(pricing.statusCode || 400).json({
        success: false,
        message: pricing.message,
      });
    }

    const newOrder = new orderModel({
      userId: isGuest ? null : userId,
      items: pricing.items,
      address: contactValidation.normalizedAddress,
      amount: pricing.totalAmount,
      itemsSubtotal: pricing.itemsSubtotal,
      plusSizeFee: pricing.plusSizeFee,
      customColorFee: pricing.customColorFee,
      shippingFee: pricing.shippingFee,
      totalAmount: pricing.totalAmount,
      depositPercentage: 100,
      depositAmount: pricing.totalAmount,
      amountPaid: 0,
      balanceDue: pricing.totalAmount,
      discountCode: pricing.discountCode,
      discountAmount: pricing.discountAmount,
      discountCampaignId: pricing.discountCampaignId,
      fulfillmentMethod: "delivery",
      paymentPlan: "full",
      paymentStatus: "unpaid",
      paymentMethod: "cod",
      payment: false,
      date: Date.now(),
      isGuest,
      guestEmail: isGuest ? contactValidation.normalizedAddress.email : null,
    });

    await newOrder.save();

    if (pricing.discountCode) {
      await markDiscountCodeUsedAtomically(pricing.discountCode);
    }

    if (!isGuest && userId) {
      try {
        await userModel.findByIdAndUpdate(userId, { cartData: {} });
      } catch (error) {
        console.error("Error clearing cart:", error.message);
      }
    }

    try {
      const emailTo = await resolveCustomerEmail(newOrder);
      if (emailTo) {
        await sendOrderConfirmationEmail({ to: emailTo, order: newOrder });
      }
    } catch (emailError) {
      console.error("Email error:", emailError.message);
    }

    res.json({ success: true, message: "Order Placed", orderId: newOrder._id });

    try {
      await sendNewOrderAdminNotification({ order: newOrder });
    } catch (error) {
      console.error("Failed to send admin notification:", error.message);
    }
  } catch (error) {
    console.error("Order placement error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to place order. Please try again.",
    });
  }
};

// Legacy Paystack endpoint — hardened with authoritative server-side pricing
// for graceful backward compatibility during frontend deployments.
const placeOrderPaystack = async (req, res) => {
  try {
    const {
      userId,
      items,
      address,
      reference,
      discountCode = "",
      paymentPlan = "full",
      fulfillmentMethod = "delivery",
    } = req.body;
    const isGuest = req.isGuest || false;

    if (!reference || typeof reference !== "string") {
      return res.json({ success: false, message: "Invalid payment reference" });
    }

    // If this reference was created via initializePaystackOrder, delegate directly
    const initializedOrder = await orderModel.findOne({
      $or: [{ "payments.reference": reference }, { paymentReference: reference }],
    });

    if (initializedOrder) {
      if (
        initializedOrder.paymentStatus === "paid" ||
        initializedOrder.paymentStatus === "partially_paid" ||
        initializedOrder.payment
      ) {
        return res.json({
          success: true,
          message: "Order already processed",
          isDuplicate: true,
          ...buildOrderSummaryPayload(initializedOrder),
        });
      }

      const paymentData = await verifyPaystackTransactionWithRetry(reference);
      const confirmed = await confirmOrderPayment({
        reference,
        paymentData,
        source: "verify",
      });
      if (!confirmed.success) {
        return res.json({
          success: false,
          message: confirmed.message,
          reference,
        });
      }
      return res.json({
        success: true,
        message: confirmed.alreadyProcessed
          ? "Order already processed"
          : "Order placed successfully",
        isDuplicate: Boolean(confirmed.alreadyProcessed),
        ...buildOrderSummaryPayload(confirmed.order),
      });
    }

    if (!isGuest && !userId) {
      return res.json({
        success: false,
        message: "User authentication required",
      });
    }

    const normalizedPlan = normalizePaymentPlan(paymentPlan);
    const normalizedFulfillment = normalizeFulfillmentMethod(fulfillmentMethod);
    const partPaymentConfig = getPartPaymentConfig();

    const contactValidation = validateContactAndAddress(
      address,
      normalizedFulfillment,
      partPaymentConfig.pickupLabel,
    );
    if (!contactValidation.valid) {
      return res.json({ success: false, message: contactValidation.message });
    }

    const pricing = await calculateAuthoritativeOrder({
      items,
      address: contactValidation.normalizedAddress,
      discountCode,
      paymentPlan: normalizedPlan,
      fulfillmentMethod: normalizedFulfillment,
    });

    if (!pricing.success) {
      return res.json({ success: false, message: pricing.message });
    }

    let paymentData;
    try {
      paymentData = await verifyPaystackTransactionWithRetry(reference);
    } catch {
      return res.json({
        success: false,
        message:
          "Unable to verify payment. Please contact support with reference: " +
          reference,
        reference,
      });
    }

    if (!paymentData || paymentData.status !== "success") {
      return res.json({
        success: false,
        message: `Payment ${paymentData?.status || "failed"}. Please try again.`,
      });
    }

    if (String(paymentData.currency || "").toUpperCase() !== "NGN") {
      return res.json({
        success: false,
        message: "Unsupported payment currency. Please contact support.",
      });
    }

    const expectedKobo = Math.round(pricing.amountDueNow * 100);
    if (Number(paymentData.amount) < expectedKobo) {
      console.error(
        `Underpayment detected (legacy endpoint)! Expected: ${expectedKobo}, Paid: ${paymentData.amount}`,
      );
      return res.json({
        success: false,
        message: "Payment amount mismatch. Please contact support.",
      });
    }

    const confirmedAmount = Math.round(Number(paymentData.amount)) / 100;
    const balanceDue = Math.max(pricing.totalAmount - confirmedAmount, 0);
    const paymentStatus = balanceDue === 0 ? "paid" : "partially_paid";
    const pickupCode =
      pricing.fulfillmentMethod === "pickup" ? createPickupCode() : undefined;

    const sanitizedPaystackData = {
      reference: paymentData.reference,
      amount: paymentData.amount,
      currency: paymentData.currency,
      transactionDate: paymentData.transaction_date,
      channel: paymentData.channel,
      metadata: paymentData.metadata || null,
    };

    const newOrder = new orderModel({
      userId: isGuest ? null : userId,
      items: pricing.items,
      address: contactValidation.normalizedAddress,
      amount: pricing.totalAmount,
      itemsSubtotal: pricing.itemsSubtotal,
      plusSizeFee: pricing.plusSizeFee,
      customColorFee: pricing.customColorFee,
      shippingFee: pricing.shippingFee,
      totalAmount: pricing.totalAmount,
      depositPercentage: pricing.depositPercentage,
      depositAmount: pricing.depositAmount,
      amountPaid: confirmedAmount,
      balanceDue,
      discountCode: pricing.discountCode,
      discountAmount: pricing.discountAmount,
      discountCampaignId: pricing.discountCampaignId,
      fulfillmentMethod: pricing.fulfillmentMethod,
      pickupDetails:
        pricing.fulfillmentMethod === "pickup"
          ? { eventLabel: pricing.pickupLabel, pickupCode, pickedUpAt: null }
          : { eventLabel: "", pickedUpAt: null },
      paymentPlan: pricing.paymentPlan,
      paymentStatus,
      paymentMethod: "paystack",
      payment: balanceDue === 0,
      paymentReference: reference,
      paystackData: sanitizedPaystackData,
      payments: [
        {
          type: pricing.paymentPlan === "part" ? "deposit" : "full",
          amount: confirmedAmount,
          currency: "NGN",
          method: "paystack",
          status: "success",
          reference,
          recordedBy: "verify",
          paidAt: new Date(),
          paystackData: sanitizedPaystackData,
        },
      ],
      date: Date.now(),
      isGuest,
      guestEmail: isGuest ? contactValidation.normalizedAddress.email : null,
    });

    await newOrder.save();

    if (pricing.discountCode) {
      await markDiscountCodeUsedAtomically(pricing.discountCode);
    }

    if (!isGuest && userId) {
      try {
        await userModel.findByIdAndUpdate(userId, { cartData: {} });
      } catch (error) {
        console.error("Error clearing cart:", error.message);
      }
    }

    try {
      const emailTo = await resolveCustomerEmail(newOrder);
      if (emailTo) {
        await sendOrderConfirmationEmail({ to: emailTo, order: newOrder });
      }
    } catch (emailError) {
      console.error("Email error:", emailError.message);
    }

    res.json({
      success: true,
      message: "Order placed successfully",
      ...buildOrderSummaryPayload(newOrder),
    });

    try {
      await sendNewOrderAdminNotification({ order: newOrder });
    } catch (error) {
      console.error("Failed to send admin notification:", error.message);
    }
  } catch (error) {
    console.error("Order processing error:", error);

    if (error.code === 11000) {
      const existingOrder = await orderModel.findOne({
        $or: [
          { "payments.reference": req.body.reference },
          { paymentReference: req.body.reference },
        ],
      });
      return res.json({
        success: true,
        message: "Order already processed",
        isDuplicate: true,
        ...(existingOrder
          ? buildOrderSummaryPayload(existingOrder)
          : { orderId: null }),
      });
    }

    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      return res.json({
        success: false,
        message:
          "Network error. Please contact support if payment was deducted.",
        reference: req.body.reference,
      });
    }

    res.json({
      success: false,
      message:
        "An error occurred. Please contact support if payment was deducted.",
    });
  }
};

// Admin: record in-person / balance payment for part-payment orders
const recordBalancePayment = async (req, res) => {
  try {
    const {
      orderId,
      amount,
      method = "pos",
      note = "",
      reference = "",
      markPickedUp = true,
    } = req.body;

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Order ID is required",
      });
    }

    const normalizedMethod = String(method || "").trim().toLowerCase();
    if (!VALID_BALANCE_METHODS.includes(normalizedMethod)) {
      return res.status(400).json({
        success: false,
        message: `Invalid payment method. Allowed: ${VALID_BALANCE_METHODS.join(", ")}`,
      });
    }

    const order = await orderModel.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const totalOrderAmount = Number(order.totalAmount) || Number(order.amount) || 0;
    const currentAmountPaid =
      typeof order.amountPaid === "number"
        ? order.amountPaid
        : order.payment
          ? totalOrderAmount
          : 0;
    const currentBalanceDue =
      typeof order.balanceDue === "number"
        ? order.balanceDue
        : Math.max(totalOrderAmount - currentAmountPaid, 0);

    if (currentBalanceDue <= 0) {
      return res.status(400).json({
        success: false,
        message: "This order has no remaining balance due.",
      });
    }

    const paymentAmount =
      amount !== undefined && amount !== null && amount !== ""
        ? Number(amount)
        : currentBalanceDue;

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be greater than 0",
      });
    }

    if (paymentAmount > currentBalanceDue) {
      return res.status(400).json({
        success: false,
        message: `Payment amount (₦${paymentAmount.toLocaleString()}) exceeds remaining balance (₦${currentBalanceDue.toLocaleString()})`,
      });
    }

    const balanceRef =
      String(reference || "").trim() || createPaymentReference("BAL");

    const paymentEntry = {
      type: "balance",
      amount: paymentAmount,
      currency: "NGN",
      method: normalizedMethod,
      status: "success",
      reference: balanceRef,
      recordedBy: "admin",
      note: String(note || "").trim(),
      paidAt: new Date(),
    };

    const newAmountPaid = currentAmountPaid + paymentAmount;
    const newBalanceDue = Math.max(totalOrderAmount - newAmountPaid, 0);
    const isNowFullyPaid = newBalanceDue === 0;

    const setFields = {
      totalAmount: totalOrderAmount,
      amountPaid: newAmountPaid,
      balanceDue: newBalanceDue,
      paymentStatus: isNowFullyPaid ? "paid" : "partially_paid",
      payment: isNowFullyPaid,
    };

    if (markPickedUp && isNowFullyPaid) {
      if (order.fulfillmentMethod === "pickup") {
        setFields.status = "Picked Up";
        setFields["pickupDetails.pickedUpAt"] = new Date();
      } else {
        setFields.status = "Delivered";
      }
    }

    // Atomic conditional update prevents double-recording if two admins click simultaneously
    const concurrencyFilter = {
      _id: order._id,
      $or: [
        { balanceDue: currentBalanceDue },
        { balanceDue: { $exists: false }, payment: false },
      ],
    };

    const updatedOrder = await orderModel.findOneAndUpdate(
      concurrencyFilter,
      {
        $set: setFields,
        $push: { payments: paymentEntry },
      },
      { new: true },
    );

    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message:
          "Order balance was already updated by another action. Please refresh and try again.",
      });
    }

    // Send balance receipt email (non-blocking)
    try {
      const emailTo = await resolveCustomerEmail(updatedOrder);
      if (emailTo) {
        await sendBalancePaymentReceiptEmail({
          to: emailTo,
          order: updatedOrder,
          paymentEntry,
        });
      }
    } catch (emailError) {
      console.error("Balance receipt email error:", emailError.message);
    }

    return res.json({
      success: true,
      message: isNowFullyPaid
        ? "Remaining balance recorded and order marked fully paid."
        : "Partial balance payment recorded.",
      order: updatedOrder,
    });
  } catch (error) {
    console.error("Record balance payment error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to record balance payment",
    });
  }
};

// Getting all orders for admin (filters out abandoned unpaid Paystack checkouts by default)
const allOrders = async (req, res) => {
  try {
    const includeAbandoned = Boolean(req.body?.includeAbandoned);
    const filter = includeAbandoned
      ? {}
      : {
          $nor: [
            {
              paymentMethod: "paystack",
              paymentStatus: "unpaid",
              payment: false,
            },
          ],
        };

    const orders = await orderModel.find(filter).sort({ date: -1 });
    res.json({ success: true, orders });
  } catch (error) {
    console.error("Fetch orders error:", error);
    res.json({ success: false, message: "Failed to fetch orders" });
  }
};

// User Order Data (excludes abandoned unpaid Paystack checkouts)
const userOrders = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.json({ success: false, message: "User ID required" });
    }

    const orders = await orderModel
      .find({
        userId,
        $nor: [
          {
            paymentMethod: "paystack",
            paymentStatus: "unpaid",
            payment: false,
          },
        ],
      })
      .sort({ date: -1 });
    res.json({ success: true, orders });
  } catch (error) {
    console.error("Fetch user orders error:", error);
    res.json({ success: false, message: "Failed to fetch orders" });
  }
};

// Update order status from admin
const updateStatus = async (req, res) => {
  try {
    const { orderId, status } = req.body;

    if (!orderId || !status) {
      return res.json({
        success: false,
        message: "Order ID and status required",
      });
    }

    const canonicalStatus =
      CANONICAL_STATUS_MAP[String(status).trim().toLowerCase()];
    if (!canonicalStatus) {
      return res.json({ success: false, message: "Invalid status" });
    }

    const order = await orderModel.findById(orderId);
    if (!order) {
      return res.json({ success: false, message: "Order not found" });
    }

    // Prevent completing pickup/delivery while a part-payment balance is still unpaid
    const isFinalHandoverStatus =
      canonicalStatus === "Picked Up" || canonicalStatus === "Delivered";
    const outstandingBalance =
      typeof order.balanceDue === "number"
        ? order.balanceDue
        : order.paymentStatus === "partially_paid"
          ? Math.max(
              (Number(order.totalAmount) || Number(order.amount) || 0) -
                (Number(order.amountPaid) || 0),
              0,
            )
          : 0;

    if (
      isFinalHandoverStatus &&
      order.paymentPlan === "part" &&
      outstandingBalance > 0
    ) {
      return res.json({
        success: false,
        message: `Cannot mark as "${canonicalStatus}" while ₦${outstandingBalance.toLocaleString()} balance is still unpaid. Please record the balance payment first.`,
      });
    }

    const updateFields = { status: canonicalStatus };
    if (canonicalStatus === "Picked Up" && order.fulfillmentMethod === "pickup") {
      updateFields["pickupDetails.pickedUpAt"] = new Date();
    }

    await orderModel.findByIdAndUpdate(orderId, { $set: updateFields });

    // Send status update email to BOTH authenticated users and guest orders
    try {
      const emailTo = await resolveCustomerEmail(order);
      if (emailTo) {
        await sendOrderStatusEmail({
          to: emailTo,
          orderId,
          newStatus: canonicalStatus,
        });
      }
    } catch (emailError) {
      console.error("Email error:", emailError.message);
    }

    res.json({
      success: true,
      message: "Status updated successfully",
      status: canonicalStatus,
    });
  } catch (error) {
    console.error("Update status error:", error);
    res.json({ success: false, message: "Failed to update status" });
  }
};

// Paystack Webhook Handler
const paystackWebhook = async (req, res) => {
  try {
    const signature = req.headers["x-paystack-signature"];
    if (!signature || typeof signature !== "string") {
      console.warn("Webhook: missing x-paystack-signature header");
      return res.status(401).send("Unauthorized");
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === "string" ? req.body : JSON.stringify(req.body || ""),
          "utf8",
        );

    const expectedHex = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY || "")
      .update(rawBody)
      .digest("hex");

    const sigBuffer = Buffer.from(signature, "utf8");
    const expectedBuffer = Buffer.from(expectedHex, "utf8");

    if (
      sigBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      console.warn("Webhook: signature verification failed");
      return res.status(401).send("Unauthorized");
    }

    const event = JSON.parse(rawBody.toString("utf8"));
    const eventType = event?.event;

    if (!["charge.success", "transfer.success"].includes(eventType)) {
      return res.sendStatus(200);
    }

    const paymentData = event.data;
    const reference = paymentData?.reference;

    if (!reference) {
      console.error("Webhook: missing reference in payload");
      return res.sendStatus(200);
    }

    // Ignore outgoing transfers (payouts / refunds)
    if (eventType === "transfer.success") {
      if (paymentData.recipient?.type === "nuban") {
        console.log(
          `Webhook: outgoing transfer detected, ignoring. Reference: ${reference}`,
        );
        return res.sendStatus(200);
      }
    }

    // Primary path: confirm server-initialized order atomically
    const existingOrder = await orderModel.findOne({
      $or: [{ "payments.reference": reference }, { paymentReference: reference }],
    });

    if (existingOrder) {
      const confirmResult = await confirmOrderPayment({
        reference,
        paymentData,
        source: "webhook",
        deferNotifications: true,
      });
      if (!confirmResult.success) {
        console.error(
          `Webhook: confirmation rejected for reference ${reference}:`,
          confirmResult.message,
        );
      }
      // Respond 200 immediately so Paystack never times out waiting on email retries
      res.sendStatus(200);
      if (typeof confirmResult.dispatchNotifications === "function") {
        await confirmResult.dispatchNotifications();
      }
      return;
    }

    // Fallback path: legacy client-only Paystack payment or recovery record
    const verifiedAmount = Number(paymentData.amount || 0) / 100;
    const customerEmail =
      paymentData.customer?.email ||
      paymentData.metadata?.address?.email ||
      null;

    const metadata = paymentData.metadata || {};
    const hasValidMetadata =
      Array.isArray(metadata.items) &&
      metadata.items.length > 0 &&
      Boolean(metadata.address?.firstName) &&
      Boolean(metadata.address?.email);

    if (!hasValidMetadata) {
      console.error(
        `Webhook: charge.success with missing/invalid metadata. Reference: ${reference}, Amount: ${verifiedAmount}, Email: ${customerEmail}`,
      );

      try {
        const recoveryOrder = new orderModel({
          userId: null,
          items: [],
          address: {
            email: customerEmail || "unknown",
            firstName: paymentData.customer?.first_name || "Unknown",
            lastName: paymentData.customer?.last_name || "",
          },
          amount: verifiedAmount,
          totalAmount: verifiedAmount,
          amountPaid: verifiedAmount,
          balanceDue: 0,
          paymentStatus: "paid",
          paymentMethod: "paystack",
          payment: true,
          paymentReference: reference,
          status: "NEEDS_RECOVERY",
          paystackData: {
            reference: paymentData.reference,
            amount: paymentData.amount,
            currency: paymentData.currency,
            transactionDate: paymentData.transaction_date,
            channel: paymentData.channel,
            metadata: paymentData.metadata || null,
          },
          date: Date.now(),
          isGuest: true,
          guestEmail: customerEmail,
        });

        await recoveryOrder.save();
        console.log(`Webhook: recovery order saved for reference ${reference}`);

        res.sendStatus(200);

        try {
          await sendNewOrderAdminNotification({
            order: recoveryOrder,
            isRecovery: true,
          });
        } catch (adminEmailError) {
          console.error(
            "Webhook: recovery admin notification failed:",
            adminEmailError.message,
          );
        }
        return; // Prevent fall-through into normal order creation!
      } catch (recoveryError) {
        if (recoveryError.code === 11000) {
          console.log(
            `Webhook: recovery order already exists for reference ${reference}`,
          );
        } else {
          console.error(
            "Webhook: recovery order save failed:",
            recoveryError.message,
          );
        }
        return res.sendStatus(200);
      }
    }

    const webhookDiscount =
      isDiscountWaitlistEnabled && metadata.discountCode
        ? await resolveDiscountForCode({
            code: metadata.discountCode,
            items: metadata.items,
          })
        : null;
    const webhookDiscountAmount = webhookDiscount?.success
      ? webhookDiscount.discountAmount
      : 0;
    const webhookDiscountCode = webhookDiscount?.success
      ? webhookDiscount.code
      : null;
    const webhookDiscountCampaignId = webhookDiscount?.success
      ? webhookDiscount.campaignId
      : null;

    const newOrder = new orderModel({
      userId: metadata.isGuest ? null : metadata.userId || null,
      items: metadata.items,
      address: metadata.address,
      amount: verifiedAmount,
      totalAmount: verifiedAmount,
      amountPaid: verifiedAmount,
      balanceDue: 0,
      paymentStatus: "paid",
      discountCode: webhookDiscountCode,
      discountAmount: webhookDiscountAmount,
      discountCampaignId: webhookDiscountCampaignId,
      paymentMethod: "paystack",
      payment: true,
      paymentReference: reference,
      paystackData: {
        reference: paymentData.reference,
        amount: paymentData.amount,
        currency: paymentData.currency,
        transactionDate: paymentData.transaction_date,
        channel: paymentData.channel,
        metadata: paymentData.metadata,
      },
      payments: [
        {
          type: "full",
          amount: verifiedAmount,
          currency: String(paymentData.currency || "NGN").toUpperCase(),
          method: "paystack",
          status: "success",
          reference,
          recordedBy: "webhook",
          paidAt: new Date(),
        },
      ],
      date: Date.now(),
      isGuest: metadata.isGuest ?? true,
      guestEmail: metadata.address?.email || customerEmail || null,
    });

    await newOrder.save();

    if (webhookDiscountCode) {
      await markDiscountCodeUsedAtomically(webhookDiscountCode);
    }

    res.sendStatus(200);

    const emailTo = metadata.address?.email || customerEmail;
    try {
      if (emailTo) {
        await sendOrderConfirmationEmail({ to: emailTo, order: newOrder });
      }
    } catch (emailError) {
      console.error("Webhook: confirmation email failed:", emailError.message);
    }

    try {
      await sendNewOrderAdminNotification({ order: newOrder });
    } catch (adminEmailError) {
      console.error(
        "Webhook: admin notification failed:",
        adminEmailError.message,
      );
    }

    if (!metadata.isGuest && metadata.userId) {
      try {
        await userModel.findByIdAndUpdate(metadata.userId, { cartData: {} });
      } catch (cartError) {
        console.error("Webhook: cart clear failed:", cartError.message);
      }
    }
  } catch (error) {
    if (error.code === 11000) {
      console.log("Webhook: duplicate key — order already saved concurrently");
      return res.sendStatus(200);
    }

    console.error("Webhook: unhandled error:", error.message);
    if (!res.headersSent) {
      return res.sendStatus(500);
    }
  }
};

export {
  getPaymentConfig,
  initializePaystackOrder,
  verifyPaystackOrder,
  recordBalancePayment,
  placeOrder,
  placeOrderPaystack,
  allOrders,
  userOrders,
  updateStatus,
  paystackWebhook,
};
