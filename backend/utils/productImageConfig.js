export const MAX_PRODUCT_IMAGES = 8;
export const MAX_SET_PIECE_IMAGES = 6;

export const PRODUCT_IMAGE_FIELDS = Array.from(
  { length: MAX_PRODUCT_IMAGES },
  (_, index) => `image${index + 1}`
);

export const PRODUCT_UPLOAD_FIELDS = PRODUCT_IMAGE_FIELDS.map((name) => ({
  name,
  maxCount: 1,
}));
