import test from "node:test";
import assert from "node:assert/strict";
import {
  FULL_SET_LABEL,
  SET_PIECE_KEY,
  hasSeparatePieces,
  resolveProductOptionPricing as resolveBackendOptionPricing,
  getOrderItemSetPiece,
} from "../utils/setPieceHelpers.js";
import {
  getProductCardPricing,
  getSetPieceOptions,
  resolveProductOptionPricing as resolveFrontendOptionPricing,
} from "../../frontend/src/utils/setPieceHelpers.js";
import { calculateCartWeight as calculateFrontendCartWeight } from "../../frontend/src/services/shippingService.js";
import { calculateCartWeight as calculateBackendCartWeight } from "../services/shippingService.js";
import productModel from "../models/productModel.js";
import {
  calculateDiscountBaseFromItems,
  resolveDiscountAmount,
} from "../services/discountService.js";

const twoPieceProduct = {
  _id: "65f1a2b3c4d5e6f7a8b9c0d1",
  name: "Adire Two-Piece Set",
  price: 55000,
  onSale: false,
  salePrice: 0,
  weight: 600,
  section: "Unfold",
  isSingleDrop: false,
  sellPiecesSeparately: true,
  setPieces: [
    { name: "Top", price: 25000, salePrice: 0, weight: 250 },
    { name: "Trousers", price: 32000, salePrice: 28000, weight: null },
  ],
};

const standardProduct = {
  _id: "65f1a2b3c4d5e6f7a8b9c0d2",
  name: "Haven Gown",
  price: 45000,
  onSale: true,
  salePrice: 39000,
  weight: 500,
  section: "Unfold",
  isSingleDrop: false,
  sellPiecesSeparately: false,
  setPieces: [],
};

test("resolveProductOptionPricing resolves full set, individual pieces, sale state, and fallback weight", () => {
  assert.equal(hasSeparatePieces(twoPieceProduct), true);
  assert.equal(hasSeparatePieces(standardProduct), false);

  for (const resolver of [resolveBackendOptionPricing, resolveFrontendOptionPricing]) {
    // Full Set explicitly selected
    const fullSet = resolver(twoPieceProduct, FULL_SET_LABEL);
    assert.equal(fullSet.unitPrice, 55000);
    assert.equal(fullSet.weight, 600);
    assert.equal(fullSet.pieceLabel, FULL_SET_LABEL);
    assert.equal(fullSet.isIndividualPiece, false);

    // Top selected (uses custom weight 250g)
    const top = resolver(twoPieceProduct, "top");
    assert.equal(top.unitPrice, 25000);
    assert.equal(top.weight, 250);
    assert.equal(top.pieceLabel, "Top");
    assert.equal(top.isIndividualPiece, true);
    assert.equal(top.isOnSale, false);

    // Trousers selected while product.onSale is false -> ignores salePrice 28000
    const trousersRegular = resolver(twoPieceProduct, "Trousers");
    assert.equal(trousersRegular.unitPrice, 32000);
    assert.equal(trousersRegular.weight, 600); // falls back to product.weight
    assert.equal(trousersRegular.isOnSale, false);

    // When product.onSale is true, piece with salePrice uses salePrice, piece without salePrice keeps regular price
    const onSaleSet = { ...twoPieceProduct, onSale: true, salePrice: 48000 };
    const trousersSale = resolver(onSaleSet, "Trousers");
    assert.equal(trousersSale.unitPrice, 28000);
    assert.equal(trousersSale.basePrice, 32000);
    assert.equal(trousersSale.isOnSale, true);

    const topNoSale = resolver(onSaleSet, "Top");
    assert.equal(topNoSale.unitPrice, 25000);
    assert.equal(topNoSale.isOnSale, false);

    // Standard product ignores any stray setPiece
    const std = resolver(standardProduct, "");
    assert.equal(std.unitPrice, 39000);
    assert.equal(std.basePrice, 45000);
    assert.equal(std.isOnSale, true);
    assert.equal(std.pieceLabel, "");
  }
});

test("getProductCardPricing and getSetPieceOptions compute starting prices accurately", () => {
  const options = getSetPieceOptions(twoPieceProduct);
  assert.deepEqual(
    options.map((o) => [o.name, o.unitPrice]),
    [
      ["Full Set", 55000],
      ["Top", 25000],
      ["Trousers", 32000],
    ],
  );

  const cardPricing = getProductCardPricing(twoPieceProduct);
  assert.equal(cardPricing.showFromPrefix, true);
  assert.equal(cardPricing.lowestOptionPrice, 25000);
  assert.equal(cardPricing.fullSetEffectivePrice, 55000);

  const stdCardPricing = getProductCardPricing(standardProduct);
  assert.equal(stdCardPricing.showFromPrefix, false);
  assert.equal(stdCardPricing.lowestOptionPrice, 39000);
});

test("calculateCartWeight uses piece-specific weight when configured and product weight fallback otherwise", () => {
  const mKeyTop = JSON.stringify({ fitLength: "Regular", [SET_PIECE_KEY]: "Top" });
  const mKeyTrousers = JSON.stringify({ fitLength: "Regular", [SET_PIECE_KEY]: "Trousers" });
  const mKeyFull = JSON.stringify({ fitLength: "Regular", [SET_PIECE_KEY]: "Full Set" });

  const cartItems = {
    [twoPieceProduct._id]: {
      10: {
        Black: {
          [mKeyTop]: 2, // 2 * 250g = 500g
          [mKeyTrousers]: 1, // 1 * 600g (fallback) = 600g
          [mKeyFull]: 1, // 1 * 600g = 600g
        },
      },
    },
  };

  assert.equal(
    calculateFrontendCartWeight(cartItems, [twoPieceProduct]),
    1700,
  );
  assert.equal(
    calculateBackendCartWeight(cartItems, [twoPieceProduct]),
    1700,
  );
});

test("calculateDiscountBaseFromItems prices set pieces separately during discount calculation", async (t) => {
  t.mock.method(productModel, "find", () => ({
    lean: async () => [twoPieceProduct],
  }));

  const items = [
    {
      _id: twoPieceProduct._id,
      setPiece: "Top",
      quantity: 2, // 2 * 25,000 = 50,000
    },
    {
      _id: twoPieceProduct._id,
      measurements: { [SET_PIECE_KEY]: "Full Set" },
      quantity: 1, // 1 * 55,000 = 55,000
    },
  ];

  assert.equal(getOrderItemSetPiece(items[0]), "Top");
  assert.equal(getOrderItemSetPiece(items[1]), "Full Set");

  const base = await calculateDiscountBaseFromItems(items, {
    discountScope: "all",
  });

  assert.equal(base.cartSubtotal, 105000);
  assert.equal(base.eligibleSubtotal, 105000);
  assert.equal(resolveDiscountAmount(base.eligibleSubtotal, "percentage", 10), 10500);
});
