import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  slug: {
    type: String,
    required: false,
    trim: true,
    lowercase: true,
  },
  tagline: {
    type: String,
    required: false,
  },
  description: {
    type: String,
    required: true,
  },
  specificDetails: {
    type: String,
    required: false,
  },
  story: {
    type: String,
    required: false,
  },
  price: {
    type: Number,
    required: true,
  },
  image: {
    type: [
      {
        url: { type: String, required: true },
        public_id: { type: String, required: true },
      },
    ],
    required: true,
  },
  section: {
    type: String,
    required: function () {
      return !this.isSingleDrop;
    },
    default: "",
  },
  sectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Section",
    default: null,
    index: true,
  },
  isSingleDrop: {
    type: Boolean,
    default: false,
  },
  sizes: {
    type: Array,
    required: false, // Now optional
    default: [],
  },
  colors: {
    type: Array,
    required: false, // Optional colors
    default: [],
  },
  bestseller: {
    type: Boolean,
    default: false,
  },

  // Testing Sale flow
  onSale: {
    type: Boolean,
    default: false,
  },
  salePrice: {
    type: Number,
    default: 0,
  },
  preorder: {
    type: Boolean,
    default: false,
  },
  soldOut: {
    type: Boolean,
    default: false,
  },
  extendedProductionTime: {
    type: Boolean,
    default: false,
  },
  partPaymentEnabled: {
    type: Boolean,
    default: false,
  },
  partPaymentDepositPercent: {
    type: Number,
    default: null,
    min: 1,
    max: 99,
  },

  // weight for international orders
  weight: {
    type: Number,
    required: false,
    default: 0,
    min: 0,
  },
  // End flow additions
  fitLength: {
    type: Array,
    required: false,
    default: [],
  },
  customMeasurementsEnabled: {
    type: Boolean,
    default: null,
  },
  measurementFields: {
    type: [
      {
        name: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        placeholder: { type: String, default: "", trim: true },
      },
    ],
    default: [],
  },
  sellPiecesSeparately: {
    type: Boolean,
    default: false,
  },
  setPieces: {
    type: [
      {
        name: { type: String, required: true, trim: true },
        price: { type: Number, required: true, min: 0 },
        salePrice: { type: Number, default: 0, min: 0 },
        weight: { type: Number, default: null, min: 0 },
        images: {
          type: [
            {
              url: { type: String, required: true },
              public_id: { type: String, required: true },
            },
          ],
          default: [],
        },
        description: { type: String, default: "", trim: true },
        specificDetails: { type: String, default: "", trim: true },
        sizes: { type: [String], default: null },
        colors: { type: [String], default: null },
        fitLength: { type: [String], default: null },
        customMeasurementsEnabled: { type: Boolean, default: null },
        measurementFields: {
          type: [
            {
              name: { type: String, required: true, trim: true },
              label: { type: String, required: true, trim: true },
              placeholder: { type: String, default: "", trim: true },
            },
          ],
          default: null,
        },
        soldOut: { type: Boolean, default: false },
      },
    ],
    default: [],
  },
  date: {
    type: Number,
    required: true,
  },
});

productSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { slug: { $type: "string" } },
  },
);

const productModel =
  mongoose.models.product || mongoose.model("product", productSchema);

export default productModel;
