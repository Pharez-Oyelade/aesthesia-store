import express from "express";
import {
  getPaymentConfig,
  initializePaystackOrder,
  verifyPaystackOrder,
  recordBalancePayment,
  placeOrder,
  placeOrderPaystack,
  allOrders,
  userOrders,
  updateStatus,
} from "../controllers/orderController.js";
import adminAuth from "../middleware/adminAuth.js";
import authUser from "../middleware/auth.js";
import optionalAuth from "../middleware/optionalAuth.js";

const orderRouter = express.Router();

// Public feature configuration (exhibition part-payment & pickup config)
orderRouter.get("/payment-config", getPaymentConfig);

// Admin features
orderRouter.post("/list", adminAuth, allOrders);
orderRouter.post("/status", adminAuth, updateStatus);
orderRouter.post("/record-balance", adminAuth, recordBalancePayment);

// Server-initialized Paystack payment flow (guest + authenticated)
orderRouter.post("/paystack/initialize", optionalAuth, initializePaystackOrder);
orderRouter.post("/paystack/verify", optionalAuth, verifyPaystackOrder);

// Legacy / fallback payment endpoints (hardened server-side)
orderRouter.post("/place", optionalAuth, placeOrder);
orderRouter.post("/paystack", optionalAuth, placeOrderPaystack);

// User Feature - Only authenticated users can view their orders
orderRouter.post("/userorders", authUser, userOrders);

export default orderRouter;
