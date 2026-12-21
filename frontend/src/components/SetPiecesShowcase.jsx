import React from "react";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import { FULL_SET_LABEL } from "../utils/setPieceHelpers";

const SetPiecesShowcase = ({
  product,
  pieceOptions = [],
  selectedPiece = "",
  currency,
  convertPrice,
  onSelectPiece,
}) => {
  const fullSetOption = pieceOptions.find((opt) => opt.name === FULL_SET_LABEL);
  const individualPieces = pieceOptions.filter((opt) => opt.isIndividualPiece);
  const fallbackImageUrl = product?.image?.find((img) => img?.url)?.url || "";

  if (!product || individualPieces.length === 0) return null;

  const isFullSetSelected = selectedPiece === FULL_SET_LABEL;

  return (
    <section
      aria-labelledby="buy-pieces-separately-heading"
      className="max-w-6xl mx-auto mt-10 bg-white rounded-2xl shadow-lg p-6 sm:p-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h2
            id="buy-pieces-separately-heading"
            className="text-xl sm:text-2xl font-bold text-gray-900"
          >
            Buy Pieces Separately
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Prefer an individual piece? Explore each piece below or choose the
            complete set.
          </p>
        </div>

        {fullSetOption && (
          <button
            type="button"
            onClick={() => onSelectPiece(FULL_SET_LABEL)}
            aria-pressed={isFullSetSelected}
            className={`w-fit shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              isFullSetSelected
                ? "bg-[#691110] text-white border-[#691110] shadow-xs"
                : "bg-white text-gray-800 border-gray-300 hover:border-[#691110] hover:text-[#691110]"
            }`}
          >
            {isFullSetSelected ? "Selected: " : "View "}
            {FULL_SET_LABEL} — {currency}
            {convertPrice(fullSetOption.unitPrice)}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {individualPieces.map((piece) => {
          const isSelected = selectedPiece === piece.name;
          const displayImageUrl = piece.primaryImageUrl || fallbackImageUrl;
          const isPieceSoldOut = Boolean(piece.soldOut);

          return (
            <article
              key={piece.name}
              className={`group rounded-2xl border overflow-hidden flex flex-col bg-white transition-all duration-200 ${
                isSelected
                  ? "border-[#691110] ring-2 ring-[#691110]/15 shadow-md"
                  : "border-gray-200 hover:border-gray-300 hover:shadow-md"
              }`}
            >
              <div className="relative aspect-[4/5] bg-gray-100 overflow-hidden">
                {displayImageUrl ? (
                  <img
                    src={getOptimizedUrl(displayImageUrl, 500)}
                    alt={`${product.name} — ${piece.name}`}
                    loading="lazy"
                    className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                      isPieceSoldOut ? "opacity-80" : ""
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">
                    No image available
                  </div>
                )}

                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                  {isSelected && (
                    <span className="px-2.5 py-1 rounded-full bg-[#691110] text-white text-[11px] font-bold shadow-xs">
                      Selected
                    </span>
                  )}
                  {isPieceSoldOut ? (
                    <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-xs">
                      Sold Out
                    </span>
                  ) : (
                    piece.isOnSale && (
                      <span className="px-2.5 py-1 rounded-full bg-red-500 text-white text-[11px] font-bold shadow-xs">
                        Sale
                      </span>
                    )
                  )}
                </div>
              </div>

              <div className="p-4 flex flex-col flex-1 gap-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-gray-900 text-base">
                    {piece.name}
                  </h3>
                  <div className="text-right shrink-0">
                    {piece.isOnSale && (
                      <span className="block text-xs line-through text-gray-400">
                        {currency}
                        {convertPrice(piece.basePrice)}
                      </span>
                    )}
                    <span className="text-sm font-bold text-[#691110]">
                      {currency}
                      {convertPrice(piece.unitPrice)}
                    </span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-gray-600 line-clamp-2 flex-1">
                  {piece.description ||
                    piece.specificDetails ||
                    "Available individually from this set."}
                </p>

                <button
                  type="button"
                  onClick={() => onSelectPiece(piece.name)}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    isSelected
                      ? "bg-red-50 text-[#691110] border border-[#691110]/30"
                      : isPieceSoldOut
                        ? "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200"
                        : "bg-gray-900 text-white hover:bg-[#691110]"
                  }`}
                >
                  {isSelected
                    ? "Selected"
                    : isPieceSoldOut
                      ? "View Details"
                      : "View & Select"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default SetPiecesShowcase;
