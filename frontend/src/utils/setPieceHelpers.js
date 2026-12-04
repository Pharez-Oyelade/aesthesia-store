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

export const getSetPieceOptions = (product) => {
  if (!hasSeparatePieces(product)) return [];

  return [
    {
      name: FULL_SET_LABEL,
      ...resolveProductOptionPricing(product, FULL_SET_LABEL),
    },
    ...product.setPieces.map((piece) => ({
      name: String(piece.name || "").trim(),
      ...resolveProductOptionPricing(product, piece.name),
    })),
  ];
};

export const getProductCardPricing = (product) => {
  const fullSet = resolveProductOptionPricing(product, FULL_SET_LABEL);
  if (!hasSeparatePieces(product)) {
    return {
      fullSetBasePrice: fullSet.basePrice,
      fullSetEffectivePrice: fullSet.unitPrice,
      fullSetOnSale: fullSet.isOnSale,
      lowestOptionPrice: fullSet.unitPrice,
      lowestOptionBasePrice: fullSet.basePrice,
      lowestOptionOnSale: fullSet.isOnSale,
      showFromPrefix: false,
      hasSeparatePieces: false,
    };
  }

  const options = getSetPieceOptions(product).filter((opt) => opt.unitPrice > 0);
  const lowestOption = options.reduce(
    (lowest, current) =>
      current.unitPrice < lowest.unitPrice ? current : lowest,
    fullSet,
  );

  return {
    fullSetBasePrice: fullSet.basePrice,
    fullSetEffectivePrice: fullSet.unitPrice,
    fullSetOnSale: fullSet.isOnSale,
    lowestOptionPrice: lowestOption.unitPrice,
    lowestOptionBasePrice: lowestOption.basePrice,
    lowestOptionOnSale: lowestOption.isOnSale,
    showFromPrefix: lowestOption.unitPrice < fullSet.unitPrice,
    hasSeparatePieces: true,
  };
};

export const getOrderItemSetPiece = (item) =>
  String(item?.setPiece || item?.measurements?.[SET_PIECE_KEY] || "").trim();
