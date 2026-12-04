import test from "node:test";
import assert from "node:assert/strict";
import {
  checkParentAssignmentRules,
  normalizeParentId,
  slugifySectionName,
} from "../utils/sectionHelpers.js";
import {
  buildCollectionTree,
  filterVisibleCollections,
  filterVisibleProducts,
  findCollectionFromRoute,
  getCollectionBannerUrl,
  getCollectionHierarchyForProduct,
  getCollectionUrl,
  isHairCollection,
  isHiddenHairCollection,
  isProductDirectlyInCollection,
  isProductInCollectionOrSub,
} from "../../frontend/src/utils/collectionHelpers.js";

const sampleCollections = [
  {
    _id: "col-unfold",
    name: "Unfold",
    slug: "unfold",
    parentSection: null,
    bannerImage: [{ url: "https://cdn.example.com/unfold.jpg", public_id: "u1" }],
  },
  {
    _id: "col-dresses",
    name: "Dresses",
    slug: "dresses",
    parentSection: "col-unfold",
    bannerImage: [],
  },
  {
    _id: "col-tops",
    name: "Tops",
    slug: "tops",
    parentSection: "col-unfold",
    bannerImage: [{ url: "https://cdn.example.com/tops.jpg", public_id: "t1" }],
  },
  {
    _id: "col-still-her",
    name: "Still Her",
    slug: "still-her",
    parentSection: null,
    bannerImage: [{ url: "https://cdn.example.com/still-her.jpg", public_id: "s1" }],
  },
  {
    _id: "col-curly-wigs",
    name: "Curly Wigs",
    slug: "curly-wigs",
    parentSection: "col-still-her",
    bannerImage: [],
  },
];

test("backend sectionHelpers: slugify and normalizeParentId", () => {
  assert.equal(slugifySectionName("The Color Code Collection"), "the-color-code-collection");
  assert.equal(normalizeParentId(""), null);
  assert.equal(normalizeParentId("null"), null);
  assert.equal(normalizeParentId("  col-1  "), "col-1");
});

test("backend sectionHelpers: enforces 1-level nesting rules", () => {
  assert.deepEqual(
    checkParentAssignmentRules({
      sectionId: "col-a",
      targetParentId: "col-a",
      targetParentDoc: { _id: "col-a", parentSection: null },
    }),
    { valid: false, message: "A collection cannot be placed inside itself" },
  );

  assert.deepEqual(
    checkParentAssignmentRules({
      sectionId: "col-new",
      targetParentId: "col-dresses",
      targetParentDoc: { _id: "col-dresses", parentSection: "col-unfold" },
    }),
    {
      valid: false,
      message:
        "Subcollections cannot be nested inside another subcollection (maximum 1 level)",
    },
  );

  assert.deepEqual(
    checkParentAssignmentRules({
      sectionId: "col-unfold",
      targetParentId: "col-still-her",
      targetParentDoc: { _id: "col-still-her", parentSection: null },
      hasChildren: true,
    }),
    {
      valid: false,
      message:
        "Cannot move a collection that already contains subcollections. Move or remove its subcollections first.",
    },
  );

  assert.deepEqual(
    checkParentAssignmentRules({
      sectionId: "col-standalone",
      targetParentId: "col-unfold",
      targetParentDoc: { _id: "col-unfold", parentSection: null },
      hasChildren: false,
    }),
    { valid: true, parentId: "col-unfold" },
  );
});

test("frontend collectionHelpers: builds tree, routes, and rolled-up product matching", () => {
  const { topLevel, childrenByParentId } = buildCollectionTree(sampleCollections);
  assert.equal(topLevel.length, 2);
  assert.equal(childrenByParentId.get("col-unfold").length, 2);

  assert.equal(
    getCollectionUrl(sampleCollections[1], sampleCollections),
    "/collection/unfold/dresses",
  );
  assert.equal(
    getCollectionUrl(sampleCollections[0], sampleCollections),
    "/collection/unfold",
  );

  const subRoute = findCollectionFromRoute(
    { sectionName: "unfold", subSectionName: "dresses" },
    sampleCollections,
  );
  assert.equal(subRoute.collectionData._id, "col-dresses");
  assert.equal(subRoute.parentCollection._id, "col-unfold");

  // Legacy single-segment URL still resolves moved subcollection
  const legacySubRoute = findCollectionFromRoute(
    { sectionName: "dresses" },
    sampleCollections,
  );
  assert.equal(legacySubRoute.collectionData._id, "col-dresses");
  assert.equal(legacySubRoute.parentCollection._id, "col-unfold");

  const dressProduct = {
    _id: "p1",
    section: "Dresses",
    sectionId: "col-dresses",
    isSingleDrop: false,
    image: [{ url: "https://cdn.example.com/dress1.jpg" }],
  };
  const singleDropProduct = {
    _id: "p2",
    section: "",
    sectionId: null,
    isSingleDrop: true,
    image: [{ url: "https://cdn.example.com/drop1.jpg" }],
  };
  const wigSubProduct = {
    _id: "p3",
    section: "Curly Wigs",
    sectionId: "col-curly-wigs",
    isSingleDrop: false,
  };

  assert.equal(isProductInCollectionOrSub(dressProduct, sampleCollections[0], sampleCollections), true);
  assert.equal(isProductDirectlyInCollection(dressProduct, sampleCollections[0], sampleCollections), false);
  assert.equal(isProductDirectlyInCollection(dressProduct, sampleCollections[1], sampleCollections), true);
  assert.equal(isProductInCollectionOrSub(singleDropProduct, sampleCollections[0], sampleCollections), false);

  const hierarchy = getCollectionHierarchyForProduct(dressProduct, sampleCollections);
  assert.equal(hierarchy.parent._id, "col-unfold");
  assert.equal(hierarchy.subcollection._id, "col-dresses");

  assert.equal(isHairCollection(wigSubProduct, sampleCollections), true);
  assert.equal(isHairCollection(singleDropProduct, sampleCollections), false);

  // Banner falls back to first product image then parent banner
  assert.equal(
    getCollectionBannerUrl(sampleCollections[1], sampleCollections[0], [dressProduct], sampleCollections),
    "https://cdn.example.com/dress1.jpg",
  );
  assert.equal(
    getCollectionBannerUrl(sampleCollections[1], sampleCollections[0], [], sampleCollections),
    "https://cdn.example.com/unfold.jpg",
  );
});

test("frontend collectionHelpers: hides all hair / Still Her collections and products", () => {
  const extendedCollections = [
    ...sampleCollections,
    {
      _id: "col-wigs",
      name: "Wigs",
      slug: "wigs",
      parentSection: null,
      bannerImage: [],
    },
  ];

  assert.equal(isHiddenHairCollection(extendedCollections[3], extendedCollections), true);
  assert.equal(isHiddenHairCollection(extendedCollections[4], extendedCollections), true);
  assert.equal(isHiddenHairCollection(extendedCollections[5], extendedCollections), true);
  assert.equal(isHiddenHairCollection(extendedCollections[0], extendedCollections), false);
  assert.equal(isHiddenHairCollection(extendedCollections[1], extendedCollections), false);

  const visibleCols = filterVisibleCollections(extendedCollections);
  assert.deepEqual(
    visibleCols.map((c) => c._id),
    ["col-unfold", "col-dresses", "col-tops"],
  );

  // Hidden collections are also unreachable via route lookup once filtered
  assert.equal(
    findCollectionFromRoute({ sectionName: "still-her" }, visibleCols).collectionData,
    null,
  );
  assert.equal(
    findCollectionFromRoute({ sectionName: "curly-wigs" }, visibleCols).collectionData,
    null,
  );
  assert.equal(
    findCollectionFromRoute(
      { sectionName: "still-her", subSectionName: "curly-wigs" },
      visibleCols,
    ).collectionData,
    null,
  );

  const allProducts = [
    { _id: "p-dress", section: "Dresses", sectionId: "col-dresses", isSingleDrop: false },
    { _id: "p-drop", section: "", sectionId: null, isSingleDrop: true },
    { _id: "p-still-her", section: "Still Her", sectionId: "col-still-her", isSingleDrop: false },
    { _id: "p-curly-sub", section: "Curly Wigs", sectionId: "col-curly-wigs", isSingleDrop: false },
    { _id: "p-curly-legacy", section: "Curly Wigs", sectionId: null, isSingleDrop: false },
    { _id: "p-wigs", section: "wigs", sectionId: null, isSingleDrop: false },
    { _id: "p-hair", section: "Hair", sectionId: null, isSingleDrop: false },
    { _id: "p-by-id-only", section: "", sectionId: "col-curly-wigs", isSingleDrop: false },
  ];

  const visibleProducts = filterVisibleProducts(allProducts, extendedCollections);
  assert.deepEqual(
    visibleProducts.map((p) => p._id),
    ["p-dress", "p-drop"],
  );
});
