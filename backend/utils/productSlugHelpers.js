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

export const resolveUniqueProductSlug = ({
  desiredSlug = "",
  name = "",
  existingSlugs = [],
} = {}) => {
  const slugSet =
    existingSlugs instanceof Set
      ? new Set(Array.from(existingSlugs, (s) => String(s || "").trim().toLowerCase()))
      : new Set(
          (Array.isArray(existingSlugs) ? existingSlugs : []).map((s) =>
            String(s || "").trim().toLowerCase(),
          ),
        );

  const base = slugifyProductName(desiredSlug || name) || "product";
  if (!slugSet.has(base)) {
    return base;
  }

  let counter = 2;
  while (slugSet.has(`${base}-${counter}`)) {
    counter += 1;
  }

  return `${base}-${counter}`;
};
