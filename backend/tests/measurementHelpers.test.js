import test from "node:test";
import assert from "node:assert/strict";
import {
  ADDITIONAL_NOTES_KEY,
  CUSTOM_COLOR_NOTE_KEY,
  DEFAULT_MEASUREMENT_FIELDS,
  SET_PIECE_KEY,
  deriveMeasurementFieldName,
  extractDisplayMeasurements,
  getOrderItemAdditionalNotes,
  getOrderItemCustomColorNote,
  sanitizeMeasurementKey,
} from "../utils/measurementHelpers.js";
import { resolveProductMeasurementFields } from "../../frontend/src/utils/measurementHelpers.js";

test("resolveProductMeasurementFields handles legacy fallback, hair products, disabled, and custom fields", () => {
  // Legacy product (no customMeasurementsEnabled set) falls back to standard 5 fields unless hair
  const legacyClothing = { _id: "1", name: "Dress" };
  assert.deepEqual(
    resolveProductMeasurementFields(legacyClothing),
    DEFAULT_MEASUREMENT_FIELDS,
  );
  assert.deepEqual(
    resolveProductMeasurementFields(legacyClothing, { isHair: true }),
    [],
  );

  // Explicitly disabled returns []
  assert.deepEqual(
    resolveProductMeasurementFields({
      _id: "2",
      customMeasurementsEnabled: false,
      measurementFields: [{ name: "waist", label: "Waist (in)", placeholder: "" }],
    }),
    [],
  );

  // Custom fields configured by admin
  const customProduct = {
    _id: "3",
    customMeasurementsEnabled: true,
    measurementFields: [
      { name: "Top Length (in)", label: "Top Length (in)", placeholder: "e.g. 24" },
      { name: "Trouser Length (in)", label: "Trouser Length (in)", placeholder: "e.g. 42" },
    ],
  };
  assert.deepEqual(resolveProductMeasurementFields(customProduct), [
    { name: "Top Length (in)", label: "Top Length (in)", placeholder: "e.g. 24" },
    { name: "Trouser Length (in)", label: "Trouser Length (in)", placeholder: "e.g. 42" },
  ]);
});

test("sanitizeMeasurementKey and deriveMeasurementFieldName protect Mongo keys and avoid collisions", () => {
  assert.equal(sanitizeMeasurementKey("$waist.in"), "waistin");
  const seen = new Set();
  assert.equal(deriveMeasurementFieldName("Waist (in)", seen), "waist");
  seen.add("waist");
  assert.equal(deriveMeasurementFieldName("additionalNotes", seen), "additionalNotesMeasurement");
});

test("extractDisplayMeasurements isolates additionalNotes, customColorNote, and setPiece", () => {
  const item = {
    measurements: {
      waist: "28",
      sleeveLength: "23",
      "Top Length (in)": "24",
      [SET_PIECE_KEY]: "Top",
      [CUSTOM_COLOR_NOTE_KEY]: "Emerald green",
      [ADDITIONAL_NOTES_KEY]: "Please make the neckline slightly higher",
    },
  };

  assert.equal(getOrderItemCustomColorNote(item), "Emerald green");
  assert.equal(
    getOrderItemAdditionalNotes(item),
    "Please make the neckline slightly higher",
  );
  assert.deepEqual(extractDisplayMeasurements(item.measurements), [
    { key: "waist", label: "Waist", value: "28" },
    { key: "sleeveLength", label: "Sleeve Length", value: "23" },
    { key: "Top Length (in)", label: "Top Length (in)", value: "24" },
  ]);
});
