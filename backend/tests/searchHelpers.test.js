import test from "node:test";
import assert from "node:assert/strict";
import {
  scoreProductMatch,
  searchCatalog,
} from "../../frontend/src/utils/searchHelpers.js";

const collections = [
  { _id: "c1", name: "Unfold", slug: "unfold", parentSection: null, tagline: "Quiet evolution" },
  { _id: "c2", name: "Silk Dresses", slug: "silk-dresses", parentSection: "c1", tagline: "Evening silk" },
];

const products = [
  {
    _id: "p1",
    name: "Haven Gown",
    tagline: "Flowing silhouette",
    section: "Silk Dresses",
    sectionId: "c2",
    colors: ["Burgundy", "Ivory"],
    isSingleDrop: false,
  },
  {
    _id: "p2",
    name: "Ivory Wrap Top",
    tagline: "Limited release",
    section: "",
    sectionId: null,
    colors: ["Ivory"],
    isSingleDrop: true,
  },
  {
    _id: "p3",
    name: "Evening Silk Skirt",
    tagline: "Made for nights out",
    section: "Unfold",
    sectionId: "c1",
    colors: ["Black"],
    isSingleDrop: false,
  },
];

test("scoreProductMatch matches name, parent collection, colors, and single drop", () => {
  assert.ok(scoreProductMatch(products[0], "Haven Gown", collections) > scoreProductMatch(products[0], "Haven", collections));
  assert.ok(scoreProductMatch(products[0], "Unfold", collections) > 0);
  assert.ok(scoreProductMatch(products[0], "burgundy", collections) > 0);
  assert.ok(scoreProductMatch(products[1], "single drop", collections) > 0);
  assert.equal(scoreProductMatch(products[2], "single drop", collections), 0);
});

test("searchCatalog returns ranked collections, subcollections, and products", () => {
  const silkResults = searchCatalog({
    query: "silk",
    products,
    collections,
  });

  assert.equal(silkResults.matchedCollections.length, 1);
  assert.equal(silkResults.matchedCollections[0].name, "Silk Dresses");
  assert.equal(silkResults.matchedCollections[0].parentName, "Unfold");
  assert.equal(silkResults.matchedCollections[0].url, "/collection/unfold/silk-dresses");
  assert.equal(silkResults.totalProductMatches, 2);
  // Evening Silk Skirt matches in product name (higher score than Silk Dresses section match)
  assert.equal(silkResults.matchedProducts[0]._id, "p3");

  const dropResults = searchCatalog({
    query: "single",
    products,
    collections,
  });
  assert.equal(dropResults.includesSingleDrops, true);
  assert.equal(dropResults.matchedProducts.length, 1);
  assert.equal(dropResults.matchedProducts[0]._id, "p2");
});
