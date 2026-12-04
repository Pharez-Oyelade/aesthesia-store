import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/mongodb.js";
import sectionModel from "../models/sectionModel.js";
import productModel from "../models/productModel.js";
import { slugifySectionName } from "../utils/sectionHelpers.js";

const runBackfill = async () => {
  await connectDB();

  const sections = await sectionModel.find({});
  let updatedSections = 0;
  for (const sec of sections) {
    const nextSlug = sec.slug || slugifySectionName(sec.name);
    let dirty = false;
    if (sec.slug !== nextSlug) {
      sec.slug = nextSlug;
      dirty = true;
    }
    if (typeof sec.parentSection === "undefined") {
      sec.parentSection = null;
      dirty = true;
    }
    if (dirty) {
      await sec.save();
      updatedSections++;
    }
  }

  const refreshedSections = await sectionModel.find({}).lean();
  const topLevelByName = new Map();
  const anyByName = new Map();
  for (const sec of refreshedSections) {
    const lower = (sec.name || "").trim().toLowerCase();
    if (!sec.parentSection && !topLevelByName.has(lower)) {
      topLevelByName.set(lower, sec);
    }
    if (!anyByName.has(lower)) {
      anyByName.set(lower, sec);
    }
  }

  const products = await productModel.find({
    isSingleDrop: { $ne: true },
    $or: [{ sectionId: null }, { sectionId: { $exists: false } }],
  });

  let updatedProducts = 0;
  for (const product of products) {
    const lower = (product.section || "").trim().toLowerCase();
    if (!lower) continue;
    const match = topLevelByName.get(lower) || anyByName.get(lower);
    if (match) {
      product.sectionId = match._id;
      product.section = match.name;
      await product.save();
      updatedProducts++;
    }
  }

  console.log(
    `Backfill complete: ${updatedSections} sections updated, ${updatedProducts} products linked.`,
  );
  await mongoose.disconnect();
};

runBackfill().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
