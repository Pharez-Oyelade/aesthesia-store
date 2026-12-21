import {
  createDefaultMeasurementFields,
  serializeMeasurementFieldsForApi,
  validateMeasurementFieldsClient,
} from "./measurementUtils.js";

export const MAX_SET_PIECE_IMAGES = 6;

export const STANDARD_SIZE_SUGGESTIONS = [
  "6",
  "8",
  "10",
  "12",
  "14",
  "16",
  "18",
  "20",
  "22",
];

export const STANDARD_FIT_LENGTH_SUGGESTIONS = ["Petite", "Regular", "Tall"];

export const createEmptySetPiece = (name = "") => ({
  name,
  price: "",
  salePrice: "",
  weight: "",
  images: [],
  description: "",
  specificDetails: "",
  soldOut: false,
  sizesMode: "inherit",
  sizes: [],
  colorsMode: "inherit",
  colors: [],
  fitLengthMode: "inherit",
  fitLength: [],
  measurementsMode: "inherit",
  measurementFields: [],
});

const deriveArrayMode = (value) => {
  if (value === null || typeof value === "undefined") return "inherit";
  if (Array.isArray(value) && value.length === 0) return "none";
  return "custom";
};

const cleanStringArray = (items = []) => {
  const result = [];
  const seen = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    const cleaned = String(item ?? "").trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
};

export const hydrateSetPieceForEditor = (piece = {}) => {
  const sizesMode = deriveArrayMode(piece.sizes);
  const colorsMode = deriveArrayMode(piece.colors);
  const fitLengthMode = deriveArrayMode(piece.fitLength);

  let measurementsMode = "inherit";
  if (piece.customMeasurementsEnabled === false) {
    measurementsMode = "none";
  } else if (piece.customMeasurementsEnabled === true) {
    measurementsMode = "custom";
  }

  return {
    name: piece.name || "",
    price: piece.price ?? "",
    salePrice: piece.salePrice > 0 ? piece.salePrice : "",
    weight:
      piece.weight !== undefined && piece.weight !== null ? piece.weight : "",
    images: Array.isArray(piece.images)
      ? piece.images
          .filter((img) => Boolean(img?.url && img?.public_id))
          .slice(0, MAX_SET_PIECE_IMAGES)
          .map((img) => ({ url: img.url, public_id: img.public_id }))
      : [],
    description: piece.description || "",
    specificDetails: piece.specificDetails || "",
    soldOut: Boolean(piece.soldOut),
    sizesMode,
    sizes: sizesMode === "custom" ? cleanStringArray(piece.sizes) : [],
    colorsMode,
    colors: colorsMode === "custom" ? cleanStringArray(piece.colors) : [],
    fitLengthMode,
    fitLength:
      fitLengthMode === "custom" ? cleanStringArray(piece.fitLength) : [],
    measurementsMode,
    measurementFields:
      measurementsMode === "custom"
        ? Array.isArray(piece.measurementFields) &&
          piece.measurementFields.length > 0
          ? piece.measurementFields.map((f) => ({
              name: f.name || "",
              label: f.label || "",
              placeholder: f.placeholder || "",
            }))
          : createDefaultMeasurementFields()
        : [],
  };
};

export const isSetPieceDetailed = (piece = {}) => {
  const hasImages = Array.isArray(piece?.images) && piece.images.length > 0;
  const hasDescription = Boolean(String(piece?.description || "").trim());
  const hasSpecificDetails = Boolean(
    String(piece?.specificDetails || "").trim(),
  );
  return hasImages || hasDescription || hasSpecificDetails;
};

export const getSetPieceSummaryChips = (piece = {}) => {
  const chips = [];
  const imageCount = Array.isArray(piece?.images) ? piece.images.filter(Boolean).length : 0;
  if (imageCount > 0) {
    chips.push({
      label: `${imageCount} photo${imageCount === 1 ? "" : "s"}`,
      tone: "blue",
    });
  }
  if (String(piece?.description || "").trim()) {
    chips.push({ label: "Description", tone: "slate" });
  }
  if (String(piece?.specificDetails || "").trim()) {
    chips.push({ label: "Specific details", tone: "slate" });
  }
  if (piece?.sizesMode === "custom") {
    chips.push({ label: `Custom sizes (${piece.sizes?.length || 0})`, tone: "purple" });
  } else if (piece?.sizesMode === "none") {
    chips.push({ label: "No sizes", tone: "amber" });
  }
  if (piece?.colorsMode === "custom") {
    chips.push({ label: `Custom colors (${piece.colors?.length || 0})`, tone: "purple" });
  } else if (piece?.colorsMode === "none") {
    chips.push({ label: "No colors", tone: "amber" });
  }
  if (piece?.fitLengthMode === "custom") {
    chips.push({ label: `Custom lengths (${piece.fitLength?.length || 0})`, tone: "purple" });
  } else if (piece?.fitLengthMode === "none") {
    chips.push({ label: "No fit length", tone: "amber" });
  }
  if (piece?.measurementsMode === "custom") {
    chips.push({
      label: `Custom measurements (${piece.measurementFields?.length || 0})`,
      tone: "purple",
    });
  } else if (piece?.measurementsMode === "none") {
    chips.push({ label: "Measurements off", tone: "amber" });
  }
  if (piece?.soldOut) {
    chips.push({ label: "Sold out", tone: "red" });
  }
  return chips;
};

const serializeTriStateArray = (mode, values) => {
  if (mode === "none") return [];
  if (mode === "custom") return cleanStringArray(values);
  return null;
};

export const serializeSetPiecesForApi = (pieces = []) =>
  pieces.map((piece) => {
    const sizesMode = piece?.sizesMode || deriveArrayMode(piece?.sizes);
    const colorsMode = piece?.colorsMode || deriveArrayMode(piece?.colors);
    const fitLengthMode =
      piece?.fitLengthMode || deriveArrayMode(piece?.fitLength);

    let measurementsMode = piece?.measurementsMode;
    if (!measurementsMode) {
      if (piece?.customMeasurementsEnabled === false) measurementsMode = "none";
      else if (piece?.customMeasurementsEnabled === true)
        measurementsMode = "custom";
      else measurementsMode = "inherit";
    }

    const uploadedImages = Array.isArray(piece?.images)
      ? piece.images
          .filter(
            (img) =>
              img &&
              typeof img === "object" &&
              typeof img.url === "string" &&
              typeof img.public_id === "string" &&
              img.url.trim() &&
              img.public_id.trim(),
          )
          .slice(0, MAX_SET_PIECE_IMAGES)
          .map((img) => ({
            url: img.url.trim(),
            public_id: img.public_id.trim(),
          }))
      : [];

    return {
      name: String(piece?.name || "").trim(),
      price:
        piece?.price === "" || piece?.price === undefined
          ? ""
          : Number(piece.price),
      salePrice:
        piece?.salePrice === "" || piece?.salePrice === undefined
          ? 0
          : Number(piece.salePrice),
      weight:
        piece?.weight === "" ||
        piece?.weight === undefined ||
        piece?.weight === null
          ? null
          : Number(piece.weight),
      images: uploadedImages,
      description: String(piece?.description || "").trim(),
      specificDetails: String(piece?.specificDetails || "").trim(),
      sizes: serializeTriStateArray(sizesMode, piece?.sizes),
      colors: serializeTriStateArray(colorsMode, piece?.colors),
      fitLength: serializeTriStateArray(fitLengthMode, piece?.fitLength),
      customMeasurementsEnabled:
        measurementsMode === "none"
          ? false
          : measurementsMode === "custom"
            ? true
            : null,
      measurementFields:
        measurementsMode === "none"
          ? []
          : measurementsMode === "custom"
            ? serializeMeasurementFieldsForApi(piece?.measurementFields)
            : null,
      soldOut: Boolean(piece?.soldOut),
    };
  });

const isFileLike = (item) =>
  typeof File !== "undefined" && item instanceof File;

export const uploadPendingSetPieceImages = async (
  pieces = [],
  { backendUrl, token, axiosInstance, uploadFn } = {},
) => {
  const updatedPieces = [];

  for (const piece of pieces) {
    const rawImages = Array.isArray(piece?.images) ? piece.images : [];
    const nextImages = [];

    for (const img of rawImages) {
      if (!img) continue;

      if (
        typeof img === "object" &&
        typeof img.url === "string" &&
        typeof img.public_id === "string" &&
        !isFileLike(img)
      ) {
        nextImages.push({ url: img.url, public_id: img.public_id });
        continue;
      }

      if (isFileLike(img) || (img && typeof img === "object" && img.name && typeof img.size === "number")) {
        if (typeof uploadFn === "function") {
          const uploaded = await uploadFn(img, piece);
          if (!uploaded?.url || !uploaded?.public_id) {
            throw new Error(
              `Failed to upload image for piece "${piece?.name || "Unnamed"}"`,
            );
          }
          nextImages.push({
            url: uploaded.url,
            public_id: uploaded.public_id,
          });
          continue;
        }

        const formData = new FormData();
        formData.append("image", img);
        const client = axiosInstance;
        const response = await client.post(
          `${backendUrl}/api/product/upload-piece-image`,
          formData,
          {
            headers: {
              "Content-Type": "multipart/form-data",
              token,
            },
          },
        );
        if (!response?.data?.success || !response?.data?.image?.url) {
          throw new Error(
            response?.data?.message ||
              `Failed to upload image for piece "${piece?.name || "Unnamed"}"`,
          );
        }
        nextImages.push({
          url: response.data.image.url,
          public_id: response.data.image.public_id,
        });
      }
    }

    updatedPieces.push({
      ...piece,
      images: nextImages,
    });
  }

  return updatedPieces;
};

export const validateSetPiecesClient = (pieces = [], enabled = false) => {
  if (!enabled) return null;

  if (!Array.isArray(pieces) || pieces.length === 0) {
    return "Please add at least one set piece when separate piece selling is enabled";
  }

  const seenNames = new Set();
  for (const piece of pieces) {
    const name = String(piece?.name || "").trim();
    if (!name) {
      return "Each set piece must have a name";
    }
    const lower = name.toLowerCase();
    if (lower === "full set") {
      return '"Full Set" is reserved for the main product price. Please name individual pieces (e.g., Top, Trousers).';
    }
    if (seenNames.has(lower)) {
      return `Duplicate set piece name: "${name}"`;
    }
    seenNames.add(lower);

    const price = Number(piece?.price);
    if (!Number.isFinite(price) || price <= 0) {
      return `Please enter a valid price greater than 0 for "${name}"`;
    }

    if (
      piece?.salePrice !== "" &&
      piece?.salePrice !== undefined &&
      piece?.salePrice !== null &&
      Number(piece.salePrice) < 0
    ) {
      return `Sale price cannot be negative for "${name}"`;
    }

    if (
      piece?.weight !== "" &&
      piece?.weight !== undefined &&
      piece?.weight !== null &&
      Number(piece.weight) < 0
    ) {
      return `Weight cannot be negative for "${name}"`;
    }

    const imageCount = Array.isArray(piece?.images)
      ? piece.images.filter(Boolean).length
      : 0;
    if (imageCount > MAX_SET_PIECE_IMAGES) {
      return `Set piece "${name}" can have at most ${MAX_SET_PIECE_IMAGES} images`;
    }

    if (piece?.measurementsMode === "custom") {
      const measurementError = validateMeasurementFieldsClient(
        piece.measurementFields,
        true,
      );
      if (measurementError) {
        return `Set piece "${name}": ${measurementError}`;
      }
    }
  }

  return null;
};
