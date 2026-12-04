import { v2 as cloudinary } from "cloudinary";

import productModel from "../models/productModel.js";
import { resolveSectionReference } from "../utils/sectionHelpers.js";
import { FULL_SET_LABEL } from "../utils/setPieceHelpers.js";

const MAX_PRODUCT_IMAGES = 6;
const PRODUCT_IMAGE_FIELDS = Array.from(
  { length: MAX_PRODUCT_IMAGES },
  (_, index) => `image${index + 1}`
);

const parseArrayField = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  return JSON.parse(value);
};

const parseBooleanField = (value) => value === true || value === "true";

const parseAndValidateSetPieces = (rawValue, isEnabled) => {
  let list = [];
  if (rawValue) {
    try {
      list = Array.isArray(rawValue) ? rawValue : JSON.parse(rawValue);
    } catch {
      return { valid: false, message: "Invalid set pieces format", pieces: [] };
    }
  }

  if (!Array.isArray(list)) {
    return { valid: false, message: "Set pieces must be a list", pieces: [] };
  }

  const normalized = [];
  const seenNames = new Set();

  for (const entry of list) {
    const name = String(entry?.name || "").trim();
    const rawPrice = entry?.price;
    const rawSalePrice = entry?.salePrice;
    const rawWeight = entry?.weight;

    if (!isEnabled && (!name || rawPrice === "" || rawPrice === undefined || rawPrice === null)) {
      continue;
    }

    if (!name) {
      return { valid: false, message: "Each set piece must have a name", pieces: [] };
    }

    const lowerName = name.toLowerCase();
    if (lowerName === FULL_SET_LABEL.toLowerCase()) {
      return {
        valid: false,
        message: `"${FULL_SET_LABEL}" is reserved for the complete product. Please name individual pieces (e.g., Top, Trousers).`,
        pieces: [],
      };
    }

    if (seenNames.has(lowerName)) {
      return {
        valid: false,
        message: `Duplicate set piece name: "${name}"`,
        pieces: [],
      };
    }
    seenNames.add(lowerName);

    const price = Number(rawPrice);
    if (!Number.isFinite(price) || price <= 0) {
      return {
        valid: false,
        message: `Set piece "${name}" must have a valid price greater than 0`,
        pieces: [],
      };
    }

    const salePrice =
      rawSalePrice !== "" && rawSalePrice !== undefined && rawSalePrice !== null
        ? Number(rawSalePrice)
        : 0;
    if (!Number.isFinite(salePrice) || salePrice < 0) {
      return {
        valid: false,
        message: `Set piece "${name}" sale price cannot be negative`,
        pieces: [],
      };
    }

    const hasWeight =
      rawWeight !== "" && rawWeight !== undefined && rawWeight !== null;
    const weight = hasWeight ? Number(rawWeight) : null;
    if (hasWeight && (!Number.isFinite(weight) || weight < 0)) {
      return {
        valid: false,
        message: `Set piece "${name}" weight cannot be negative`,
        pieces: [],
      };
    }

    normalized.push({ name, price, salePrice, weight });
  }

  if (isEnabled && normalized.length === 0) {
    return {
      valid: false,
      message: "Please add at least one set piece when selling set pieces separately is enabled",
      pieces: [],
    };
  }

  return { valid: true, pieces: normalized };
};

const uploadProductImage = async (file) => {
  const result = await cloudinary.uploader.upload(file.path, {
    resource_type: "image",
  });

  return {
    url: result.secure_url,
    public_id: result.public_id,
  };
};

const getProductImagesFromRequest = async (files = {}) => {
  const images = PRODUCT_IMAGE_FIELDS.map((field) => files[field]?.[0]).filter(
    Boolean
  );

  return Promise.all(images.map(uploadProductImage));
};

// add a new product
const addProduct = async (req, res) => {
  try {
    // edit added for sale flow
    const {
      name,
      tagline,
      price,
      description,
      specificDetails,
      story,
      section,
      isSingleDrop,
      sizes,
      colors,
      bestseller,
      onSale,
      salePrice,
      preorder,
      weight,
      fitLength,
      sellPiecesSeparately,
      setPieces,
    } = req.body;

    const singleDrop = parseBooleanField(isSingleDrop);
    const allowSeparatePieces = parseBooleanField(sellPiecesSeparately);
    const parsedSetPieces = parseAndValidateSetPieces(
      setPieces,
      allowSeparatePieces,
    );

    if (!parsedSetPieces.valid) {
      return res.json({
        success: false,
        message: parsedSetPieces.message,
      });
    }

    if (!singleDrop && (!section || !String(section).trim())) {
      return res.json({
        success: false,
        message: "Please select a collection or mark this product as a single-drop",
      });
    }

    // Validate price
    if (!price || isNaN(Number(price)) || Number(price) <= 0) {
      return res.json({
        success: false,
        message: "Price is required and must be greater than 0",
      });
    }
    const hasProductImage = PRODUCT_IMAGE_FIELDS.some(
      (field) => req.files?.[field]?.[0]
    );

    if (!hasProductImage) {
      return res.json({
        success: false,
        message: "At least one product image is required",
      });
    }

    let imagesData = await getProductImagesFromRequest(req.files);

    // Resolve collection name + sectionId unless marked as single-drop
    let sectionName = "";
    let sectionId = null;
    if (!singleDrop) {
      const resolved = await resolveSectionReference(section);
      if (resolved === null) {
        return res.json({
          success: false,
          message: "Selected collection was not found",
        });
      }
      sectionName = resolved.sectionName;
      sectionId = resolved.sectionId;
    }

    const productData = {
      name,
      description,
      tagline,
      specificDetails,
      story,
      onSale: onSale === true || onSale === "true" ? true : false,
      salePrice: salePrice ? Number(salePrice) : 0,
      price: Number(price),
      section: sectionName,
      sectionId,
      isSingleDrop: singleDrop,
      bestseller: bestseller === true || bestseller === "true" ? true : false,
      preorder: preorder === true || preorder === "true" ? true : false,
      sizes: parseArrayField(sizes),
      colors: parseArrayField(colors),
      image: imagesData,
      weight: Number(weight) || 0,
      fitLength: parseArrayField(fitLength),
      sellPiecesSeparately: allowSeparatePieces,
      setPieces: parsedSetPieces.pieces,
      date: Date.now(),
    };

    // console.log(productData);

    const product = new productModel(productData);
    await product.save();

    res.json({ success: true, message: "Product added successfully" });
  } catch (error) {
    console.log(error);

    res.json({ success: false, message: error.message });
  }
};

// Update product
const updateProduct = async (req, res) => {
  try {
    const {
      id,
      name,
      description,
      tagline,
      specificDetails,
      price,
      section,
      isSingleDrop,
      sizes,
      colors,
      bestseller,
      preorder,
      onSale,
      salePrice,
      soldOut,
      weight,
      fitLength,
      sellPiecesSeparately,
      setPieces,
    } = req.body;

    const product = await productModel.findById(id);

    if (!product) {
      return res.json({ success: false, message: "Product not found" });
    }

    const nextIsSingleDrop =
      typeof isSingleDrop !== "undefined"
        ? parseBooleanField(isSingleDrop)
        : Boolean(product.isSingleDrop);

    const nextSellPiecesSeparately =
      typeof sellPiecesSeparately !== "undefined"
        ? parseBooleanField(sellPiecesSeparately)
        : Boolean(product.sellPiecesSeparately);

    const candidateSetPieces =
      typeof setPieces !== "undefined" ? setPieces : product.setPieces;
    const parsedSetPieces = parseAndValidateSetPieces(
      candidateSetPieces,
      nextSellPiecesSeparately,
    );

    if (!parsedSetPieces.valid) {
      return res.json({
        success: false,
        message: parsedSetPieces.message,
      });
    }

    let resolvedSection;
    let resolvedSectionId;
    if (nextIsSingleDrop) {
      resolvedSection = "";
      resolvedSectionId = null;
    } else if (typeof section !== "undefined") {
      const resolved = await resolveSectionReference(section);
      if (resolved === null) {
        return res.json({
          success: false,
          message: "Selected collection was not found",
        });
      }
      if (!resolved.sectionName) {
        return res.json({
          success: false,
          message: "Collection is required unless product is a single-drop",
        });
      }
      resolvedSection = resolved.sectionName;
      resolvedSectionId = resolved.sectionId;
    } else if (!product.section || !String(product.section).trim()) {
      return res.json({
        success: false,
        message: "Collection is required unless product is a single-drop",
      });
    }

    const updateFields = {
      ...(name && { name }),
      ...(description && { description }),
      ...(tagline && { tagline }),
      ...(specificDetails && { specificDetails }),
      ...(price && { price: Number(price) }),
      ...(typeof isSingleDrop !== "undefined" && {
        isSingleDrop: nextIsSingleDrop,
      }),
      ...(typeof resolvedSection !== "undefined" && {
        section: resolvedSection,
      }),
      ...(typeof resolvedSectionId !== "undefined" && {
        sectionId: resolvedSectionId,
      }),
      ...(sizes && { sizes: parseArrayField(sizes) }),
      ...(colors && { colors: parseArrayField(colors) }),
      ...(typeof bestseller !== "undefined" && {
        bestseller: parseBooleanField(bestseller),
      }),
      ...(typeof preorder !== "undefined" && {
        preorder: parseBooleanField(preorder),
      }),
      ...(typeof soldOut !== "undefined" && {
        soldOut: parseBooleanField(soldOut),
      }),
      ...(typeof onSale !== "undefined" && {
        onSale: parseBooleanField(onSale),
      }),
      ...(typeof salePrice !== "undefined" && { salePrice: Number(salePrice) }),
      ...(typeof weight !== "undefined" && { weight: Number(weight) }),
      ...(fitLength && { fitLength: parseArrayField(fitLength) }),
      ...(typeof sellPiecesSeparately !== "undefined" && {
        sellPiecesSeparately: nextSellPiecesSeparately,
      }),
      ...((typeof setPieces !== "undefined" ||
        typeof sellPiecesSeparately !== "undefined") && {
        setPieces: parsedSetPieces.pieces,
      }),
    };

    const currentImages = Array.isArray(product.image)
      ? product.image.slice(0, MAX_PRODUCT_IMAGES)
      : [];
    const updatedImages = [...currentImages];
    const replacedPublicIds = [];
    let imagesWereUpdated = false;

    for (const [index, field] of PRODUCT_IMAGE_FIELDS.entries()) {
      const file = req.files?.[field]?.[0];
      if (!file) continue;

      const existingImage = updatedImages[index];
      const uploadedImage = await uploadProductImage(file);

      if (existingImage?.public_id) {
        replacedPublicIds.push(existingImage.public_id);
      }

      updatedImages[index] = uploadedImage;
      imagesWereUpdated = true;
    }

    if (imagesWereUpdated) {
      updateFields.image = updatedImages.filter(Boolean).slice(0, MAX_PRODUCT_IMAGES);
    }

    await productModel.findByIdAndUpdate(id, updateFields);

    if (replacedPublicIds.length > 0) {
      await Promise.allSettled(
        replacedPublicIds.map((publicId) => cloudinary.uploader.destroy(publicId))
      );
    }

    res.json({ success: true, message: "Product updated successfully" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// function for listing all products
const listProducts = async (req, res) => {
  try {
    const { type } = req.query;
    let filter = {};
    if (type === "single-drop") {
      filter = { $or: [{ isSingleDrop: true }, { section: { $in: ["", null] } }] };
    } else if (type === "collection") {
      filter = {
        isSingleDrop: { $ne: true },
        section: { $nin: ["", null] },
      };
    }

    const products = await productModel.find(filter);
    res.json({ success: true, products });
  } catch (error) {
    console.log(error);

    res.json({ success: false, message: error.message });
  }
};

// function for removing a product
const removeProduct = async (req, res) => {
  try {
    const product = await productModel.findById(req.body.id);
    if (!product) {
      return res.json({ success: false, message: "Product not found" });
    }

    // Delete images from Cloudinary
    if (product.image && Array.isArray(product.image)) {
      for (const img of product.image) {
        if (img.public_id) {
          await cloudinary.uploader.destroy(img.public_id);
        }
      }
    }

    await productModel.findByIdAndDelete(req.body.id);
    res.json({
      success: true,
      message: "Product and images removed successfully",
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// function for single product details
const singleProduct = async (req, res) => {
  try {
    const { productId } = req.body;
    const product = await productModel.findById(productId);
    res.json({ success: true, product });
  } catch (error) {
    console.log(error);

    res.json({ success: false, message: error.message });
  }
};

export {
  listProducts,
  addProduct,
  removeProduct,
  singleProduct,
  updateProduct,
};
