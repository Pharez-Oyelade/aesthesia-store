import {
  buildCollectionTree,
  getCollectionHierarchyForProduct,
  getCollectionUrl,
} from "./collectionHelpers.js";

const RECENT_SEARCHES_KEY = "aest_recent_searches";
const MAX_RECENT_SEARCHES = 4;

/**
 * Computes a relevance score for a product against a lowercase search query.
 * Returns 0 when the product does not match.
 */
export const scoreProductMatch = (product, rawQuery, collections = []) => {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q || !product) return 0;

  const name = String(product.name || "").trim().toLowerCase();
  const tagline = String(product.tagline || "").trim().toLowerCase();
  const section = String(product.section || "").trim().toLowerCase();
  const description = String(product.description || "").trim().toLowerCase();
  const colors = Array.isArray(product.colors)
    ? product.colors.map((c) => String(c || "").toLowerCase())
    : [];

  const { parent } = getCollectionHierarchyForProduct(product, collections);
  const parentName = String(parent?.name || "").trim().toLowerCase();
  const isDrop = Boolean(product.isSingleDrop || !product.section);

  let score = 0;

  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 60;
  else if (name.includes(q)) score += 40;

  if (tagline && tagline.includes(q)) score += 20;
  if (section && section.includes(q)) score += 20;
  if (parentName && parentName !== section && parentName.includes(q)) {
    score += 18;
  }

  if (colors.some((color) => color.includes(q))) score += 12;

  if (
    isDrop &&
    ("single drop".includes(q) ||
      "single-drop".includes(q) ||
      "standalone".includes(q))
  ) {
    score += 15;
  }

  if (description && description.includes(q)) score += 8;

  return score;
};

/**
 * Searches collections (including subcollections) and products in-memory,
 * returning ranked results for live drawer predictive search.
 */
export const searchCatalog = ({
  query,
  products = [],
  collections = [],
  productLimit = 6,
  collectionLimit = 4,
}) => {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return {
      matchedCollections: [],
      matchedProducts: [],
      totalProductMatches: 0,
      includesSingleDrops: false,
    };
  }

  const { normalized, byId } = buildCollectionTree(collections);

  const scoredCollections = [];
  for (const col of normalized) {
    const name = String(col.name || "").trim().toLowerCase();
    const tagline = String(col.tagline || "").trim().toLowerCase();
    const parentDoc = col.parentSection
      ? byId.get(String(col.parentSection)) || null
      : null;
    const parentName = String(parentDoc?.name || "").trim().toLowerCase();

    let score = 0;
    if (name === q) score += 100;
    else if (name.startsWith(q)) score += 60;
    else if (name.includes(q)) score += 40;
    else if (parentName && parentName.includes(q)) score += 20;
    else if (tagline && tagline.includes(q)) score += 10;

    if (score > 0) {
      scoredCollections.push({
        score,
        item: {
          ...col,
          parentName: parentDoc?.name || null,
          url: getCollectionUrl(col, collections),
        },
      });
    }
  }

  scoredCollections.sort((a, b) => b.score - a.score);

  const includesSingleDrops =
    "single drops".includes(q) ||
    "single-drops".includes(q) ||
    "standalone".includes(q);

  const scoredProducts = [];
  for (let i = products.length - 1; i >= 0; i--) {
    const product = products[i];
    const score = scoreProductMatch(product, q, collections);
    if (score > 0) {
      scoredProducts.push({ score, product });
    }
  }

  scoredProducts.sort((a, b) => b.score - a.score);

  return {
    matchedCollections: scoredCollections
      .slice(0, collectionLimit)
      .map((entry) => entry.item),
    matchedProducts: scoredProducts
      .slice(0, productLimit)
      .map((entry) => entry.product),
    totalProductMatches: scoredProducts.length,
    includesSingleDrops,
  };
};

export const getRecentSearches = () => {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === "string" && item.trim())
      : [];
  } catch {
    return [];
  }
};

export const saveRecentSearch = (term) => {
  const cleaned = String(term || "").trim();
  if (!cleaned) return getRecentSearches();

  const existing = getRecentSearches();
  const next = [
    cleaned,
    ...existing.filter(
      (item) => item.toLowerCase() !== cleaned.toLowerCase(),
    ),
  ].slice(0, MAX_RECENT_SEARCHES);

  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/privacy mode errors
  }

  return next;
};

export const clearRecentSearches = () => {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
};
