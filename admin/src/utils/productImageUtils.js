const parsedMaxImages = Number.parseInt(
  import.meta.env.VITE_MAX_PRODUCT_IMAGES,
  10,
);

export const MAX_PRODUCT_IMAGES =
  Number.isInteger(parsedMaxImages) && parsedMaxImages > 0
    ? parsedMaxImages
    : 8;

export const createEmptyProductImages = () =>
  Array(MAX_PRODUCT_IMAGES).fill(false);
