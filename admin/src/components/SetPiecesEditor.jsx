import React, { useEffect, useMemo, useState } from "react";
import { assets } from "../assets/assets";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import { createDefaultMeasurementFields } from "../utils/measurementUtils";
import ArrayInput from "./ArrayInput";
import MeasurementFieldsEditor from "./MeasurementFieldsEditor";
import {
  MAX_SET_PIECE_IMAGES,
  STANDARD_FIT_LENGTH_SUGGESTIONS,
  STANDARD_SIZE_SUGGESTIONS,
  createEmptySetPiece,
  getSetPieceSummaryChips,
} from "../utils/setPieceUtils";

const CHIP_TONE_CLASSES = {
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  slate: "bg-gray-100 text-gray-700 border-gray-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200",
};

const isFileLike = (item) =>
  typeof File !== "undefined" && item instanceof File;

const PieceImagePreview = ({ image, alt }) => {
  const objectUrl = useMemo(() => {
    if (isFileLike(image)) {
      return URL.createObjectURL(image);
    }
    return "";
  }, [image]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const src = objectUrl || (image?.url ? getOptimizedUrl(image.url, 240) : assets.upload_area);
  return (
    <img
      src={src}
      alt={alt}
      className="w-full h-full object-cover block"
    />
  );
};

const OverrideModeControl = ({ label, mode, onChange, noneLabel = "None" }) => {
  const options = [
    { id: "inherit", label: "Inherit from product" },
    { id: "custom", label: "Custom" },
    { id: "none", label: noneLabel },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold text-gray-700">{label}</span>
      <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition cursor-pointer ${
              mode === option.id
                ? "bg-white text-red-700 shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};

const SetPiecesEditor = ({
  enabled,
  onToggle,
  pieces,
  onChange,
  showSalePrice = false,
  idPrefix = "set-pieces",
}) => {
  const [expandedIndices, setExpandedIndices] = useState(() => new Set());

  const handleToggle = (checked) => {
    onToggle(checked);
    if (checked && (!Array.isArray(pieces) || pieces.length === 0)) {
      onChange([createEmptySetPiece("Top"), createEmptySetPiece("Trousers")]);
    }
  };

  const toggleExpanded = (index) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handlePieceChange = (index, field, value) => {
    onChange(
      pieces.map((piece, idx) =>
        idx === index ? { ...piece, [field]: value } : piece,
      ),
    );
  };

  const handlePiecePatch = (index, patch) => {
    onChange(
      pieces.map((piece, idx) =>
        idx === index ? { ...piece, ...patch } : piece,
      ),
    );
  };

  const handlePieceImageSelect = (pieceIndex, slotIndex, file) => {
    if (!file) return;
    const piece = pieces[pieceIndex];
    const currentImages = Array.isArray(piece?.images) ? [...piece.images] : [];
    if (slotIndex < currentImages.length) {
      currentImages[slotIndex] = file;
    } else if (currentImages.length < MAX_SET_PIECE_IMAGES) {
      currentImages.push(file);
    }
    handlePieceChange(pieceIndex, "images", currentImages.slice(0, MAX_SET_PIECE_IMAGES));
  };

  const handlePieceImageRemove = (pieceIndex, slotIndex) => {
    const piece = pieces[pieceIndex];
    const nextImages = (Array.isArray(piece?.images) ? piece.images : []).filter(
      (_, idx) => idx !== slotIndex,
    );
    handlePieceChange(pieceIndex, "images", nextImages);
  };

  const handleAddPiece = (defaultName = "") => {
    onChange([...(pieces || []), createEmptySetPiece(defaultName)]);
  };

  const handleApplyPreset = (presetNames) => {
    const existingByLower = new Map(
      (pieces || []).map((p) => [String(p.name || "").trim().toLowerCase(), p]),
    );
    const nextPieces = [...(pieces || [])];
    for (const presetName of presetNames) {
      if (!existingByLower.has(presetName.toLowerCase())) {
        nextPieces.push(createEmptySetPiece(presetName));
      }
    }
    onChange(nextPieces);
  };

  const handleRemovePiece = (index) => {
    onChange(pieces.filter((_, idx) => idx !== index));
    setExpandedIndices((prev) => {
      const next = new Set();
      for (const idx of prev) {
        if (idx < index) next.add(idx);
        else if (idx > index) next.add(idx - 1);
      }
      return next;
    });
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
            Allow selling set pieces separately
          </label>
          <p className="text-xs text-gray-500 mt-0.5">
            Customers can buy the <strong>Full Set</strong> (at the main Product
            Price above) or select any individual piece below. Expand{" "}
            <strong>Details &amp; Overrides</strong> on any piece to add its own
            photos, description, sold-out state, or custom option overrides.
          </p>
        </div>
      </div>

      {enabled && (
        <div className="flex flex-col gap-3 pt-2 border-t border-gray-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-gray-700">
              Set Pieces &amp; Prices
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleApplyPreset(["Top", "Trousers"])}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition cursor-pointer"
              >
                + Top &amp; Trousers
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(["Top", "Skirt"])}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition cursor-pointer"
              >
                + Top &amp; Skirt
              </button>
              <button
                type="button"
                onClick={() => handleAddPiece("")}
                className="px-3 py-1 text-xs font-semibold bg-red-700 text-white rounded-lg hover:bg-red-800 transition cursor-pointer"
              >
                + Add Piece
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {(pieces || []).map((piece, index) => {
              const isExpanded = expandedIndices.has(index);
              const chips = getSetPieceSummaryChips(piece);
              const pieceImages = Array.isArray(piece.images) ? piece.images : [];
              const slots = Array.from({ length: MAX_SET_PIECE_IMAGES }, (_, i) => pieceImages[i] || null);
              const sizesMode = piece.sizesMode || "inherit";
              const colorsMode = piece.colorsMode || "inherit";
              const fitLengthMode = piece.fitLengthMode || "inherit";
              const measurementsMode = piece.measurementsMode || "inherit";

              return (
                <div
                  key={index}
                  className="bg-white border border-gray-200 rounded-xl overflow-hidden"
                >
                  {/* Primary Compact Row */}
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className={showSalePrice ? "sm:col-span-4" : "sm:col-span-5"}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Piece Name*
                      </label>
                      <input
                        type="text"
                        value={piece.name || ""}
                        onChange={(e) =>
                          handlePieceChange(index, "name", e.target.value)
                        }
                        placeholder="e.g. Top, Trousers"
                        className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                        required={enabled}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Price (₦)*
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={piece.price ?? ""}
                        onChange={(e) =>
                          handlePieceChange(index, "price", e.target.value)
                        }
                        placeholder="25000"
                        className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                        required={enabled}
                      />
                    </div>

                    {showSalePrice && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                          Sale Price (₦)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={piece.salePrice ?? ""}
                          onChange={(e) =>
                            handlePieceChange(index, "salePrice", e.target.value)
                          }
                          placeholder="Optional"
                          className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                        />
                      </div>
                    )}

                    <div className={showSalePrice ? "sm:col-span-2" : "sm:col-span-3"}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Weight (g)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={piece.weight ?? ""}
                        onChange={(e) =>
                          handlePieceChange(index, "weight", e.target.value)
                        }
                        placeholder="Product weight"
                        className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemovePiece(index)}
                        aria-label={`Remove ${piece.name || "piece"}`}
                        className="px-2.5 py-1.5 text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {/* Accordion Trigger + Summary Chips */}
                  <div className="px-3 py-2 bg-gray-50/80 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpanded(index)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 hover:text-red-700 transition cursor-pointer"
                    >
                      <span>{isExpanded ? "▾" : "▸"}</span>
                      <span>Details &amp; Overrides</span>
                    </button>

                    <div className="flex flex-wrap gap-1.5">
                      {chips.length > 0 ? (
                        chips.map((chip) => (
                          <span
                            key={chip.label}
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-full border ${
                              CHIP_TONE_CLASSES[chip.tone] || CHIP_TONE_CLASSES.slate
                            }`}
                          >
                            {chip.label}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-gray-400">
                          Inherits product media &amp; options
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Expanded Details & Overrides */}
                  {isExpanded && (
                    <div className="p-3.5 border-t border-gray-200 bg-white flex flex-col gap-4">
                      {/* Piece Images */}
                      <div>
                        <p className="text-xs font-semibold text-gray-700 mb-1">
                          Piece Images (Up to {MAX_SET_PIECE_IMAGES})
                        </p>
                        <p className="text-[11px] text-gray-500 mb-2">
                          Leave empty to display the main product&apos;s gallery when this piece is selected.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {slots.map((slotImage, slotIndex) => {
                            const inputId = `${idPrefix}-piece-${index}-img-${slotIndex}`;
                            return (
                              <div key={slotIndex} className="relative group">
                                <label
                                  htmlFor={inputId}
                                  className="block w-full aspect-square rounded-lg border-2 border-dashed border-gray-200 hover:border-red-300 overflow-hidden cursor-pointer bg-gray-50"
                                >
                                  <PieceImagePreview
                                    image={slotImage}
                                    alt={`${piece.name || "Piece"} image ${slotIndex + 1}`}
                                  />
                                  <input
                                    id={inputId}
                                    type="file"
                                    accept="image/*"
                                    hidden
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      handlePieceImageSelect(index, slotIndex, file);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                                {slotImage && (
                                  <button
                                    type="button"
                                    onClick={() => handlePieceImageRemove(index, slotIndex)}
                                    aria-label={`Remove image ${slotIndex + 1} for ${piece.name || "piece"}`}
                                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold flex items-center justify-center hover:bg-red-600 transition cursor-pointer"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Copy */}
                      <div className="grid grid-cols-1 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Piece Description (Optional)
                          </label>
                          <textarea
                            rows={2}
                            value={piece.description || ""}
                            onChange={(e) =>
                              handlePieceChange(index, "description", e.target.value)
                            }
                            placeholder="Leave blank to use the main product's description"
                            className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none resize-y"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Specific Details (Optional)
                          </label>
                          <textarea
                            rows={2}
                            value={piece.specificDetails || ""}
                            onChange={(e) =>
                              handlePieceChange(index, "specificDetails", e.target.value)
                            }
                            placeholder="e.g. Fabric composition, fit notes, care instructions"
                            className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none resize-y"
                          />
                        </div>
                      </div>

                      {/* Sold Out Toggle */}
                      <label className="inline-flex items-center gap-2.5 cursor-pointer w-fit">
                        <input
                          type="checkbox"
                          checked={Boolean(piece.soldOut)}
                          onChange={(e) =>
                            handlePieceChange(index, "soldOut", e.target.checked)
                          }
                          className="accent-red-700 w-4 h-4 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-gray-800">
                          Mark this piece as Sold Out
                        </span>
                      </label>

                      {/* Purchase Option Overrides */}
                      <div className="pt-3 border-t border-gray-100 flex flex-col gap-3.5">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                          Purchase Option Overrides
                        </p>

                        {/* Sizes Override */}
                        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 flex flex-col gap-2.5">
                          <OverrideModeControl
                            label="Sizes"
                            mode={sizesMode}
                            noneLabel="None"
                            onChange={(nextMode) =>
                              handlePiecePatch(index, {
                                sizesMode: nextMode,
                                sizes:
                                  nextMode === "custom"
                                    ? piece.sizes || []
                                    : [],
                              })
                            }
                          />
                          {sizesMode === "custom" && (
                            <ArrayInput
                              value={piece.sizes || []}
                              onChange={(nextSizes) =>
                                handlePieceChange(index, "sizes", nextSizes)
                              }
                              suggestions={STANDARD_SIZE_SUGGESTIONS}
                              placeholder="Type size (e.g. 10) and press Enter"
                            />
                          )}
                        </div>

                        {/* Colors Override */}
                        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 flex flex-col gap-2.5">
                          <OverrideModeControl
                            label="Colors"
                            mode={colorsMode}
                            noneLabel="None"
                            onChange={(nextMode) =>
                              handlePiecePatch(index, {
                                colorsMode: nextMode,
                                colors:
                                  nextMode === "custom"
                                    ? piece.colors || []
                                    : [],
                              })
                            }
                          />
                          {colorsMode === "custom" && (
                            <ArrayInput
                              value={piece.colors || []}
                              onChange={(nextColors) =>
                                handlePieceChange(index, "colors", nextColors)
                              }
                              placeholder="Type color (e.g. Ivory) and press Enter"
                            />
                          )}
                        </div>

                        {/* Fit Length Override */}
                        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 flex flex-col gap-2.5">
                          <OverrideModeControl
                            label="Fit Length"
                            mode={fitLengthMode}
                            noneLabel="None"
                            onChange={(nextMode) =>
                              handlePiecePatch(index, {
                                fitLengthMode: nextMode,
                                fitLength:
                                  nextMode === "custom"
                                    ? piece.fitLength || []
                                    : [],
                              })
                            }
                          />
                          {fitLengthMode === "custom" && (
                            <ArrayInput
                              value={piece.fitLength || []}
                              onChange={(nextLengths) =>
                                handlePieceChange(index, "fitLength", nextLengths)
                              }
                              suggestions={STANDARD_FIT_LENGTH_SUGGESTIONS}
                              placeholder="Type length (e.g. Regular) and press Enter"
                            />
                          )}
                        </div>

                        {/* Custom Measurements Override */}
                        <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 flex flex-col gap-2.5">
                          <OverrideModeControl
                            label="Custom Measurements"
                            mode={measurementsMode}
                            noneLabel="Disabled"
                            onChange={(nextMode) =>
                              handlePiecePatch(index, {
                                measurementsMode: nextMode,
                                measurementFields:
                                  nextMode === "custom"
                                    ? Array.isArray(piece.measurementFields) &&
                                      piece.measurementFields.length > 0
                                      ? piece.measurementFields
                                      : createDefaultMeasurementFields()
                                    : [],
                              })
                            }
                          />
                          {measurementsMode === "custom" && (
                            <MeasurementFieldsEditor
                              enabled={true}
                              embedded={true}
                              requiredFields={false}
                              fields={piece.measurementFields || []}
                              onChange={(nextFields) =>
                                handlePieceChange(
                                  index,
                                  "measurementFields",
                                  nextFields,
                                )
                              }
                              idPrefix={`${idPrefix}-piece-${index}-measurements`}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default SetPiecesEditor;
