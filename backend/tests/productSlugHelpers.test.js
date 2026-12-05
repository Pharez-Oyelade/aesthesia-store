import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidObjectIdString,
  resolveUniqueProductSlug,
  slugifyProductName,
} from "../utils/productSlugHelpers.js";
import {
  findProductByParam,
  getProductSlug,
  getProductUrl,
} from "../../frontend/src/utils/productSlugHelpers.js";

test("slugifyProductName normalizes diacritics, punctuation, and whitespace", () => {
  assert.equal(slugifyProductName("Àlàáfíà - Peace"), "alaafia-peace");
  assert.equal(slugifyProductName("Ìran Set"), "iran-set");
  assert.equal(
    slugifyProductName("Haven - The Rhythm Set!"),
    "haven-the-rhythm-set",
  );
  assert.equal(slugifyProductName("   "), "");
});

test("resolveUniqueProductSlug handles duplicates and custom slug overrides", () => {
  const existing = ["first-bloom", "first-bloom-2"];

  assert.equal(
    resolveUniqueProductSlug({ name: "First Bloom", existingSlugs: existing }),
    "first-bloom-3",
  );

  assert.equal(
    resolveUniqueProductSlug({
      desiredSlug: "First Bloom Special",
      name: "First Bloom",
      existingSlugs: existing,
    }),
    "first-bloom-special",
  );

  assert.equal(
    resolveUniqueProductSlug({ name: "!!!", existingSlugs: [] }),
    "product",
  );
});

test("findProductByParam resolves stored slug, derived fallback slug, and legacy ObjectId", () => {
  const catalog = [
    {
      _id: "6928eb30d56b7f9f684dd2cf",
      name: "The Haven",
      slug: "the-haven-edition",
    },
    {
      _id: "6928e4a7d56b7f9f684dd04e",
      name: "Àlàáfíà - Peace",
      // Legacy product without stored slug yet
    },
  ];

  // Stored slug
  assert.equal(
    findProductByParam(catalog, "the-haven-edition")?._id,
    "6928eb30d56b7f9f684dd2cf",
  );
  assert.equal(getProductUrl(catalog[0]), "/product/the-haven-edition");

  // Unbackfilled fallback slug
  assert.equal(
    findProductByParam(catalog, "alaafia-peace")?._id,
    "6928e4a7d56b7f9f684dd04e",
  );
  assert.equal(getProductSlug(catalog[1]), "alaafia-peace");

  // Legacy ObjectId fallback
  assert.equal(isValidObjectIdString("6928eb30d56b7f9f684dd2cf"), true);
  assert.equal(isValidObjectIdString("the-haven-edition"), false);
  assert.equal(
    findProductByParam(catalog, "6928eb30d56b7f9f684dd2cf")?._id,
    "6928eb30d56b7f9f684dd2cf",
  );
});
