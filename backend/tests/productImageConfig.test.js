import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PRODUCT_IMAGES,
  PRODUCT_IMAGE_FIELDS,
  PRODUCT_UPLOAD_FIELDS,
} from "../utils/productImageConfig.js";

test("product image config allows up to 8 upload fields", () => {
  assert.equal(MAX_PRODUCT_IMAGES, 8);
  assert.deepEqual(PRODUCT_IMAGE_FIELDS, [
    "image1",
    "image2",
    "image3",
    "image4",
    "image5",
    "image6",
    "image7",
    "image8",
  ]);
  assert.deepEqual(
    PRODUCT_UPLOAD_FIELDS,
    Array.from({ length: 8 }, (_, index) => ({
      name: `image${index + 1}`,
      maxCount: 1,
    }))
  );
});
