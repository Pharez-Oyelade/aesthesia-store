import React from "react";

const createEmptyPiece = (name = "") => ({
  name,
  price: "",
  salePrice: "",
  weight: "",
});

const SetPiecesEditor = ({
  enabled,
  onToggle,
  pieces,
  onChange,
  showSalePrice = false,
  idPrefix = "set-pieces",
}) => {
  const handleToggle = (checked) => {
    onToggle(checked);
    if (checked && (!Array.isArray(pieces) || pieces.length === 0)) {
      onChange([createEmptyPiece("Top"), createEmptyPiece("Trousers")]);
    }
  };

  const handlePieceChange = (index, field, value) => {
    onChange(
      pieces.map((piece, idx) =>
        idx === index ? { ...piece, [field]: value } : piece,
      ),
    );
  };

  const handleAddPiece = (defaultName = "") => {
    onChange([...(pieces || []), createEmptyPiece(defaultName)]);
  };

  const handleApplyPreset = (presetNames) => {
    const existingByLower = new Map(
      (pieces || []).map((p) => [String(p.name || "").trim().toLowerCase(), p]),
    );
    const nextPieces = [...(pieces || [])];
    for (const presetName of presetNames) {
      if (!existingByLower.has(presetName.toLowerCase())) {
        nextPieces.push(createEmptyPiece(presetName));
      }
    }
    onChange(nextPieces);
  };

  const handleRemovePiece = (index) => {
    onChange(pieces.filter((_, idx) => idx !== index));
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
            Price above) or select any individual piece below at its own price.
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

          <div className="flex flex-col gap-2.5">
            {(pieces || []).map((piece, index) => (
              <div
                key={index}
                className="bg-white border border-gray-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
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

                <div className={showSalePrice ? "sm:col-span-3" : "sm:col-span-3"}>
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
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SetPiecesEditor;
