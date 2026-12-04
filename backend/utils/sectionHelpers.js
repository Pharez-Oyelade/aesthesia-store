import mongoose from "mongoose";
import sectionModel from "../models/sectionModel.js";

/**
 * Converts a collection name into a URL-safe lowercase slug.
 */
export const slugifySectionName = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Normalizes an optional parentSection value from request payloads.
 * Returns null for empty / "null" / "undefined", or the trimmed string ID.
 */
export const normalizeParentId = (value) => {
  if (value === null || typeof value === "undefined") return null;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return null;
  }
  return trimmed;
};

/**
 * Validates pure 1-level parent-child rules given in-memory section records.
 * Separated from DB lookups so it can be unit tested directly.
 */
export const checkParentAssignmentRules = ({
  sectionId = null,
  targetParentId = null,
  targetParentDoc = null,
  hasChildren = false,
}) => {
  const normalizedTarget = normalizeParentId(targetParentId);
  if (!normalizedTarget) {
    return { valid: true, parentId: null };
  }

  if (sectionId && String(sectionId) === String(normalizedTarget)) {
    return {
      valid: false,
      message: "A collection cannot be placed inside itself",
    };
  }

  if (!targetParentDoc) {
    return {
      valid: false,
      message: "Target parent collection was not found",
    };
  }

  if (targetParentDoc.parentSection) {
    return {
      valid: false,
      message:
        "Subcollections cannot be nested inside another subcollection (maximum 1 level)",
    };
  }

  if (hasChildren) {
    return {
      valid: false,
      message:
        "Cannot move a collection that already contains subcollections. Move or remove its subcollections first.",
    };
  }

  return { valid: true, parentId: targetParentDoc._id };
};

/**
 * Validates parentSection assignment against MongoDB (1-level max, no cycles).
 */
export const validateParentAssignment = async ({
  sectionId = null,
  targetParentId = null,
}) => {
  const normalizedTarget = normalizeParentId(targetParentId);
  if (!normalizedTarget) {
    return { valid: true, parentId: null, parentDoc: null };
  }

  if (!mongoose.Types.ObjectId.isValid(normalizedTarget)) {
    return { valid: false, message: "Invalid parent collection ID" };
  }

  const [targetParentDoc, childExists] = await Promise.all([
    sectionModel.findById(normalizedTarget).lean(),
    sectionId
      ? sectionModel.exists({ parentSection: sectionId })
      : Promise.resolve(null),
  ]);

  const ruleCheck = checkParentAssignmentRules({
    sectionId,
    targetParentId: normalizedTarget,
    targetParentDoc,
    hasChildren: Boolean(childExists),
  });

  if (!ruleCheck.valid) {
    return ruleCheck;
  }

  return {
    valid: true,
    parentId: targetParentDoc._id,
    parentDoc: targetParentDoc,
  };
};

/**
 * Checks whether a sibling collection already uses the same slug or name under the same parent.
 */
export const assertUniqueSiblingSlug = async ({
  name,
  parentSection = null,
  excludeId = null,
}) => {
  const trimmedName = String(name || "").trim();
  const slug = slugifySectionName(trimmedName);

  if (!slug) {
    return {
      valid: false,
      message: "Collection name must contain alphanumeric characters",
    };
  }

  const siblings = await sectionModel
    .find({
      parentSection: parentSection || null,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
    .select("_id name slug")
    .lean();

  const conflict = siblings.find(
    (item) =>
      (item.slug || slugifySectionName(item.name)) === slug ||
      item.name.trim().toLowerCase() === trimmedName.toLowerCase(),
  );

  if (conflict) {
    return {
      valid: false,
      message: parentSection
        ? `A subcollection named "${conflict.name}" already exists inside this collection`
        : `A top-level collection named "${conflict.name}" already exists`,
    };
  }

  return { valid: true, slug, name: trimmedName };
};

/**
 * Resolves a section ObjectId or section name string to { sectionId, sectionName, sectionDoc }.
 * Returns null if an ObjectId was supplied that does not match any existing collection.
 */
export const resolveSectionReference = async (sectionValue) => {
  const trimmed = String(sectionValue || "").trim();
  if (!trimmed) {
    return { sectionId: null, sectionName: "", sectionDoc: null };
  }

  if (mongoose.Types.ObjectId.isValid(trimmed)) {
    const sectionDoc = await sectionModel.findById(trimmed).lean();
    if (!sectionDoc) return null;
    return {
      sectionId: sectionDoc._id,
      sectionName: sectionDoc.name,
      sectionDoc,
    };
  }

  const slug = slugifySectionName(trimmed);
  const candidates = await sectionModel.find({}).lean();
  const matched =
    candidates.find(
      (doc) =>
        !doc.parentSection &&
        (doc.name.trim().toLowerCase() === trimmed.toLowerCase() ||
          (doc.slug || slugifySectionName(doc.name)) === slug),
    ) ||
    candidates.find(
      (doc) =>
        doc.name.trim().toLowerCase() === trimmed.toLowerCase() ||
        (doc.slug || slugifySectionName(doc.name)) === slug,
    );

  if (matched) {
    return {
      sectionId: matched._id,
      sectionName: matched.name,
      sectionDoc: matched,
    };
  }

  return {
    sectionId: null,
    sectionName: trimmed,
    sectionDoc: null,
  };
};
