export const slugifyCollection = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const safeDecode = (value = "") => {
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
};

const matchesCollectionParam = (col, rawParam) => {
  if (!col || !rawParam) return false;
  const decoded = safeDecode(rawParam).trim().toLowerCase();
  const paramSlug = slugifyCollection(decoded);
  const colName = String(col.name || "").trim().toLowerCase();
  const colSlug = String(col.slug || slugifyCollection(colName)).toLowerCase();
  return colName === decoded || (Boolean(paramSlug) && colSlug === paramSlug);
};

export const normalizeCollectionItem = (item) => {
  if (typeof item === "string") {
    return {
      _id: item,
      name: item,
      slug: slugifyCollection(item),
      parentSection: null,
      bannerImage: [],
    };
  }
  return item;
};

export const buildCollectionTree = (collections = []) => {
  const normalized = (Array.isArray(collections) ? collections : [])
    .map(normalizeCollectionItem)
    .filter((c) => Boolean(c && c.name));

  const byId = new Map();
  const topLevel = [];
  const childrenByParentId = new Map();

  for (const col of normalized) {
    byId.set(String(col._id), col);
    if (!col.parentSection) {
      topLevel.push(col);
    } else {
      const pid = String(col.parentSection);
      if (!childrenByParentId.has(pid)) childrenByParentId.set(pid, []);
      childrenByParentId.get(pid).push(col);
    }
  }

  return { normalized, byId, topLevel, childrenByParentId };
};

export const resolveProductCollection = (product, collections = []) => {
  if (!product || product.isSingleDrop || !product.section) {
    return null;
  }

  const { normalized, byId } = buildCollectionTree(collections);

  if (product.sectionId) {
    const byRef = byId.get(String(product.sectionId));
    if (byRef) return byRef;
  }

  const lower = String(product.section || "").trim().toLowerCase();
  if (!lower) return null;

  return (
    normalized.find(
      (c) => !c.parentSection && String(c.name || "").trim().toLowerCase() === lower,
    ) ||
    normalized.find(
      (c) => String(c.name || "").trim().toLowerCase() === lower,
    ) ||
    null
  );
};

export const getCollectionHierarchyForProduct = (product, collections = []) => {
  if (!product || product.isSingleDrop || !product.section) {
    return { parent: null, subcollection: null };
  }

  const { byId } = buildCollectionTree(collections);
  const resolved = resolveProductCollection(product, collections);

  if (!resolved) {
    return {
      parent: { name: product.section, slug: slugifyCollection(product.section) },
      subcollection: null,
    };
  }

  if (resolved.parentSection) {
    const parentDoc = byId.get(String(resolved.parentSection));
    if (parentDoc) {
      return { parent: parentDoc, subcollection: resolved };
    }
  }

  return { parent: resolved, subcollection: null };
};

export const getCollectionUrl = (col, collections = []) => {
  if (!col) return "/collection";
  const { byId } = buildCollectionTree(collections);
  const colSlug = slugifyCollection(col.slug || col.name);

  if (col.parentSection) {
    const parentDoc = byId.get(String(col.parentSection));
    if (parentDoc) {
      const parentSlug = slugifyCollection(parentDoc.slug || parentDoc.name);
      return `/collection/${encodeURIComponent(parentSlug)}/${encodeURIComponent(colSlug)}`;
    }
  }

  return `/collection/${encodeURIComponent(colSlug)}`;
};

export const findCollectionFromRoute = (
  { sectionName, subSectionName },
  collections = [],
) => {
  const { normalized, byId, childrenByParentId } =
    buildCollectionTree(collections);

  if (!sectionName) {
    return { collectionData: null, parentCollection: null, childSubcollections: [] };
  }

  if (subSectionName) {
    const parent =
      normalized.find(
        (c) => !c.parentSection && matchesCollectionParam(c, sectionName),
      ) || null;
    if (!parent) {
      return { collectionData: null, parentCollection: null, childSubcollections: [] };
    }
    const children = childrenByParentId.get(String(parent._id)) || [];
    const child = children.find((c) => matchesCollectionParam(c, subSectionName)) || null;
    return {
      collectionData: child,
      parentCollection: parent,
      childSubcollections: [],
    };
  }

  // Top-level match preferred; falls back to subcollection for legacy/moved URLs
  const matched =
    normalized.find(
      (c) => !c.parentSection && matchesCollectionParam(c, sectionName),
    ) ||
    normalized.find((c) => matchesCollectionParam(c, sectionName)) ||
    null;

  if (!matched) {
    return { collectionData: null, parentCollection: null, childSubcollections: [] };
  }

  const parentCollection = matched.parentSection
    ? byId.get(String(matched.parentSection)) || null
    : null;
  const childSubcollections = !matched.parentSection
    ? childrenByParentId.get(String(matched._id)) || []
    : [];

  return {
    collectionData: matched,
    parentCollection,
    childSubcollections,
  };
};

export const isProductDirectlyInCollection = (product, targetCol, collections = []) => {
  if (!product || product.isSingleDrop || !product.section || !targetCol) {
    return false;
  }

  const resolved = resolveProductCollection(product, collections);
  if (resolved && targetCol._id) {
    return String(resolved._id) === String(targetCol._id);
  }

  const productLower = String(product.section || "").trim().toLowerCase();
  const targetLower = String(targetCol.name || "").trim().toLowerCase();
  return Boolean(targetLower) && productLower === targetLower;
};

export const isProductInCollectionOrSub = (
  product,
  targetCol,
  collections = [],
) => {
  if (!product || product.isSingleDrop || !product.section || !targetCol) {
    return false;
  }

  if (isProductDirectlyInCollection(product, targetCol, collections)) {
    return true;
  }

  const { childrenByParentId } = buildCollectionTree(collections);
  const children = childrenByParentId.get(String(targetCol._id)) || [];
  return children.some((child) =>
    isProductDirectlyInCollection(product, child, collections),
  );
};

export const getCollectionBannerUrl = (
  col,
  parentCol = null,
  products = [],
  collections = [],
) => {
  if (col?.bannerImage?.[0]?.url) return col.bannerImage[0].url;
  const matchingProduct = products.find(
    (p) => isProductDirectlyInCollection(p, col, collections) && p?.image?.[0]?.url,
  );
  if (matchingProduct) return matchingProduct.image[0].url;
  if (parentCol?.bannerImage?.[0]?.url) return parentCol.bannerImage[0].url;
  return "";
};

const HIDDEN_HAIR_COLLECTION_SLUGS = new Set(["still-her", "hair", "wigs"]);

const isDirectHiddenHairCollection = (col) => {
  if (!col) return false;
  const name = String(col.name || "").trim().toLowerCase();
  const slug = slugifyCollection(col.slug || name);
  if (!slug && !name) return false;
  return (
    HIDDEN_HAIR_COLLECTION_SLUGS.has(slug) ||
    name.includes("still her") ||
    slug.includes("still-her")
  );
};

export const isHiddenHairCollection = (col, collections = []) => {
  if (!col) return false;
  const normalizedCol = normalizeCollectionItem(col);
  if (isDirectHiddenHairCollection(normalizedCol)) return true;

  const { byId } = buildCollectionTree(collections);
  const visited = new Set();
  let current =
    (normalizedCol._id && byId.get(String(normalizedCol._id))) || normalizedCol;

  while (current) {
    if (isDirectHiddenHairCollection(current)) return true;
    const parentId =
      typeof current.parentSection === "object" && current.parentSection !== null
        ? current.parentSection._id
        : current.parentSection;
    if (!parentId) break;
    const parentKey = String(parentId);
    if (visited.has(parentKey)) break;
    visited.add(parentKey);
    current = byId.get(parentKey) || null;
  }

  return false;
};

export const filterVisibleCollections = (collections = []) => {
  const list = Array.isArray(collections) ? collections : [];
  return list.filter((col) => !isHiddenHairCollection(col, list));
};

export const isHairCollection = (product, collections = []) => {
  if (!product || product.isSingleDrop) return false;
  if (!product.section && !product.sectionId) return false;

  if (
    product.section &&
    isDirectHiddenHairCollection({ name: product.section })
  ) {
    return true;
  }

  if (product.sectionId) {
    const { byId } = buildCollectionTree(collections);
    const byRef = byId.get(String(product.sectionId));
    if (byRef && isHiddenHairCollection(byRef, collections)) {
      return true;
    }
  }

  const resolved = resolveProductCollection(product, collections);
  if (resolved && isHiddenHairCollection(resolved, collections)) {
    return true;
  }

  const { parent } = getCollectionHierarchyForProduct(product, collections);
  return isHiddenHairCollection(parent, collections);
};

export const filterVisibleProducts = (products = [], collections = []) => {
  const list = Array.isArray(products) ? products : [];
  return list.filter((product) => !isHairCollection(product, collections));
};
