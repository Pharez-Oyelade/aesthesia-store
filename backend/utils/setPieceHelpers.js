import {
  DEFAULT_MEASUREMENT_FIELDS,
  sanitizeMeasurementKey,
} from "./measurementHelpers.js";

export const SET_PIECE_KEY = "setPiece";
export const FULL_SET_LABEL = "Full Set";

export const parseMeasurementsSafe = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

export const hasSeparatePieces = (product) =>
  Boolean(product?.sellPiecesSeparately) &&
  Array.isArray(product?.setPieces) &&
  product.setPieces.length > 0;

export const findMatchingSetPiece = (product, setPieceName = "") => {
  if (!hasSeparatePieces(product)) return null;
  const normalized = String(setPieceName || "").trim().toLowerCase();
  if (!normalized || normalized === FULL_SET_LABEL.toLowerCase()) {
    return null;
  }

  return (
    product.setPieces.find(
      (piece) =>
        String(piece?.name || "").trim().toLowerCase() === normalized,
    ) || null
  );
};

export const isPieceDetailed = (piece) => {
  if (!piece) return false;
  const hasImages =
    Array.isArray(piece.images) && piece.images.some((img) => Boolean(img?.url));
  const hasDescription = Boolean(String(piece.description || "").trim());
  const hasSpecificDetails = Boolean(
    String(piece.specificDetails || "").trim(),
  );
  return hasImages || hasDescription || hasSpecificDetails;
};

export const isSetPieceSoldOut = (product, setPieceName = "") => {
  if (!product) return false;
  if (product.soldOut) return true;
  const matchedPiece = findMatchingSetPiece(product, setPieceName);
  return Boolean(matchedPiece?.soldOut);
};

const filterValidImages = (images) =>
  Array.isArray(images)
    ? images.filter((img) => Boolean(img && typeof img.url === "string" && img.url.trim()))
    : [];

export const resolveProductOptionImages = (product, setPieceName = "") => {
  if (!product) return [];
  const matchedPiece = findMatchingSetPiece(product, setPieceName);
  const pieceImages = filterValidImages(matchedPiece?.images);
  if (pieceImages.length > 0) {
    return pieceImages;
  }
  return filterValidImages(product.image);
};

export const resolveProductOptionPrimaryImage = (product, setPieceName = "") => {
  const images = resolveProductOptionImages(product, setPieceName);
  return images[0] || null;
};

const normalizeMeasurementFieldsList = (fields = []) =>
  (Array.isArray(fields) ? fields : [])
    .map((field) => {
      const label = String(field?.label || "").trim();
      const name = sanitizeMeasurementKey(field?.name || label);
      if (!label || !name) return null;
      return {
        name,
        label,
        placeholder: String(field?.placeholder || "").trim(),
      };
    })
    .filter(Boolean);

const resolveParentMeasurementFields = (product, { isHair = false } = {}) => {
  if (!product) return [];
  if (product.customMeasurementsEnabled === false) return [];
  if (
    Array.isArray(product.measurementFields) &&
    product.measurementFields.length > 0
  ) {
    return normalizeMeasurementFieldsList(product.measurementFields);
  }
  if (product.customMeasurementsEnabled === true) return [];
  return isHair ? [] : DEFAULT_MEASUREMENT_FIELDS;
};

export const resolveProductOptionPricing = (product, setPieceName = "") => {
  if (!product) {
    return {
      basePrice: 0,
      unitPrice: 0,
      isOnSale: false,
      salePrice: 0,
      weight: 0,
      pieceLabel: String(setPieceName || "").trim(),
      isIndividualPiece: false,
    };
  }

  const matchedPiece = findMatchingSetPiece(product, setPieceName);
  if (matchedPiece) {
    const basePrice = Number(matchedPiece.price) || 0;
    const rawSalePrice = Number(matchedPiece.salePrice) || 0;
    const isOnSale = Boolean(product.onSale && rawSalePrice > 0);
    const hasPieceWeight =
      matchedPiece.weight !== undefined &&
      matchedPiece.weight !== null &&
      String(matchedPiece.weight).trim() !== "";

    return {
      basePrice,
      unitPrice: isOnSale ? rawSalePrice : basePrice,
      isOnSale,
      salePrice: isOnSale ? rawSalePrice : 0,
      weight: hasPieceWeight
        ? Number(matchedPiece.weight) || 0
        : Number(product.weight) || 0,
      pieceLabel: String(matchedPiece.name || "").trim(),
      isIndividualPiece: true,
    };
  }

  const basePrice = Number(product.price) || 0;
  const rawSalePrice = Number(product.salePrice) || 0;
  const isOnSale = Boolean(product.onSale && rawSalePrice > 0);

  return {
    basePrice,
    unitPrice: isOnSale ? rawSalePrice : basePrice,
    isOnSale,
    salePrice: isOnSale ? rawSalePrice : 0,
    weight: Number(product.weight) || 0,
    pieceLabel: hasSeparatePieces(product) ? FULL_SET_LABEL : "",
    isIndividualPiece: false,
  };
};

export const resolveProductOptionDetails = (
  product,
  setPieceName = "",
  { isHair = false } = {},
) => {
  const pricing = resolveProductOptionPricing(product, setPieceName);
  const parentImages = filterValidImages(product?.image);
  const parentDescription = String(product?.description || "");
  const parentSpecificDetails = String(product?.specificDetails || "");
  const parentSizes = Array.isArray(product?.sizes) ? product.sizes : [];
  const parentColors = Array.isArray(product?.colors) ? product.colors : [];
  const parentFitLength = Array.isArray(product?.fitLength)
    ? product.fitLength
    : [];
  const parentMeasurementFields = resolveParentMeasurementFields(product, {
    isHair,
  });

  if (!product) {
    return {
      ...pricing,
      soldOut: false,
      isPieceSoldOut: false,
      images: [],
      primaryImageUrl: "",
      isUsingPieceImages: false,
      description: "",
      isUsingPieceDescription: false,
      specificDetails: "",
      sizes: [],
      colors: [],
      fitLength: [],
      customMeasurementsEnabled: null,
      measurementFields: [],
    };
  }

  const matchedPiece = findMatchingSetPiece(product, setPieceName);
  if (!matchedPiece) {
    return {
      ...pricing,
      soldOut: Boolean(product.soldOut),
      isPieceSoldOut: false,
      images: parentImages,
      primaryImageUrl: parentImages[0]?.url || "",
      isUsingPieceImages: false,
      description: parentDescription,
      isUsingPieceDescription: false,
      specificDetails: parentSpecificDetails,
      sizes: parentSizes,
      colors: parentColors,
      fitLength: parentFitLength,
      customMeasurementsEnabled: product.customMeasurementsEnabled ?? null,
      measurementFields: parentMeasurementFields,
    };
  }

  const pieceImages = filterValidImages(matchedPiece.images);
  const isUsingPieceImages = pieceImages.length > 0;
  const images = isUsingPieceImages ? pieceImages : parentImages;

  const trimmedPieceDescription = String(matchedPiece.description || "").trim();
  const isUsingPieceDescription = Boolean(trimmedPieceDescription);
  const description = isUsingPieceDescription
    ? trimmedPieceDescription
    : parentDescription;

  const trimmedPieceSpecificDetails = String(
    matchedPiece.specificDetails || "",
  ).trim();
  const specificDetails = trimmedPieceSpecificDetails
    ? trimmedPieceSpecificDetails
    : isUsingPieceDescription
      ? ""
      : parentSpecificDetails;

  const sizes = Array.isArray(matchedPiece.sizes)
    ? matchedPiece.sizes
    : parentSizes;
  const colors = Array.isArray(matchedPiece.colors)
    ? matchedPiece.colors
    : parentColors;
  const fitLength = Array.isArray(matchedPiece.fitLength)
    ? matchedPiece.fitLength
    : parentFitLength;

  let customMeasurementsEnabled = product.customMeasurementsEnabled ?? null;
  let measurementFields = parentMeasurementFields;
  if (matchedPiece.customMeasurementsEnabled === false) {
    customMeasurementsEnabled = false;
    measurementFields = [];
  } else if (matchedPiece.customMeasurementsEnabled === true) {
    customMeasurementsEnabled = true;
    measurementFields = normalizeMeasurementFieldsList(
      matchedPiece.measurementFields,
    );
  }

  const isPieceSoldOut = Boolean(matchedPiece.soldOut);

  return {
    ...pricing,
    soldOut: Boolean(product.soldOut || isPieceSoldOut),
    isPieceSoldOut,
    images,
    primaryImageUrl: images[0]?.url || "",
    isUsingPieceImages,
    description,
    isUsingPieceDescription,
    specificDetails,
    sizes,
    colors,
    fitLength,
    customMeasurementsEnabled,
    measurementFields,
  };
};

export const getOrderItemSetPiece = (item) =>
  String(item?.setPiece || item?.measurements?.[SET_PIECE_KEY] || "").trim();
