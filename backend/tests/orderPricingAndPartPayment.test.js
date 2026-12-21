import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import axios from "axios";
import productModel from "../models/productModel.js";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import subscriberModel from "../models/subscriberModel.js";
import campaignModel from "../models/campaignModel.js";
import { calculateAuthoritativeOrder } from "../services/orderPricingService.js";
import {
  calculateInternationalShipping,
  calculateLocalShipping,
  calculateOrderShipping,
} from "../services/shippingService.js";
import {
  confirmOrderPayment,
  initializePaystackOrder,
  paystackWebhook,
  placeOrder,
  recordBalancePayment,
  updateStatus,
} from "../controllers/orderController.js";

const eligibleProduct = {
  _id: "65f1a2b3c4d5e6f7a8b9c101",
  name: "Exhibition Silk Gown",
  price: 100000,
  onSale: true,
  salePrice: 80001, // odd amount to verify ceiling split rounding
  weight: 1200,
  soldOut: false,
  partPaymentEnabled: true,
  sellPiecesSeparately: false,
  setPieces: [],
  image: [{ url: "https://example.com/gown.jpg", public_id: "gown1" }],
};

const ineligibleProduct = {
  _id: "65f1a2b3c4d5e6f7a8b9c102",
  name: "Standard Everyday Dress",
  price: 50000,
  onSale: false,
  salePrice: 0,
  weight: 500,
  soldOut: false,
  partPaymentEnabled: false,
  sellPiecesSeparately: false,
  setPieces: [],
  image: [{ url: "https://example.com/dress.jpg", public_id: "dress1" }],
};

const soldOutProduct = {
  _id: "65f1a2b3c4d5e6f7a8b9c103",
  name: "Sold Out Piece",
  price: 60000,
  onSale: false,
  salePrice: 0,
  weight: 500,
  soldOut: true,
  partPaymentEnabled: true,
  sellPiecesSeparately: false,
  setPieces: [],
  image: [],
};

const createMockRes = () => {
  const res = {
    statusCode: 200,
    headersSent: false,
    jsonPayload: null,
    sentBody: null,
    sendCalls: 0,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.sendCalls += 1;
      this.headersSent = true;
      this.jsonPayload = payload;
      return this;
    },
    send(body) {
      this.sendCalls += 1;
      this.headersSent = true;
      this.sentBody = body;
      return this;
    },
    sendStatus(code) {
      this.sendCalls += 1;
      this.statusCode = code;
      this.headersSent = true;
      return this;
    },
  };
  return res;
};

test("shippingService unifies Lagos Mainland 3 (5000), international tiers, and zero pickup shipping", () => {
  assert.equal(
    calculateLocalShipping({ state: "Lagos", deliveryLocation: "Berger" }),
    5000,
  );
  assert.equal(
    calculateLocalShipping({
      state: "Lagos",
      deliveryLocation: "Lagos Mainland 3",
    }),
    5000,
  );
  assert.equal(
    calculateLocalShipping({ state: "Lagos", deliveryLocation: "Lekki Phase 1" }),
    5000,
  );
  // North / East manual-entry regions take priority even if free-text matches a Lagos area
  assert.equal(
    calculateLocalShipping({ state: "North", deliveryLocation: "Ikeja" }),
    20000,
  );
  assert.equal(
    calculateLocalShipping({ state: "East", deliveryLocation: "Yaba" }),
    22000,
  );
  assert.equal(calculateInternationalShipping("United States", 1200), 81000);
  assert.equal(calculateInternationalShipping("United Kingdom", 850), 65000);

  const pickupShipping = calculateOrderShipping({
    address: {},
    items: [],
    fulfillmentMethod: "pickup",
  });
  assert.equal(pickupShipping.valid, true);
  assert.equal(pickupShipping.shippingFee, 0);
});

test("calculateAuthoritativeOrder ignores tampered client prices and computes fees + delivery server-side", async (t) => {
  t.mock.method(productModel, "find", () => ({
    lean: async () => [eligibleProduct],
  }));

  const result = await calculateAuthoritativeOrder({
    items: [
      {
        _id: eligibleProduct._id,
        price: 100, // tampered client price!
        lineTotal: 100,
        size: "18", // triggers 20,000 plus-size fee
        color: "Custom Color", // triggers 20,000 custom color fee
        quantity: 1,
      },
    ],
    address: {
      country: "Nigeria",
      state: "Lagos",
      deliveryLocation: "Berger", // Lagos Mainland 3 = 5,000
    },
    paymentPlan: "full",
    fulfillmentMethod: "delivery",
  });

  assert.equal(result.success, true);
  assert.equal(result.itemsSubtotal, 80001); // uses salePrice, ignores 100
  assert.equal(result.plusSizeFee, 20000);
  assert.equal(result.customColorFee, 20000);
  assert.equal(result.shippingFee, 5000);
  assert.equal(result.totalAmount, 125001);
  assert.equal(result.amountDueNow, 125001);
  assert.equal(result.balanceDue, 0);
});

test("calculateAuthoritativeOrder splits 50/50 including extra fees and bypasses delivery for exhibition pickup", async (t) => {
  const prevFlag = process.env.PART_PAYMENT_ENABLED;
  process.env.PART_PAYMENT_ENABLED = "true";

  t.after(() => {
    if (prevFlag === undefined) delete process.env.PART_PAYMENT_ENABLED;
    else process.env.PART_PAYMENT_ENABLED = prevFlag;
  });

  t.mock.method(productModel, "find", () => ({
    lean: async () => [eligibleProduct],
  }));

  // 50% Deposit + Exhibition Pickup
  const partResult = await calculateAuthoritativeOrder({
    items: [
      {
        _id: eligibleProduct._id,
        size: "20", // +20,000 plus size fee
        color: "Custom Color", // +20,000 custom color fee
        quantity: 1,
      },
    ],
    address: {}, // no delivery address required!
    paymentPlan: "part",
    fulfillmentMethod: "pickup",
  });

  assert.equal(partResult.success, true);
  assert.equal(partResult.shippingFee, 0);
  assert.equal(partResult.totalAmount, 120001); // 80001 + 20000 + 20000
  assert.equal(partResult.depositPercentage, 50);
  assert.equal(partResult.depositAmount, 60001); // Math.ceil(120001 * 0.5)
  assert.equal(partResult.balanceDue, 60000);
  assert.equal(
    partResult.depositAmount + partResult.balanceDue,
    partResult.totalAmount,
  );

  // 100% Full Payment + Exhibition Pickup (Pre-order pickup with zero delivery fee)
  const fullPickupResult = await calculateAuthoritativeOrder({
    items: [{ _id: eligibleProduct._id, size: "10", color: "Black", quantity: 1 }],
    address: {},
    paymentPlan: "full",
    fulfillmentMethod: "pickup",
  });

  assert.equal(fullPickupResult.success, true);
  assert.equal(fullPickupResult.shippingFee, 0);
  assert.equal(fullPickupResult.paymentPlan, "full");
  assert.equal(fullPickupResult.fulfillmentMethod, "pickup");
  assert.equal(fullPickupResult.totalAmount, 80001);
  assert.equal(fullPickupResult.amountDueNow, 80001);
  assert.equal(fullPickupResult.balanceDue, 0);
});

test("calculateAuthoritativeOrder enforces feature flag, mixed-cart eligibility, and sold-out guard", async (t) => {
  const prevFlag = process.env.PART_PAYMENT_ENABLED;
  t.after(() => {
    if (prevFlag === undefined) delete process.env.PART_PAYMENT_ENABLED;
    else process.env.PART_PAYMENT_ENABLED = prevFlag;
  });

  t.mock.method(productModel, "find", () => ({
    lean: async () => [eligibleProduct, ineligibleProduct, soldOutProduct],
  }));

  // Feature flag OFF -> rejects part payment & pickup
  process.env.PART_PAYMENT_ENABLED = "false";
  const disabledRes = await calculateAuthoritativeOrder({
    items: [{ _id: eligibleProduct._id, quantity: 1 }],
    paymentPlan: "part",
    fulfillmentMethod: "pickup",
  });
  assert.equal(disabledRes.success, false);
  assert.match(disabledRes.message, /not currently available/i);

  // Feature flag ON + mixed cart -> rejects and lists ineligible product
  process.env.PART_PAYMENT_ENABLED = "true";
  const mixedRes = await calculateAuthoritativeOrder({
    items: [
      { _id: eligibleProduct._id, quantity: 1 },
      { _id: ineligibleProduct._id, quantity: 1 },
    ],
    paymentPlan: "part",
    fulfillmentMethod: "pickup",
  });
  assert.equal(mixedRes.success, false);
  assert.deepEqual(mixedRes.ineligibleProducts, [ineligibleProduct.name]);

  // Sold-out product rejected
  const soldOutRes = await calculateAuthoritativeOrder({
    items: [{ _id: soldOutProduct._id, quantity: 1 }],
    paymentPlan: "full",
    fulfillmentMethod: "pickup",
  });
  assert.equal(soldOutRes.success, false);
  assert.match(soldOutRes.message, /sold out/i);
});

test("confirmOrderPayment validates currency/amount and confirms part-payment deposit idempotently", async (t) => {
  const prevEmails = process.env.EMAIL_NOTIFICATIONS_ENABLED;
  process.env.EMAIL_NOTIFICATIONS_ENABLED = "false";
  t.after(() => {
    if (prevEmails === undefined) delete process.env.EMAIL_NOTIFICATIONS_ENABLED;
    else process.env.EMAIL_NOTIFICATIONS_ENABLED = prevEmails;
  });

  const pendingOrder = {
    _id: "65f1a2b3c4d5e6f7a8b9c200",
    userId: null,
    isGuest: true,
    guestEmail: "guest@example.com",
    address: { firstName: "Ada", lastName: "Obi", email: "guest@example.com" },
    amount: 100000,
    totalAmount: 100000,
    depositAmount: 50000,
    amountPaid: 0,
    balanceDue: 100000,
    paymentPlan: "part",
    paymentStatus: "unpaid",
    status: "Pending Payment",
    payments: [
      {
        type: "deposit",
        amount: 50000,
        method: "paystack",
        status: "pending",
        reference: "AEST_TEST_REF_1",
      },
    ],
  };

  t.mock.method(orderModel, "findOne", async () => pendingOrder);

  // Reject non-NGN currency
  const usdRes = await confirmOrderPayment({
    reference: "AEST_TEST_REF_1",
    paymentData: {
      status: "success",
      currency: "USD",
      amount: 5000000,
      reference: "AEST_TEST_REF_1",
    },
  });
  assert.equal(usdRes.success, false);
  assert.match(usdRes.message, /currency/i);

  // Reject underpayment
  const underpaidRes = await confirmOrderPayment({
    reference: "AEST_TEST_REF_1",
    paymentData: {
      status: "success",
      currency: "NGN",
      amount: 4000000, // 40,000 instead of 50,000
      reference: "AEST_TEST_REF_1",
    },
  });
  assert.equal(underpaidRes.success, false);
  assert.equal(underpaidRes.underpaid, true);

  // Atomic transition succeeds once; second concurrent call sees null from findOneAndUpdate
  let updateCallCount = 0;
  const confirmedSnapshot = {
    ...pendingOrder,
    amountPaid: 50000,
    balanceDue: 50000,
    paymentStatus: "partially_paid",
    payment: false,
    status: "Order Placed",
  };
  t.mock.method(orderModel, "findOneAndUpdate", async () => {
    updateCallCount += 1;
    return updateCallCount === 1 ? confirmedSnapshot : null;
  });
  t.mock.method(orderModel, "findById", async () => confirmedSnapshot);

  const first = await confirmOrderPayment({
    reference: "AEST_TEST_REF_1",
    paymentData: {
      status: "success",
      currency: "NGN",
      amount: 5000000,
      reference: "AEST_TEST_REF_1",
    },
    source: "verify",
  });
  assert.equal(first.success, true);
  assert.equal(first.alreadyProcessed, false);
  assert.equal(first.order.paymentStatus, "partially_paid");
  assert.equal(first.order.balanceDue, 50000);

  const second = await confirmOrderPayment({
    reference: "AEST_TEST_REF_1",
    paymentData: {
      status: "success",
      currency: "NGN",
      amount: 5000000,
      reference: "AEST_TEST_REF_1",
    },
    source: "webhook",
  });
  assert.equal(second.success, true);
  assert.equal(second.alreadyProcessed, true);
});

test("recordBalancePayment settles exhibition balance, rejects overpayment, and updateStatus enforces balance guardrail", async (t) => {
  const prevEmails = process.env.EMAIL_NOTIFICATIONS_ENABLED;
  process.env.EMAIL_NOTIFICATIONS_ENABLED = "false";
  t.after(() => {
    if (prevEmails === undefined) delete process.env.EMAIL_NOTIFICATIONS_ENABLED;
    else process.env.EMAIL_NOTIFICATIONS_ENABLED = prevEmails;
  });

  const orderDoc = {
    _id: "65f1a2b3c4d5e6f7a8b9c300",
    isGuest: true,
    guestEmail: "buyer@example.com",
    address: { firstName: "Tolu", email: "buyer@example.com" },
    fulfillmentMethod: "pickup",
    pickupDetails: { eventLabel: "Exhibition Pickup", pickupCode: "AEST-ABC123" },
    paymentPlan: "part",
    paymentStatus: "partially_paid",
    payment: false,
    status: "Order Placed",
    amount: 100000,
    totalAmount: 100000,
    amountPaid: 50000,
    balanceDue: 50000,
    payments: [
      { type: "deposit", amount: 50000, method: "paystack", status: "success" },
    ],
    save: async () => orderDoc,
  };

  t.mock.method(orderModel, "findById", async () => orderDoc);
  t.mock.method(orderModel, "findByIdAndUpdate", async () => orderDoc);
  t.mock.method(userModel, "findById", () => ({
    select: () => ({ lean: async () => null }),
  }));

  // updateStatus rejects marking Picked Up while balance is unpaid
  const guardRes = createMockRes();
  await updateStatus(
    { body: { orderId: orderDoc._id, status: "Picked Up" } },
    guardRes,
  );
  assert.equal(guardRes.jsonPayload.success, false);
  assert.match(guardRes.jsonPayload.message, /balance is still unpaid/i);

  // updateStatus accepts "Order Received", "Processed", and "Ready for Pickup"
  for (const validStatus of ["Order Received", "Processed", "Ready for Pickup"]) {
    const okRes = createMockRes();
    await updateStatus(
      { body: { orderId: orderDoc._id, status: validStatus } },
      okRes,
    );
    assert.equal(okRes.jsonPayload.success, true);
    assert.equal(okRes.jsonPayload.status, validStatus);
  }

  // recordBalancePayment rejects overpayment
  const overRes = createMockRes();
  await recordBalancePayment(
    { body: { orderId: orderDoc._id, amount: 60000, method: "pos" } },
    overRes,
  );
  assert.equal(overRes.statusCode, 400);
  assert.equal(overRes.jsonPayload.success, false);

  // recordBalancePayment settles remaining 50,000 atomically and rejects concurrent duplicate
  let balanceUpdates = 0;
  t.mock.method(orderModel, "findOneAndUpdate", async (_filter, update) => {
    balanceUpdates += 1;
    if (balanceUpdates > 1) return null; // Simulate concurrent race already settled
    Object.assign(orderDoc, update.$set);
    orderDoc.payments.push(update.$push.payments);
    return orderDoc;
  });

  const settleRes = createMockRes();
  await recordBalancePayment(
    {
      body: {
        orderId: orderDoc._id,
        amount: 50000,
        method: "pos",
        note: "Booth POS #12",
        markPickedUp: true,
      },
    },
    settleRes,
  );
  assert.equal(settleRes.jsonPayload.success, true);
  assert.equal(orderDoc.amountPaid, 100000);
  assert.equal(orderDoc.balanceDue, 0);
  assert.equal(orderDoc.paymentStatus, "paid");
  assert.equal(orderDoc.payment, true);
  assert.equal(orderDoc.status, "Picked Up");
  assert.equal(orderDoc.payments.length, 2);
  assert.equal(orderDoc.payments[1].method, "pos");
  assert.match(orderDoc.payments[1].reference, /^[A-Za-z0-9.\-=]+$/);

  // Concurrent duplicate request (saw stale balanceDue: 50000) receives 409 Conflict
  orderDoc.balanceDue = 50000;
  orderDoc.amountPaid = 50000;
  const raceRes = createMockRes();
  await recordBalancePayment(
    {
      body: {
        orderId: orderDoc._id,
        amount: 50000,
        method: "pos",
      },
    },
    raceRes,
  );
  assert.equal(raceRes.statusCode, 409);
  assert.equal(raceRes.jsonPayload.success, false);
});

test("legacy orders hydrate with accurate paymentStatus, totalAmount, amountPaid, and balanceDue", () => {
  const legacyPaid = orderModel
    .hydrate({
      _id: "65f1a2b3c4d5e6f7a8b9c901",
      items: [],
      amount: 85000,
      address: { firstName: "Legacy" },
      status: "Delivered",
      paymentMethod: "paystack",
      payment: true,
      date: Date.now(),
      isGuest: false,
    })
    .toJSON();

  assert.equal(legacyPaid.paymentStatus, "paid");
  assert.equal(legacyPaid.totalAmount, 85000);
  assert.equal(legacyPaid.amountPaid, 85000);
  assert.equal(legacyPaid.balanceDue, 0);

  const legacyUnpaid = orderModel
    .hydrate({
      _id: "65f1a2b3c4d5e6f7a8b9c902",
      items: [],
      amount: 45000,
      address: { firstName: "LegacyCOD" },
      status: "Order Placed",
      paymentMethod: "cod",
      payment: false,
      date: Date.now(),
      isGuest: true,
    })
    .toJSON();

  assert.equal(legacyUnpaid.paymentStatus, "unpaid");
  assert.equal(legacyUnpaid.totalAmount, 45000);
  assert.equal(legacyUnpaid.amountPaid, 0);
  assert.equal(legacyUnpaid.balanceDue, 45000);
});

test("initializePaystackOrder generates Paystack-safe references without underscores", async (t) => {
  const prevFlag = process.env.PART_PAYMENT_ENABLED;
  process.env.PART_PAYMENT_ENABLED = "true";
  t.after(() => {
    if (prevFlag === undefined) delete process.env.PART_PAYMENT_ENABLED;
    else process.env.PART_PAYMENT_ENABLED = prevFlag;
  });

  t.mock.method(productModel, "find", () => ({
    lean: async () => [eligibleProduct],
  }));
  t.mock.method(orderModel.prototype, "save", async function () {
    return this;
  });

  let capturedPaystackPayload = null;
  t.mock.method(axios, "post", async (_url, body) => {
    capturedPaystackPayload = body;
    return {
      data: {
        status: true,
        data: {
          access_code: "acc_test_123",
          authorization_url: "https://checkout.paystack.com/acc_test_123",
          reference: body.reference,
        },
      },
    };
  });

  const res = createMockRes();
  await initializePaystackOrder(
    {
      isGuest: true,
      body: {
        items: [{ _id: eligibleProduct._id, quantity: 1 }],
        address: {
          firstName: "Amaka",
          lastName: "Okeke",
          email: "amaka@example.com",
          phone: "08012345678",
        },
        paymentPlan: "part",
        fulfillmentMethod: "pickup",
      },
    },
    res,
  );

  assert.equal(res.jsonPayload.success, true);
  assert.ok(capturedPaystackPayload?.reference);
  // Paystack strictly allows only alphanumeric, '-', '.', and '=' (no underscores!)
  assert.match(capturedPaystackPayload.reference, /^[A-Za-z0-9.\-=]+$/);
  assert.doesNotMatch(capturedPaystackPayload.reference, /_/);
  assert.equal(capturedPaystackPayload.currency, "NGN");
  assert.equal(capturedPaystackPayload.amount, 40001 * 100); // Math.ceil(80001 * 0.5) * 100
});

test("calculateAuthoritativeOrder rejects explicitly submitted invalid or expired discount codes", async (t) => {
  t.mock.method(productModel, "find", () => ({
    lean: async () => [eligibleProduct],
  }));
  t.mock.method(subscriberModel, "findOne", () => ({
    populate: async () => null,
  }));
  t.mock.method(campaignModel, "findOne", async () => null);

  const res = await calculateAuthoritativeOrder({
    items: [{ _id: eligibleProduct._id, quantity: 1 }],
    address: {
      country: "Nigeria",
      state: "Lagos",
      deliveryLocation: "Berger",
    },
    discountCode: "EXPIRED2026",
    paymentPlan: "full",
    fulfillmentMethod: "delivery",
  });

  assert.equal(res.success, false);
  assert.equal(res.statusCode, 400);
  assert.match(res.message, /invalid|expired/i);
});

test("paystackWebhook verifies HMAC signature and handles missing metadata recovery without fall-through", async (t) => {
  const prevSecret = process.env.PAYSTACK_SECRET_KEY;
  const prevEmails = process.env.EMAIL_NOTIFICATIONS_ENABLED;
  process.env.PAYSTACK_SECRET_KEY = "sk_test_webhook_secret";
  process.env.EMAIL_NOTIFICATIONS_ENABLED = "false";

  t.after(() => {
    if (prevSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prevSecret;
    if (prevEmails === undefined) delete process.env.EMAIL_NOTIFICATIONS_ENABLED;
    else process.env.EMAIL_NOTIFICATIONS_ENABLED = prevEmails;
  });

  // Invalid signature -> 401
  const badRes = createMockRes();
  await paystackWebhook(
    {
      headers: { "x-paystack-signature": "invalid" },
      body: Buffer.from(JSON.stringify({ event: "charge.success" })),
    },
    badRes,
  );
  assert.equal(badRes.statusCode, 401);

  // Valid signature with missing metadata -> saves recovery order, sends 200 ONCE (no fall-through!)
  const payload = Buffer.from(
    JSON.stringify({
      event: "charge.success",
      data: {
        reference: "RECOVERY_REF_001",
        amount: 5000000,
        currency: "NGN",
        customer: { email: "lost@example.com", first_name: "Ada", last_name: "Lovelace" },
        metadata: null,
      },
    }),
  );
  const validSig = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(payload)
    .digest("hex");

  t.mock.method(orderModel, "findOne", async () => null);
  let saveCount = 0;
  t.mock.method(orderModel.prototype, "save", async function () {
    saveCount += 1;
    return this;
  });

  const okRes = createMockRes();
  await paystackWebhook(
    {
      headers: { "x-paystack-signature": validSig },
      body: payload,
    },
    okRes,
  );

  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.sendCalls, 1); // Critically verifies no double-response / fall-through!
  assert.equal(saveCount, 1);
});

test("placeOrder (COD) is disabled by default unless COD_ENABLED=true", async () => {
  const prevCod = process.env.COD_ENABLED;
  delete process.env.COD_ENABLED;

  try {
    const res = createMockRes();
    await placeOrder({ body: {}, isGuest: true }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.jsonPayload.success, false);
  } finally {
    if (prevCod !== undefined) process.env.COD_ENABLED = prevCod;
  }
});

test("calculateAuthoritativeOrder enforces piece-level soldOut and stores piece primary image", async (t) => {
  const mixedSetProduct = {
    _id: "65f1a2b3c4d5e6f7a8b9c555",
    name: "Adire Detailed Set",
    price: 75000,
    onSale: false,
    salePrice: 0,
    weight: 700,
    soldOut: false,
    partPaymentEnabled: false,
    image: [{ url: "https://example.com/full-set.jpg", public_id: "full1" }],
    sellPiecesSeparately: true,
    setPieces: [
      {
        name: "Top",
        price: 30000,
        salePrice: 0,
        weight: 250,
        soldOut: true,
        images: [{ url: "https://example.com/top.jpg", public_id: "top1" }],
      },
      {
        name: "Trousers",
        price: 45000,
        salePrice: 0,
        weight: 450,
        soldOut: false,
        images: [{ url: "https://example.com/trousers.jpg", public_id: "tr1" }],
      },
      {
        name: "Scarf",
        price: 12000,
        salePrice: 0,
        weight: 100,
        soldOut: false,
        images: [],
      },
    ],
  };

  t.mock.method(productModel, "find", () => ({
    lean: async () => [mixedSetProduct],
  }));

  // 1. Sold-out individual piece is blocked
  const soldOutPieceRes = await calculateAuthoritativeOrder({
    items: [
      {
        _id: mixedSetProduct._id,
        setPiece: "Top",
        quantity: 1,
      },
    ],
    address: {
      country: "Nigeria",
      state: "Lagos",
      deliveryLocation: "Lekki Phase 1",
    },
  });
  assert.equal(soldOutPieceRes.success, false);
  assert.equal(soldOutPieceRes.statusCode, 400);
  assert.match(soldOutPieceRes.message, /Top.*sold out/i);

  // 2. Full Set, available detailed piece (uses piece image), and simple sibling piece (parent fallback) succeed
  const okRes = await calculateAuthoritativeOrder({
    items: [
      { _id: mixedSetProduct._id, setPiece: "Full Set", quantity: 1 },
      { _id: mixedSetProduct._id, setPiece: "Trousers", quantity: 1 },
      { _id: mixedSetProduct._id, setPiece: "Scarf", quantity: 1 },
    ],
    address: {
      country: "Nigeria",
      state: "Lagos",
      deliveryLocation: "Lekki Phase 1",
    },
  });
  assert.equal(okRes.success, true);
  assert.equal(okRes.items.length, 3);
  assert.equal(okRes.items[0].image[0].url, "https://example.com/full-set.jpg");
  assert.equal(okRes.items[1].image[0].url, "https://example.com/trousers.jpg");
  assert.equal(okRes.items[2].image[0].url, "https://example.com/full-set.jpg");
  assert.equal(okRes.itemsSubtotal, 132000);
});
