import test from "node:test";
import assert from "node:assert/strict";
import { v2 as cloudinary } from "cloudinary";
import productModel from "../models/productModel.js";
import {
  parseAndValidateSetPieces,
  removeProduct,
  updateProduct,
  uploadSetPieceImage,
} from "../controllers/productController.js";
import {
  hydrateSetPieceForEditor,
  serializeSetPiecesForApi,
  uploadPendingSetPieceImages,
  validateSetPiecesClient,
} from "../../admin/src/utils/setPieceUtils.js";

const createMockRes = () => ({
  statusCode: 200,
  jsonPayload: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.jsonPayload = payload;
    return this;
  },
});

test("admin hydrate -> serialize -> backend parse preserves inherit, none, custom overrides, images, and soldOut", () => {
  const dbPieces = [
    {
      name: "Simple Top",
      price: 25000,
      salePrice: 0,
      weight: null,
      images: [],
      description: "",
      specificDetails: "",
      sizes: null,
      colors: null,
      fitLength: null,
      customMeasurementsEnabled: null,
      measurementFields: null,
      soldOut: false,
    },
    {
      name: "Detailed Trousers",
      price: 42000,
      salePrice: 38000,
      weight: 450,
      images: [
        { url: "https://res.cloudinary.com/demo/image/upload/t1.jpg", public_id: "t1" },
        { url: "https://res.cloudinary.com/demo/image/upload/t2.jpg", public_id: "t2" },
      ],
      description: "High-waisted tailored trousers.",
      specificDetails: "100% linen",
      sizes: ["8", "10", "12"],
      colors: [],
      fitLength: ["Regular"],
      customMeasurementsEnabled: true,
      measurementFields: [
        { name: "waist", label: "Waist (in)", placeholder: "28" },
      ],
      soldOut: true,
    },
    {
      name: "Scarf",
      price: 12000,
      salePrice: 0,
      weight: 100,
      images: [],
      description: "Lightweight head wrap.",
      specificDetails: "",
      sizes: [],
      colors: null,
      fitLength: [],
      customMeasurementsEnabled: false,
      measurementFields: [],
      soldOut: false,
    },
  ];

  const hydrated = dbPieces.map(hydrateSetPieceForEditor);
  assert.equal(hydrated[0].sizesMode, "inherit");
  assert.equal(hydrated[0].colorsMode, "inherit");
  assert.equal(hydrated[0].fitLengthMode, "inherit");
  assert.equal(hydrated[0].measurementsMode, "inherit");

  assert.equal(hydrated[1].sizesMode, "custom");
  assert.equal(hydrated[1].colorsMode, "none");
  assert.equal(hydrated[1].fitLengthMode, "custom");
  assert.equal(hydrated[1].measurementsMode, "custom");
  assert.equal(hydrated[1].soldOut, true);

  assert.equal(hydrated[2].sizesMode, "none");
  assert.equal(hydrated[2].fitLengthMode, "none");
  assert.equal(hydrated[2].measurementsMode, "none");

  assert.equal(validateSetPiecesClient(hydrated, true), null);

  const serialized = serializeSetPiecesForApi(hydrated);
  const parsed = parseAndValidateSetPieces(serialized, true);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.pieces.length, 3);

  assert.equal(parsed.pieces[0].sizes, null);
  assert.equal(parsed.pieces[0].colors, null);
  assert.equal(parsed.pieces[0].fitLength, null);
  assert.equal(parsed.pieces[0].customMeasurementsEnabled, null);
  assert.equal(parsed.pieces[0].measurementFields, null);

  assert.deepEqual(parsed.pieces[1].images.length, 2);
  assert.deepEqual(parsed.pieces[1].sizes, ["8", "10", "12"]);
  assert.deepEqual(parsed.pieces[1].colors, []);
  assert.deepEqual(parsed.pieces[1].fitLength, ["Regular"]);
  assert.equal(parsed.pieces[1].customMeasurementsEnabled, true);
  assert.equal(parsed.pieces[1].measurementFields[0].name, "waist");
  assert.equal(parsed.pieces[1].soldOut, true);

  assert.deepEqual(parsed.pieces[2].sizes, []);
  assert.deepEqual(parsed.pieces[2].fitLength, []);
  assert.equal(parsed.pieces[2].customMeasurementsEnabled, false);
  assert.deepEqual(parsed.pieces[2].measurementFields, []);
});

test("client and server validation reject invalid images, empty custom measurements, reserved/duplicate names, and bad numbers", () => {
  // Max 6 images allowed; 7 images rejected
  const sixImages = Array.from({ length: 6 }, (_, i) => ({
    url: `https://example.com/${i}.jpg`,
    public_id: `img_${i}`,
  }));
  assert.equal(
    parseAndValidateSetPieces([{ name: "Top", price: 20000, images: sixImages }], true).valid,
    true,
  );
  assert.equal(
    validateSetPiecesClient([{ name: "Top", price: 20000, images: sixImages }], true),
    null,
  );

  const sevenImages = Array.from({ length: 7 }, (_, i) => ({
    url: `https://example.com/${i}.jpg`,
    public_id: `img_${i}`,
  }));
  assert.equal(
    parseAndValidateSetPieces([{ name: "Top", price: 20000, images: sevenImages }], true).valid,
    false,
  );
  assert.notEqual(
    validateSetPiecesClient([{ name: "Top", price: 20000, images: sevenImages }], true),
    null,
  );

  // Malformed image object (missing public_id)
  assert.equal(
    parseAndValidateSetPieces(
      [{ name: "Top", price: 20000, images: [{ url: "https://example.com/a.jpg" }] }],
      true,
    ).valid,
    false,
  );

  // Empty measurement fields when piece customMeasurementsEnabled is true
  assert.equal(
    parseAndValidateSetPieces(
      [{ name: "Top", price: 20000, customMeasurementsEnabled: true, measurementFields: [] }],
      true,
    ).valid,
    false,
  );
  assert.notEqual(
    validateSetPiecesClient(
      [{ name: "Top", price: 20000, measurementsMode: "custom", measurementFields: [] }],
      true,
    ),
    null,
  );

  // Reserved Full Set name, duplicate name, non-positive price, negative weight/salePrice
  assert.equal(
    parseAndValidateSetPieces([{ name: "Full Set", price: 20000 }], true).valid,
    false,
  );
  assert.equal(
    parseAndValidateSetPieces(
      [
        { name: "Top", price: 20000 },
        { name: "top", price: 25000 },
      ],
      true,
    ).valid,
    false,
  );
  assert.equal(
    parseAndValidateSetPieces([{ name: "Top", price: 0 }], true).valid,
    false,
  );
  assert.equal(
    parseAndValidateSetPieces([{ name: "Top", price: 20000, salePrice: -5 }], true).valid,
    false,
  );
  assert.equal(
    parseAndValidateSetPieces([{ name: "Top", price: 20000, weight: -1 }], true).valid,
    false,
  );
});

test("uploadPendingSetPieceImages uploads staged files and preserves existing uploaded images", async () => {
  const calls = [];
  const fakeFile = { name: "trousers.jpg", size: 12345 };
  const inputPieces = [
    {
      name: "Trousers",
      price: 35000,
      images: [
        { url: "https://example.com/existing.jpg", public_id: "existing_1" },
        fakeFile,
      ],
    },
  ];

  const result = await uploadPendingSetPieceImages(inputPieces, {
    uploadFn: async (file) => {
      calls.push(file);
      return { url: "https://example.com/uploaded.jpg", public_id: "uploaded_2" };
    },
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(result[0].images, [
    { url: "https://example.com/existing.jpg", public_id: "existing_1" },
    { url: "https://example.com/uploaded.jpg", public_id: "uploaded_2" },
  ]);
});

test("uploadSetPieceImage uploads a file to Cloudinary and rejects missing files", async (t) => {
  t.mock.method(cloudinary.uploader, "upload", async () => ({
    secure_url: "https://res.cloudinary.com/demo/image/upload/piece.jpg",
    public_id: "piece_abc",
  }));

  const missingRes = createMockRes();
  await uploadSetPieceImage({}, missingRes);
  assert.equal(missingRes.statusCode, 400);
  assert.equal(missingRes.jsonPayload.success, false);

  const okRes = createMockRes();
  await uploadSetPieceImage({ file: { path: "/tmp/piece.jpg" } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.jsonPayload.success, true);
  assert.deepEqual(okRes.jsonPayload.image, {
    url: "https://res.cloudinary.com/demo/image/upload/piece.jpg",
    public_id: "piece_abc",
  });
});

test("updateProduct cleans up only removed piece images and preserves retained or shared parent images", async (t) => {
  const destroyedIds = [];
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    destroyedIds.push(publicId);
    return { result: "ok" };
  });

  const existingProduct = {
    _id: "65f1a2b3c4d5e6f7a8b9c999",
    name: "Zuri Set",
    slug: "zuri-set",
    section: "Unfold",
    isSingleDrop: false,
    image: [{ url: "https://example.com/shared.jpg", public_id: "shared_parent" }],
    sellPiecesSeparately: true,
    setPieces: [
      {
        name: "Top",
        price: 25000,
        images: [
          { url: "https://example.com/keep.jpg", public_id: "piece_keep" },
          { url: "https://example.com/remove.jpg", public_id: "piece_remove" },
          { url: "https://example.com/shared.jpg", public_id: "shared_parent" },
        ],
      },
    ],
  };

  t.mock.method(productModel, "findById", async () => existingProduct);
  t.mock.method(productModel, "findByIdAndUpdate", async () => existingProduct);

  const res = createMockRes();
  await updateProduct(
    {
      body: {
        id: existingProduct._id,
        sellPiecesSeparately: "true",
        setPieces: JSON.stringify([
          {
            name: "Top",
            price: 25000,
            images: [{ url: "https://example.com/keep.jpg", public_id: "piece_keep" }],
          },
        ]),
      },
      files: {},
    },
    res,
  );

  assert.equal(res.jsonPayload.success, true);
  assert.deepEqual(destroyedIds, ["piece_remove"]);
});

test("removeProduct deletes both main product images and all set piece images from Cloudinary", async (t) => {
  const destroyedIds = [];
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    destroyedIds.push(publicId);
    return { result: "ok" };
  });

  const existingProduct = {
    _id: "65f1a2b3c4d5e6f7a8b9c888",
    image: [{ url: "https://example.com/main.jpg", public_id: "main_1" }],
    setPieces: [
      {
        name: "Top",
        price: 25000,
        images: [{ url: "https://example.com/p1.jpg", public_id: "piece_1" }],
      },
      {
        name: "Trousers",
        price: 35000,
        images: [
          { url: "https://example.com/p2.jpg", public_id: "piece_2" },
          { url: "https://example.com/main.jpg", public_id: "main_1" },
        ],
      },
    ],
  };

  t.mock.method(productModel, "findById", async () => existingProduct);
  t.mock.method(productModel, "findByIdAndDelete", async () => existingProduct);

  const res = createMockRes();
  await removeProduct({ body: { id: existingProduct._id } }, res);

  assert.equal(res.jsonPayload.success, true);
  assert.deepEqual(destroyedIds.sort(), ["main_1", "piece_1", "piece_2"]);
});

test("updateProduct removes individual main product images and blocks removing the last remaining image", async (t) => {
  const destroyedIds = [];
  let savedUpdate = null;
  t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
    destroyedIds.push(publicId);
    return { result: "ok" };
  });

  const existingProduct = {
    _id: "65f1a2b3c4d5e6f7a8b9c777",
    name: "Haven Gown",
    slug: "haven-gown",
    section: "Unfold",
    isSingleDrop: false,
    image: [
      { url: "https://example.com/img1.jpg", public_id: "main_keep" },
      { url: "https://example.com/img2.jpg", public_id: "main_remove" },
    ],
    sellPiecesSeparately: false,
    setPieces: [],
  };

  t.mock.method(productModel, "findById", async () => existingProduct);
  t.mock.method(productModel, "findByIdAndUpdate", async (_id, update) => {
    savedUpdate = update;
    return existingProduct;
  });

  // Removing all images is rejected without deleting from Cloudinary
  const badRes = createMockRes();
  await updateProduct(
    {
      body: {
        id: existingProduct._id,
        removedImageIndices: JSON.stringify([0, 1]),
      },
      files: {},
    },
    badRes,
  );
  assert.equal(badRes.jsonPayload.success, false);
  assert.match(badRes.jsonPayload.message, /At least one product image/i);
  assert.equal(destroyedIds.length, 0);

  // Removing index 1 keeps index 0 and destroys only main_remove
  const okRes = createMockRes();
  await updateProduct(
    {
      body: {
        id: existingProduct._id,
        removedImageIndices: JSON.stringify([1]),
      },
      files: {},
    },
    okRes,
  );
  assert.equal(okRes.jsonPayload.success, true);
  assert.deepEqual(savedUpdate.image, [
    { url: "https://example.com/img1.jpg", public_id: "main_keep" },
  ]);
  assert.deepEqual(destroyedIds, ["main_remove"]);
});
