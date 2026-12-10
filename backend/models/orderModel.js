import mongoose from "mongoose";

const paymentEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["full", "deposit", "balance"],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "NGN" },
    method: {
      type: String,
      enum: ["paystack", "cash", "pos", "bank_transfer"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "success", "failed", "refunded"],
      default: "pending",
    },
    reference: { type: String, trim: true },
    recordedBy: { type: String, default: "system" },
    note: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    paystackData: { type: Object, default: null },
  },
  { _id: true },
);

const orderSchema = new mongoose.Schema({
  userId: { type: String, required: false }, // Optional for guest orders
  items: { type: Array, required: true }, // Each item includes size, color, setPiece, fees
  amount: { type: Number, required: true }, // Full order total (backward-compatible)
  address: { type: Object, required: true },
  status: { type: String, required: true, default: "Order Placed" },
  paymentMethod: { type: String, required: true },
  payment: { type: Boolean, required: true, default: false }, // true only when fully paid
  paymentReference: { type: String, unique: true, sparse: true },
  paystackData: { type: Object },
  date: { type: Number, required: true },
  isGuest: { type: Boolean, required: true, default: false },
  guestEmail: { type: String, required: false },
  discountCode: { type: String, default: null },
  discountAmount: { type: Number, default: 0 },
  discountCampaignId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Campaign",
    default: null,
  },

  // Fulfillment & Exhibition Pickup support (repurposable)
  fulfillmentMethod: {
    type: String,
    enum: ["delivery", "pickup"],
    default: "delivery",
  },
  pickupDetails: {
    eventLabel: { type: String, default: "" },
    pickupCode: { type: String, trim: true },
    pickedUpAt: { type: Date, default: null },
  },

  // Part-payment & multi-installment financial breakdown (all amounts in NGN)
  paymentPlan: {
    type: String,
    enum: ["full", "part"],
    default: "full",
  },
  paymentStatus: {
    type: String,
    enum: ["unpaid", "partially_paid", "paid", "refunded"],
    default: function () {
      return this.payment ? "paid" : "unpaid";
    },
    index: true,
  },
  itemsSubtotal: { type: Number, default: 0 },
  plusSizeFee: { type: Number, default: 0 },
  customColorFee: { type: Number, default: 0 },
  shippingFee: { type: Number, default: 0 },
  totalAmount: {
    type: Number,
    default: function () {
      return Number(this.amount) || 0;
    },
  },
  depositPercentage: { type: Number, default: 100 },
  depositAmount: {
    type: Number,
    default: function () {
      return Number(this.amount) || 0;
    },
  },
  amountPaid: {
    type: Number,
    default: function () {
      return this.payment ? Number(this.amount) || 0 : 0;
    },
  },
  balanceDue: {
    type: Number,
    default: function () {
      return this.payment ? 0 : Number(this.amount) || 0;
    },
  },
  payments: {
    type: [paymentEntrySchema],
    default: [],
  },
  notificationsSent: {
    confirmationEmailAt: { type: Date, default: null },
    adminAlertAt: { type: Date, default: null },
  },
});

orderSchema.index(
  { "payments.reference": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "payments.reference": { $type: "string", $gt: "" },
    },
  },
);

orderSchema.index(
  { "pickupDetails.pickupCode": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "pickupDetails.pickupCode": { $type: "string", $gt: "" },
    },
  },
);

const orderModel =
  mongoose.models.order || mongoose.model("order", orderSchema);

export default orderModel;
