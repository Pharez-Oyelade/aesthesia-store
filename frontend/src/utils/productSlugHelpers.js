export const slugifyProductName = (value = "") =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const isValidObjectIdString = (value = "") =>
  /^[a-f\d]{24}$/i.test(String(value || "").trim());

const safeDecode = (value = "") => {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return String(value || "");
  }
};

export const getProductSlug = (product) => {
  if (!product) return "";
  const storedSlug = String(product.slug || "").trim().toLowerCase();
  if (storedSlug) return storedSlug;
  const derived = slugifyProductName(product.name);
  if (derived) return derived;
  return String(product._id || "").trim();
};

export const getProductUrl = (product) => {
  const slug = getProductSlug(product);
  return slug ? `/product/${slug}` : "/collection";
};

export const findProductByParam = (products = [], rawParam = "") => {
  if (!Array.isArray(products) || products.length === 0) return null;
  const decoded = safeDecode(rawParam).trim();
  if (!decoded) return null;
  const lower = decoded.toLowerCase();

  return (
    products.find(
      (item) => String(item?.slug || "").trim().toLowerCase() === lower,
    ) ||
    products.find(
      (item) => !item?.slug && slugifyProductName(item?.name) === lower,
    ) ||
    products.find((item) => String(item?._id || "") === decoded) ||
    null
  );
};
