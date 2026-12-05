import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/mongodb.js";
import productModel from "../models/productModel.js";
import { resolveUniqueProductSlug } from "../utils/productSlugHelpers.js";

const runBackfill = async () => {
  await connectDB();

  const products = await productModel.find({}).sort({ date: 1, _id: 1 });
  const usedSlugs = new Set();

  for (const product of products) {
    if (product.slug && String(product.slug).trim()) {
      usedSlugs.add(String(product.slug).trim().toLowerCase());
    }
  }

  let updatedCount = 0;
  for (const product of products) {
    const currentSlug = String(product.slug || "").trim().toLowerCase();
    if (currentSlug) continue;

    const nextSlug = resolveUniqueProductSlug({
      name: product.name,
      existingSlugs: usedSlugs,
    });
    usedSlugs.add(nextSlug);

    product.slug = nextSlug;
    await product.save();
    updatedCount += 1;
  }

  console.log(
    `Product slug backfill complete: ${updatedCount} product(s) updated out of ${products.length}.`,
  );
  await mongoose.disconnect();
};

runBackfill().catch((err) => {
  console.error("Product slug backfill failed:", err);
  process.exit(1);
});
