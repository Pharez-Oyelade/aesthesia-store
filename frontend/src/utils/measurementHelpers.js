export const ADDITIONAL_NOTES_KEY = "additionalNotes";
export const CUSTOM_COLOR_NOTE_KEY = "customColorNote";
export const SET_PIECE_KEY = "setPiece";

export const DEFAULT_MEASUREMENT_FIELDS = [
  { name: "waist", label: "Waist (in)", placeholder: "e.g. 28" },
  { name: "length", label: "Length (in)", placeholder: "e.g. 42" },
  { name: "hips", label: "Hips (in)", placeholder: "e.g. 38" },
  { name: "bust", label: "Bust (in)", placeholder: "e.g. 34" },
  { name: "sleeveLength", label: "Sleeve Length (in)", placeholder: "e.g. 23" },
];

const RESERVED_MEASUREMENT_KEYS = new Set([
  CUSTOM_COLOR_NOTE_KEY,
  "note",
  SET_PIECE_KEY,
  ADDITIONAL_NOTES_KEY,
  "fitLength",
]);

const KNOWN_MEASUREMENT_LABELS = {
  waist: "Waist",
  length: "Length",
  hips: "Hips",
  bust: "Bust",
  sleeveLength: "Sleeve Length",
  fitLength: "Fit Length",
};

export const sanitizeMeasurementKey = (raw = "") =>
  String(raw || "")
    .trim()
    .replace(/\./g, "")
    .replace(/^\$+/, "");

export const deriveMeasurementFieldName = (label = "", existingNames = new Set()) => {
  const cleanLabel = sanitizeMeasurementKey(label);
  const matchingDefault = DEFAULT_MEASUREMENT_FIELDS.find(
    (field) =>
      field.label.toLowerCase() === cleanLabel.toLowerCase() ||
      field.name.toLowerCase() === cleanLabel.toLowerCase(),
  );
  if (matchingDefault && !existingNames.has(matchingDefault.name.toLowerCase())) {
    return matchingDefault.name;
  }

  let candidate = cleanLabel || "measurement";
  if (RESERVED_MEASUREMENT_KEYS.has(candidate)) {
    candidate = `${candidate}Measurement`;
  }

  let unique = candidate;
  let counter = 2;
  while (existingNames.has(unique.toLowerCase())) {
    unique = `${candidate} ${counter}`;
    counter += 1;
  }
  return unique;
};

export const resolveProductMeasurementFields = (
  product,
  { isHair = false } = {},
) => {
  if (!product) return [];

  if (product.customMeasurementsEnabled === false) {
    return [];
  }

  if (
    Array.isArray(product.measurementFields) &&
    product.measurementFields.length > 0
  ) {
    return product.measurementFields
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
  }

  if (product.customMeasurementsEnabled === true) {
    return [];
  }

  // Legacy fallback: products created before configurable measurements
  return isHair ? [] : DEFAULT_MEASUREMENT_FIELDS;
};

export const formatMeasurementLabel = (key = "") => {
  const raw = String(key || "").trim();
  if (!raw) return "";
  if (KNOWN_MEASUREMENT_LABELS[raw]) return KNOWN_MEASUREMENT_LABELS[raw];
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

export const getOrderItemAdditionalNotes = (item) =>
  String(
    item?.additionalNotes ||
      item?.measurements?.[ADDITIONAL_NOTES_KEY] ||
      "",
  ).trim();

export const getOrderItemCustomColorNote = (item) =>
  String(
    item?.customColorNote ||
      item?.note ||
      item?.measurements?.[CUSTOM_COLOR_NOTE_KEY] ||
      "",
  ).trim();

export const extractDisplayMeasurements = (measurements = {}) =>
  Object.entries(measurements || {})
    .filter(
      ([key, value]) =>
        key !== CUSTOM_COLOR_NOTE_KEY &&
        key !== "note" &&
        key !== SET_PIECE_KEY &&
        key !== ADDITIONAL_NOTES_KEY &&
        String(value ?? "").trim() !== "",
    )
    .map(([key, value]) => ({
      key,
      label: formatMeasurementLabel(key),
      value: String(value).trim(),
    }));
