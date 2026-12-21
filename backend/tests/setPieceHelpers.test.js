import test from "node:test";
import assert from "node:assert/strict";
import {
  FULL_SET_LABEL,
  SET_PIECE_KEY,
  hasSeparatePieces,
  isPieceDetailed as isBackendPieceDetailed,
  isSetPieceSoldOut as isBackendPieceSoldOut,
  resolveProductOptionDetails as resolveBackendOptionDetails,
  resolveProductOptionImages as resolveBackendOptionImages,
  resolveProductOptionPricing as resolveBackendOptionPricing,
  getOrderItemSetPiece,
} from "../utils/setPieceHelpers.js";
import {
  findSetPieceByQueryParam,
  getProductCardPricing,
  getSetPieceOptions,
  getSetPieceQueryParam,
  hasDetailedSetPieces,
  isSetPieceSoldOut as isFrontendPieceSoldOut,
  resolveProductOptionDetails as resolveFrontendOptionDetails,
  resolveProductOptionImages as resolveFrontendOptionImages,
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

test("productModel keeps null defaults for unset set-piece override fields", () => {
  const doc = new productModel({
    name: "Legacy Set",
    description: "Parent description",
    price: 55000,
    image: [{ url: "https://example.com/set.jpg", public_id: "set1" }],
    sellPiecesSeparately: true,
    setPieces: [{ name: "Top", price: 25000 }],
    date: Date.now(),
  });

  const piece = doc.setPieces[0];
  assert.equal(piece.name, "Top");
  assert.equal(piece.price, 25000);
  assert.deepEqual(piece.images, []);
  assert.equal(piece.description, "");
  assert.equal(piece.specificDetails, "");
  assert.equal(piece.sizes, null);
  assert.equal(piece.colors, null);
  assert.equal(piece.fitLength, null);
  assert.equal(piece.customMeasurementsEnabled, null);
  assert.equal(piece.measurementFields, null);
  assert.equal(piece.soldOut, false);
});

test("resolveProductOptionDetails handles inheritance, copy isolation, explicit empty overrides, and custom overrides", () => {
  const detailedProduct = {
    _id: "65f1a2b3c4d5e6f7a8b9c0e1",
    name: "Zuri Co-ord Set",
    description: "Full two-piece set description.",
    specificDetails: "Includes top and trousers.",
    price: 75000,
    onSale: false,
    salePrice: 0,
    weight: 700,
    soldOut: false,
    image: [
      { url: "https://example.com/full-1.jpg", public_id: "full1" },
      { url: "https://example.com/full-2.jpg", public_id: "full2" },
    ],
    sizes: ["8", "10", "12", "14"],
    colors: ["Black", "Ivory"],
    fitLength: ["Petite", "Regular", "Tall"],
    customMeasurementsEnabled: true,
    measurementFields: [
      { name: "waist", label: "Waist (in)", placeholder: "28" },
      { name: "bust", label: "Bust (in)", placeholder: "34" },
    ],
    sellPiecesSeparately: true,
    setPieces: [
      {
        name: "Simple Top",
        price: 30000,
        salePrice: 0,
        weight: null,
        images: [],
        description: "",
        specificDetails: "",
        sizes: null,
        colors: null,
        fitLength: null,
        customMeasurementsEnabled: null,
        measurementFields: null,
        soldOut: false,
      },
      {
        name: "Wide Leg Trousers",
        price: 45000,
        salePrice: 0,
        weight: 400,
        images: [
          { url: "https://example.com/trousers-1.jpg", public_id: "t1" },
        ],
        description: "Tailored high-waisted trousers.",
        specificDetails: "",
        sizes: ["10", "12"],
        colors: ["Black"],
        fitLength: ["Regular", "Tall"],
        customMeasurementsEnabled: true,
        measurementFields: [
          { name: "waist", label: "Waist (in)", placeholder: "28" },
          { name: "inseam", label: "Inseam (in)", placeholder: "31" },
        ],
        soldOut: false,
      },
      {
        name: "Silk Scarf",
        price: 12000,
        salePrice: 0,
        weight: 100,
        images: [],
        description: "",
        specificDetails: "One size silk accessory.",
        sizes: [],
        colors: [],
        fitLength: [],
        customMeasurementsEnabled: false,
        measurementFields: [],
        soldOut: false,
      },
    ],
  };

  for (const resolver of [
    resolveBackendOptionDetails,
    resolveFrontendOptionDetails,
  ]) {
    // Simple piece inherits everything from parent
    const simpleTop = resolver(detailedProduct, "Simple Top");
    assert.equal(simpleTop.isUsingPieceImages, false);
    assert.equal(simpleTop.images.length, 2);
    assert.equal(simpleTop.description, "Full two-piece set description.");
    assert.equal(simpleTop.specificDetails, "Includes top and trousers.");
    assert.deepEqual(simpleTop.sizes, ["8", "10", "12", "14"]);
    assert.deepEqual(simpleTop.colors, ["Black", "Ivory"]);
    assert.deepEqual(simpleTop.fitLength, ["Petite", "Regular", "Tall"]);
    assert.equal(simpleTop.measurementFields.length, 2);

    // Detailed piece overrides media, copy (no parent specificDetails leak!), and options
    const trousers = resolver(detailedProduct, "Wide Leg Trousers");
    assert.equal(trousers.isUsingPieceImages, true);
    assert.equal(trousers.primaryImageUrl, "https://example.com/trousers-1.jpg");
    assert.equal(trousers.description, "Tailored high-waisted trousers.");
    assert.equal(trousers.specificDetails, ""); // does NOT leak parent "Includes top and trousers."
    assert.deepEqual(trousers.sizes, ["10", "12"]);
    assert.deepEqual(trousers.colors, ["Black"]);
    assert.deepEqual(trousers.fitLength, ["Regular", "Tall"]);
    assert.deepEqual(
      trousers.measurementFields.map((f) => f.name),
      ["waist", "inseam"],
    );

    // Explicit empty overrides disable parent controls instead of inheriting
    const scarf = resolver(detailedProduct, "Silk Scarf");
    assert.deepEqual(scarf.sizes, []);
    assert.deepEqual(scarf.colors, []);
    assert.deepEqual(scarf.fitLength, []);
    assert.equal(scarf.customMeasurementsEnabled, false);
    assert.deepEqual(scarf.measurementFields, []);
    assert.equal(scarf.specificDetails, "One size silk accessory.");
  }

  assert.equal(
    resolveBackendOptionImages(detailedProduct, "Wide Leg Trousers")[0].url,
    "https://example.com/trousers-1.jpg",
  );
  assert.equal(
    resolveFrontendOptionImages(detailedProduct, "Simple Top")[0].url,
    "https://example.com/full-1.jpg",
  );
});

test("sold-out precedence, card pricing exclusion, showcase detection, and URL query param helpers", () => {
  assert.equal(hasDetailedSetPieces(twoPieceProduct), false);
  assert.equal(isBackendPieceDetailed(twoPieceProduct.setPieces[0]), false);

  const productWithSoldOutCheapPiece = {
    ...twoPieceProduct,
    soldOut: false,
    setPieces: [
      {
        name: "Top",
        price: 15000,
        salePrice: 0,
        weight: 250,
        soldOut: true,
        images: [{ url: "https://example.com/top.jpg", public_id: "top1" }],
      },
      {
        name: "Wide Leg Trousers",
        price: 38000,
        salePrice: 0,
        weight: 450,
        soldOut: false,
        description: "Crisp trousers.",
      },
    ],
  };

  assert.equal(hasDetailedSetPieces(productWithSoldOutCheapPiece), true);
  assert.equal(isBackendPieceDetailed(productWithSoldOutCheapPiece.setPieces[0]), true);

  for (const soldOutFn of [isBackendPieceSoldOut, isFrontendPieceSoldOut]) {
    assert.equal(soldOutFn(productWithSoldOutCheapPiece, "Top"), true);
    assert.equal(soldOutFn(productWithSoldOutCheapPiece, "Wide Leg Trousers"), false);
    assert.equal(soldOutFn(productWithSoldOutCheapPiece, FULL_SET_LABEL), false);

    const parentSoldOut = { ...productWithSoldOutCheapPiece, soldOut: true };
    assert.equal(soldOutFn(parentSoldOut, "Wide Leg Trousers"), true);
    assert.equal(soldOutFn(parentSoldOut, FULL_SET_LABEL), true);
  }

  // Sold-out cheap Top (15,000) is excluded from "From" price -> lowest available is Trousers (38,000)
  const cardPricing = getProductCardPricing(productWithSoldOutCheapPiece);
  assert.equal(cardPricing.lowestOptionPrice, 38000);
  assert.equal(cardPricing.showFromPrefix, true);

  // If ALL options are sold out, still falls back cleanly to lowest priced option
  const allSoldOut = {
    ...productWithSoldOutCheapPiece,
    soldOut: true,
  };
  const allSoldOutPricing = getProductCardPricing(allSoldOut);
  assert.equal(allSoldOutPricing.lowestOptionPrice, 15000);

  // URL ?piece= round-trip
  assert.equal(getSetPieceQueryParam("Full Set"), "full-set");
  assert.equal(getSetPieceQueryParam("Wide Leg Trousers"), "wide-leg-trousers");
  assert.equal(
    findSetPieceByQueryParam(productWithSoldOutCheapPiece, "wide-leg-trousers"),
    "Wide Leg Trousers",
  );
  assert.equal(
    findSetPieceByQueryParam(productWithSoldOutCheapPiece, "Top"),
    "Top",
  );
  assert.equal(
    findSetPieceByQueryParam(productWithSoldOutCheapPiece, "full-set"),
    FULL_SET_LABEL,
  );
  assert.equal(
    findSetPieceByQueryParam(productWithSoldOutCheapPiece, "non-existent"),
    "",
  );
});
