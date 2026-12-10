import express from "express";
import {
  listProducts,
  addProduct,
  removeProduct,
  singleProduct,
  updateProduct,
  bulkUpdatePartPayment,
} from "../controllers/productController.js";
import upload from "../middleware/multer.js";
import adminAuth from "../middleware/adminAuth.js";
import { PRODUCT_UPLOAD_FIELDS } from "../utils/productImageConfig.js";

const productRouter = express.Router();

// Route for listing all products
productRouter.get("/list", listProducts);

// route for adding a new product
productRouter.post(
  "/add",
  adminAuth,
  upload.fields(PRODUCT_UPLOAD_FIELDS),
  addProduct
);

// testing edit
productRouter.post(
  "/update",
  adminAuth,
  upload.fields(PRODUCT_UPLOAD_FIELDS),
  updateProduct
);
// ends

// Route for removing a product
productRouter.post("/remove", adminAuth, removeProduct);

// Bulk toggle part-payment / exhibition pickup eligibility
productRouter.post("/bulk-part-payment", adminAuth, bulkUpdatePartPayment);

// Route for getting single product details
productRouter.post("/single", singleProduct);

export default productRouter;
