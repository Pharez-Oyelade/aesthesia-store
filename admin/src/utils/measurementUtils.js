export const DEFAULT_MEASUREMENT_FIELDS = [
  { name: "waist", label: "Waist (in)", placeholder: "e.g. 28" },
  { name: "length", label: "Length (in)", placeholder: "e.g. 42" },
  { name: "hips", label: "Hips (in)", placeholder: "e.g. 38" },
  { name: "bust", label: "Bust (in)", placeholder: "e.g. 34" },
  { name: "sleeveLength", label: "Sleeve Length (in)", placeholder: "e.g. 23" },
];

export const createDefaultMeasurementFields = () =>
  DEFAULT_MEASUREMENT_FIELDS.map((field) => ({ ...field }));

export const serializeMeasurementFieldsForApi = (fields = []) =>
  (Array.isArray(fields) ? fields : []).map((field) => ({
    name: String(field?.name || "").trim(),
    label: String(field?.label || "").trim(),
    placeholder: String(field?.placeholder || "").trim(),
  }));

export const validateMeasurementFieldsClient = (
  fields = [],
  enabled = false,
) => {
  if (!enabled) return null;

  if (!Array.isArray(fields) || fields.length === 0) {
    return "Please add at least one measurement field or disable custom measurements for this product";
  }

  const seenLabels = new Set();
  for (const field of fields) {
    const label = String(field?.label || "").trim();
    if (!label) {
      return "Each custom measurement field must have a label";
    }
    const lower = label.toLowerCase();
    if (seenLabels.has(lower)) {
      return `Duplicate measurement field label: "${label}"`;
    }
    seenLabels.add(lower);
  }

  return null;
};
