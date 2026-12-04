import mongoose from "mongoose";

const slugify = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const sectionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  slug: {
    type: String,
    required: false,
    trim: true,
    lowercase: true,
  },
  parentSection: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Section",
    default: null,
    index: true,
  },
  story: {
    type: String,
    required: false,
    default: "",
  },
  tagline: {
    type: String,
    required: false,
    default: "",
  },
  bannerText: {
    type: String,
    required: false,
    default: "",
  },
  bannerImage: {
    type: [
      {
        url: { type: String, required: true },
        public_id: { type: String, required: true },
      },
    ],
    required: false,
    default: [],
  },
  date: {
    type: Number,
    default: Date.now,
  },
});

sectionSchema.pre("validate", function (next) {
  if (!this.slug && this.name) {
    this.slug = slugify(this.name);
  }
  next();
});

sectionSchema.index(
  { parentSection: 1, slug: 1 },
  {
    unique: true,
    partialFilterExpression: { slug: { $type: "string" } },
  },
);

const sectionModel =
  mongoose.models.Section || mongoose.model("Section", sectionSchema);

export default sectionModel;
