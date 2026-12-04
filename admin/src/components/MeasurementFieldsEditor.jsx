import React from "react";
import { DEFAULT_MEASUREMENT_FIELDS } from "../utils/measurementUtils";

const createEmptyField = (label = "", placeholder = "") => ({
  name: "",
  label,
  placeholder,
});

const MeasurementFieldsEditor = ({
  enabled,
  onToggle,
  fields,
  onChange,
  idPrefix = "measurement-fields",
}) => {
  const handleToggle = (checked) => {
    onToggle(checked);
    if (checked && (!Array.isArray(fields) || fields.length === 0)) {
      onChange(DEFAULT_MEASUREMENT_FIELDS.map((f) => ({ ...f })));
    }
  };

  const handleFieldChange = (index, key, value) => {
    onChange(
      (fields || []).map((field, idx) =>
        idx === index
          ? {
              ...field,
              [key]: value,
              ...(key === "label" ? { name: "" } : {}),
            }
          : field,
      ),
    );
  };

  const handleAddField = () => {
    onChange([...(fields || []), createEmptyField()]);
  };

  const handleApplyDefaults = () => {
    const existingByLabel = new Set(
      (fields || []).map((f) => String(f.label || "").trim().toLowerCase()),
    );
    const additions = DEFAULT_MEASUREMENT_FIELDS.filter(
      (def) => !existingByLabel.has(def.label.toLowerCase()),
    ).map((def) => ({ ...def }));
    onChange([...(fields || []), ...additions]);
  };

  const handleRemoveField = (index) => {
    onChange((fields || []).filter((_, idx) => idx !== index));
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <input
          id={`${idPrefix}-toggle`}
          type="checkbox"
          checked={Boolean(enabled)}
          onChange={(e) => handleToggle(e.target.checked)}
          className="mt-1 accent-red-700 w-5 h-5 cursor-pointer"
        />
        <div>
          <label
            htmlFor={`${idPrefix}-toggle`}
            className="font-semibold text-gray-800 cursor-pointer block"
          >
            Enable custom body measurements
          </label>
          <p className="text-xs text-gray-500 mt-0.5">
            Set the exact optional measurement inputs customers see on this
            product&apos;s page. Uncheck to hide custom measurements (e.g., for
            accessories or ready-only pieces).
          </p>
        </div>
      </div>

      {enabled && (
        <div className="flex flex-col gap-3 pt-2 border-t border-gray-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-gray-700">
              Measurement Input Fields
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleApplyDefaults}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition cursor-pointer"
              >
                + Standard 5 Fields
              </button>
              <button
                type="button"
                onClick={handleAddField}
                className="px-3 py-1 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 transition cursor-pointer"
              >
                + Add Field
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {(fields || []).map((field, index) => (
              <div
                key={index}
                className="bg-white border border-gray-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Field Label*
                  </label>
                  <input
                    type="text"
                    value={field.label || ""}
                    onChange={(e) =>
                      handleFieldChange(index, "label", e.target.value)
                    }
                    placeholder="e.g. Waist (in), Skirt Length (in)"
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                    required={enabled}
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Placeholder (Optional)
                  </label>
                  <input
                    type="text"
                    value={field.placeholder || ""}
                    onChange={(e) =>
                      handleFieldChange(index, "placeholder", e.target.value)
                    }
                    placeholder="e.g. e.g. 28"
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                  />
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRemoveField(index)}
                    aria-label={`Remove ${field.label || "field"}`}
                    className="px-2.5 py-1.5 text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MeasurementFieldsEditor;
