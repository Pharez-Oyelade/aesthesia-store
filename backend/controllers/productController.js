import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";

import productModel from "../models/productModel.js";
import { resolveSectionReference } from "../utils/sectionHelpers.js";
import { FULL_SET_LABEL } from "../utils/setPieceHelpers.js";
import {
  deriveMeasurementFieldName,
  sanitizeMeasurementKey,
} from "../utils/measurementHelpers.js";
import {
  isValidObjectIdString,
  resolveUniqueProductSlug,
  slugifyProductName,
} from "../utils/productSlugHelpers.js";
import {
  MAX_PRODUCT_IMAGES,
  MAX_SET_PIECE_IMAGES,
  PRODUCT_IMAGE_FIELDS,
} from "../utils/productImageConfig.js";

const parseArrayField = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  return JSON.parse(value);
};

const parseBooleanField = (value) => value === true || value === "true";

const generateUniqueProductSlug = async ({
  desiredSlug = "",
  name = "",
  excludeId = null,
}) => {
  const query = {
    slug: { $type: "string" },
    ...(excludeId && mongoose.Types.ObjectId.isValid(excludeId)
      ? { _id: { $ne: excludeId } }
      : {}),
  };
  const existingDocs = await productModel.find(query).select("slug").lean();
  const existingSlugs = existingDocs.map((doc) => doc.slug);

  return resolveUniqueProductSlug({
    desiredSlug,
    name,
    existingSlugs,
  });
};

const normalizeOptionalStringArray = (rawValue, fieldLabel, pieceName) => {
  if (rawValue === null || typeof rawValue === "undefined") {
    return { valid: true, value: null };
  }

  if (!Array.isArray(rawValue)) {
    return {
      valid: false,
      message: `Set piece "${pieceName}" ${fieldLabel} must be a list`,
      value: null,
    };
  }

  const deduped = [];
  const seen = new Set();
  for (const item of rawValue) {
    const cleaned = String(item ?? "").trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    deduped.push(cleaned);
  }

  return { valid: true, value: deduped };
};

const parseAndValidateSetPieceImages = (rawImages, pieceName) => {
  if (rawImages === null || typeof rawImages === "undefined") {
    return { valid: true, images: [] };
  }

  if (!Array.isArray(rawImages)) {
    return {
      valid: false,
      message: `Set piece "${pieceName}" images must be a list`,
      images: [],
    };
  }

  if (rawImages.length > MAX_SET_PIECE_IMAGES) {
    return {
      valid: false,
      message: `Set piece "${pieceName}" can have at most ${MAX_SET_PIECE_IMAGES} images`,
      images: [],
    };
  }

  const images = [];
  for (const img of rawImages) {
    const url = String(img?.url || "").trim();
    const public_id = String(img?.public_id || "").trim();
    if (!url || !public_id) {
      return {
        valid: false,
        message: `Each image for set piece "${pieceName}" must include a valid url and public_id`,
        images: [],
      };
    }
    images.push({ url, public_id });
  }

  return { valid: true, images };
};

const collectSetPiecePublicIds = (pieces = []) => {
  const ids = new Set();
  if (!Array.isArray(pieces)) return ids;
  for (const piece of pieces) {
    if (!Array.isArray(piece?.images)) continue;
    for (const img of piece.images) {
      if (img?.public_id) {
        ids.add(String(img.public_id));
      }
    }
  }
  return ids;
};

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

    const parsedImages = parseAndValidateSetPieceImages(entry?.images, name);
    if (!parsedImages.valid) {
      return { valid: false, message: parsedImages.message, pieces: [] };
    }

    const parsedSizes = normalizeOptionalStringArray(entry?.sizes, "sizes", name);
    if (!parsedSizes.valid) {
      return { valid: false, message: parsedSizes.message, pieces: [] };
    }

    const parsedColors = normalizeOptionalStringArray(entry?.colors, "colors", name);
    if (!parsedColors.valid) {
      return { valid: false, message: parsedColors.message, pieces: [] };
    }

    const parsedFitLength = normalizeOptionalStringArray(
      entry?.fitLength,
      "fit lengths",
      name,
    );
    if (!parsedFitLength.valid) {
      return { valid: false, message: parsedFitLength.message, pieces: [] };
    }

    const rawMeasurementsFlag = entry?.customMeasurementsEnabled;
    let customMeasurementsEnabled = null;
    let measurementFields = null;

    if (
      typeof rawMeasurementsFlag !== "undefined" &&
      rawMeasurementsFlag !== null &&
      rawMeasurementsFlag !== "" &&
      rawMeasurementsFlag !== "null"
    ) {
      customMeasurementsEnabled = parseBooleanField(rawMeasurementsFlag);
      if (customMeasurementsEnabled) {
        const parsedFields = parseAndValidateMeasurementFields(
          entry?.measurementFields,
          true,
        );
        if (!parsedFields.valid) {
          return {
            valid: false,
            message: `Set piece "${name}": ${parsedFields.message}`,
            pieces: [],
          };
        }
        measurementFields = parsedFields.fields;
      } else {
        measurementFields = [];
      }
    }

    normalized.push({
      name,
      price,
      salePrice,
      weight,
      images: parsedImages.images,
      description: String(entry?.description || "").trim(),
      specificDetails: String(entry?.specificDetails || "").trim(),
      sizes: parsedSizes.value,
      colors: parsedColors.value,
      fitLength: parsedFitLength.value,
      customMeasurementsEnabled,
      measurementFields,
      soldOut: parseBooleanField(entry?.soldOut),
    });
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

const parseAndValidateMeasurementFields = (rawValue, isEnabled) => {
  let list = [];
  if (rawValue) {
    try {
      list = Array.isArray(rawValue) ? rawValue : JSON.parse(rawValue);
    } catch {
      return {
        valid: false,
        message: "Invalid measurement fields format",
        fields: [],
      };
    }
  }

  if (!Array.isArray(list)) {
    return {
      valid: false,
      message: "Measurement fields must be a list",
      fields: [],
    };
  }

  const normalized = [];
  const seenLabels = new Set();
  const seenNames = new Set();

  for (const entry of list) {
    const label = String(entry?.label || "").trim();
    const placeholder = String(entry?.placeholder || "").trim();

    if (!isEnabled && !label) {
      continue;
    }

    if (!label) {
      return {
        valid: false,
        message: "Each custom measurement field must have a label",
        fields: [],
      };
    }

    const lowerLabel = label.toLowerCase();
    if (seenLabels.has(lowerLabel)) {
      return {
        valid: false,
        message: `Duplicate measurement field label: "${label}"`,
        fields: [],
      };
    }
    seenLabels.add(lowerLabel);

    const requestedName = sanitizeMeasurementKey(entry?.name || "");
    const fieldName =
      requestedName && !seenNames.has(requestedName.toLowerCase())
        ? deriveMeasurementFieldName(requestedName, seenNames)
        : deriveMeasurementFieldName(label, seenNames);
    seenNames.add(fieldName.toLowerCase());

    normalized.push({
      name: fieldName,
      label,
      placeholder,
    });
  }

  if (isEnabled === true && normalized.length === 0) {
    return {
      valid: false,
      message:
        "Please add at least one measurement field or disable custom measurements for this product",
      fields: [],
    };
  }

  return { valid: true, fields: normalized };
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

// Dedicated lightweight upload for individual set piece images (Vercel-safe single file per request)
const uploadSetPieceImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image file provided",
      });
    }

    const uploadedImage = await uploadProductImage(req.file);
    return res.json({
      success: true,
      image: uploadedImage,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to upload piece image",
    });
  }
};

// add a new product
const addProduct = async (req, res) => {
  try {
    // edit added for sale flow
    const {
      name,
      slug,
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
      extendedProductionTime,
      weight,
      fitLength,
      customMeasurementsEnabled,
      measurementFields,
      sellPiecesSeparately,
      setPieces,
      partPaymentEnabled,
      removedImageIndices,
    } = req.body;

    const singleDrop = parseBooleanField(isSingleDrop);
    const measurementsEnabledFlag =
      typeof customMeasurementsEnabled !== "undefined" &&
      customMeasurementsEnabled !== "" &&
      customMeasurementsEnabled !== "null"
        ? parseBooleanField(customMeasurementsEnabled)
        : null;
    const parsedMeasurementFields = parseAndValidateMeasurementFields(
      measurementFields,
      measurementsEnabledFlag,
    );

    if (!parsedMeasurementFields.valid) {
      return res.json({
        success: false,
        message: parsedMeasurementFields.message,
      });
    }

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

    const resolvedSlug = await generateUniqueProductSlug({
      desiredSlug: slug,
      name,
    });

    const productData = {
      name,
      slug: resolvedSlug,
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
      extendedProductionTime: parseBooleanField(extendedProductionTime),
      sizes: parseArrayField(sizes),
      colors: parseArrayField(colors),
      image: imagesData,
      weight: Number(weight) || 0,
      fitLength: parseArrayField(fitLength),
      customMeasurementsEnabled: measurementsEnabledFlag,
      measurementFields: parsedMeasurementFields.fields,
      sellPiecesSeparately: allowSeparatePieces,
      setPieces: parsedSetPieces.pieces,
      partPaymentEnabled: parseBooleanField(partPaymentEnabled),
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
      slug,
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
      extendedProductionTime,
      weight,
      fitLength,
      customMeasurementsEnabled,
      measurementFields,
      sellPiecesSeparately,
      setPieces,
      partPaymentEnabled,
      removedImageIndices,
    } = req.body;

    const product = await productModel.findById(id);

    if (!product) {
      return res.json({ success: false, message: "Product not found" });
    }

    const nextIsSingleDrop =
      typeof isSingleDrop !== "undefined"
        ? parseBooleanField(isSingleDrop)
        : Boolean(product.isSingleDrop);

    const nextCustomMeasurementsEnabled =
      typeof customMeasurementsEnabled !== "undefined" &&
      customMeasurementsEnabled !== "" &&
      customMeasurementsEnabled !== "null"
        ? parseBooleanField(customMeasurementsEnabled)
        : product.customMeasurementsEnabled ?? null;

    const candidateMeasurementFields =
      typeof measurementFields !== "undefined"
        ? measurementFields
        : product.measurementFields;
    const parsedMeasurementFields = parseAndValidateMeasurementFields(
      candidateMeasurementFields,
      nextCustomMeasurementsEnabled,
    );

    if (!parsedMeasurementFields.valid) {
      return res.json({
        success: false,
        message: parsedMeasurementFields.message,
      });
    }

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

    let resolvedSlug;
    if (typeof slug !== "undefined") {
      const trimmedSlug = String(slug || "").trim();
      if (trimmedSlug) {
        const normalizedSlug = slugifyProductName(trimmedSlug);
        if (!normalizedSlug) {
          return res.json({
            success: false,
            message: "Slug must contain alphanumeric characters",
          });
        }
        const conflict = await productModel
          .findOne({ slug: normalizedSlug, _id: { $ne: id } })
          .select("_id name")
          .lean();
        if (conflict) {
          return res.json({
            success: false,
            message: `Slug "${normalizedSlug}" is already in use by "${conflict.name}"`,
          });
        }
        resolvedSlug = normalizedSlug;
      } else {
        resolvedSlug = await generateUniqueProductSlug({
          name: name || product.name,
          excludeId: id,
        });
      }
    } else if (!product.slug) {
      resolvedSlug = await generateUniqueProductSlug({
        name: name || product.name,
        excludeId: id,
      });
    }

    const updateFields = {
      ...(name && { name }),
      ...(typeof resolvedSlug !== "undefined" && { slug: resolvedSlug }),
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
      ...(typeof extendedProductionTime !== "undefined" && {
        extendedProductionTime: parseBooleanField(extendedProductionTime),
      }),
      ...(typeof onSale !== "undefined" && {
        onSale: parseBooleanField(onSale),
      }),
      ...(typeof salePrice !== "undefined" && { salePrice: Number(salePrice) }),
      ...(typeof weight !== "undefined" && { weight: Number(weight) }),
      ...(fitLength && { fitLength: parseArrayField(fitLength) }),
      ...(typeof customMeasurementsEnabled !== "undefined" && {
        customMeasurementsEnabled: nextCustomMeasurementsEnabled,
      }),
      ...((typeof measurementFields !== "undefined" ||
        typeof customMeasurementsEnabled !== "undefined") && {
        measurementFields: parsedMeasurementFields.fields,
      }),
      ...(typeof sellPiecesSeparately !== "undefined" && {
        sellPiecesSeparately: nextSellPiecesSeparately,
      }),
      ...((typeof setPieces !== "undefined" ||
        typeof sellPiecesSeparately !== "undefined") && {
        setPieces: parsedSetPieces.pieces,
      }),
      ...(typeof partPaymentEnabled !== "undefined" && {
        partPaymentEnabled: parseBooleanField(partPaymentEnabled),
      }),
    };

    const currentImages = Array.isArray(product.image)
      ? product.image.slice(0, MAX_PRODUCT_IMAGES)
      : [];
    const updatedImages = [...currentImages];
    const replacedPublicIds = [];
    let imagesWereUpdated = false;

    if (typeof removedImageIndices !== "undefined" && removedImageIndices !== "") {
      let parsedRemoved = [];
      try {
        parsedRemoved = Array.isArray(removedImageIndices)
          ? removedImageIndices
          : JSON.parse(removedImageIndices);
      } catch {
        return res.json({
          success: false,
          message: "Invalid removedImageIndices format",
        });
      }

      if (Array.isArray(parsedRemoved)) {
        for (const rawIndex of parsedRemoved) {
          const index = Number(rawIndex);
          if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= MAX_PRODUCT_IMAGES
          ) {
            continue;
          }
          const field = PRODUCT_IMAGE_FIELDS[index];
          if (req.files?.[field]?.[0]) {
            continue;
          }
          const existingImage = updatedImages[index];
          if (existingImage) {
            if (existingImage.public_id) {
              replacedPublicIds.push(existingImage.public_id);
            }
            updatedImages[index] = null;
            imagesWereUpdated = true;
          }
        }
      }
    }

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
      const finalImages = updatedImages
        .filter(Boolean)
        .slice(0, MAX_PRODUCT_IMAGES);
      if (finalImages.length === 0) {
        return res.json({
          success: false,
          message: "At least one product image is required",
        });
      }
      updateFields.image = finalImages;
    }

    const setPiecesChanged =
      typeof setPieces !== "undefined" ||
      typeof sellPiecesSeparately !== "undefined";
    const activePiecePublicIds = collectSetPiecePublicIds(
      setPiecesChanged ? parsedSetPieces.pieces : product.setPieces,
    );
    const nextProductPublicIds = new Set(
      (updateFields.image || currentImages)
        .map((img) => img?.public_id)
        .filter(Boolean)
        .map(String),
    );

    if (setPiecesChanged) {
      const previousPiecePublicIds = collectSetPiecePublicIds(product.setPieces);
      for (const oldPublicId of previousPiecePublicIds) {
        if (
          !activePiecePublicIds.has(oldPublicId) &&
          !nextProductPublicIds.has(oldPublicId)
        ) {
          replacedPublicIds.push(oldPublicId);
        }
      }
    }

    const uniqueReplacedPublicIds = [...new Set(replacedPublicIds)].filter(
      (publicId) =>
        !nextProductPublicIds.has(String(publicId)) &&
        !activePiecePublicIds.has(String(publicId)),
    );

    await productModel.findByIdAndUpdate(id, updateFields);

    if (uniqueReplacedPublicIds.length > 0) {
      await Promise.allSettled(
        uniqueReplacedPublicIds.map((publicId) =>
          cloudinary.uploader.destroy(publicId),
        ),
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

    // Delete main product and set piece images from Cloudinary
    const publicIdsToDelete = new Set();
    if (product.image && Array.isArray(product.image)) {
      for (const img of product.image) {
        if (img?.public_id) {
          publicIdsToDelete.add(String(img.public_id));
        }
      }
    }
    for (const piecePublicId of collectSetPiecePublicIds(product.setPieces)) {
      publicIdsToDelete.add(piecePublicId);
    }
    if (publicIdsToDelete.size > 0) {
      await Promise.allSettled(
        [...publicIdsToDelete].map((publicId) =>
          cloudinary.uploader.destroy(publicId),
        ),
      );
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
    const { productId, slug } = req.body;
    const rawLookup = String(slug || productId || "").trim();
    if (!rawLookup) {
      return res.json({ success: true, product: null });
    }

    let decoded = rawLookup;
    try {
      decoded = decodeURIComponent(rawLookup).trim();
    } catch {
      decoded = rawLookup;
    }

    const lower = decoded.toLowerCase();
    const normalizedSlug = slugifyProductName(decoded);

    let product = await productModel.findOne({ slug: lower });
    if (!product && normalizedSlug && normalizedSlug !== lower) {
      product = await productModel.findOne({ slug: normalizedSlug });
    }

    if (!product && isValidObjectIdString(decoded)) {
      product = await productModel.findById(decoded);
    }

    if (!product && normalizedSlug) {
      const legacyProducts = await productModel.find({
        $or: [{ slug: { $exists: false } }, { slug: null }, { slug: "" }],
      });
      product =
        legacyProducts.find(
          (item) => slugifyProductName(item.name) === normalizedSlug,
        ) || null;
    }

    res.json({ success: true, product });
  } catch (error) {
    console.log(error);

    res.json({ success: false, message: error.message });
  }
};

// Bulk toggle part-payment / exhibition pickup eligibility for selected products
const bulkUpdatePartPayment = async (req, res) => {
  try {
    const { productIds, partPaymentEnabled } = req.body;
    const enabled = parseBooleanField(partPaymentEnabled);

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one product ID",
      });
    }

    const validIds = productIds
      .map((id) => String(id || "").trim())
      .filter((id) => mongoose.Types.ObjectId.isValid(id));

    if (validIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid product IDs provided",
      });
    }

    const result = await productModel.updateMany(
      { _id: { $in: validIds } },
      { $set: { partPaymentEnabled: enabled } },
    );

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount} product(s)`,
      modifiedCount: result.modifiedCount,
      matchedCount: result.matchedCount,
      partPaymentEnabled: enabled,
    });
  } catch (error) {
    console.error("Bulk part-payment update error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export {
  listProducts,
  addProduct,
  removeProduct,
  singleProduct,
  updateProduct,
  bulkUpdatePartPayment,
  uploadSetPieceImage,
  parseAndValidateSetPieces,
};
