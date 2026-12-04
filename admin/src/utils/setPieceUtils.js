export const serializeSetPiecesForApi = (pieces = []) =>
  pieces.map((piece) => ({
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
  }));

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
  }

  return null;
};
