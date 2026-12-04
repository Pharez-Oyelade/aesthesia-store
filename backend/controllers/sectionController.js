import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";
import sectionModel from "../models/sectionModel.js";
import productModel from "../models/productModel.js";
import campaignModel from "../models/campaignModel.js";
import {
  assertUniqueSiblingSlug,
  normalizeParentId,
  slugifySectionName,
  validateParentAssignment,
} from "../utils/sectionHelpers.js";

const uploadBannerImage = async (file) => {
  const result = await cloudinary.uploader.upload(file.path, {
    resource_type: "image",
  });

  return {
    url: result.secure_url,
    public_id: result.public_id,
  };
};

const destroyBannerImages = async (images = []) => {
  if (!Array.isArray(images) || images.length === 0) return;
  const publicIds = images.map((img) => img?.public_id).filter(Boolean);
  if (publicIds.length === 0) return;

  await Promise.allSettled(
    publicIds.map((publicId) => cloudinary.uploader.destroy(publicId)),
  );
};

// add a new section or subcollection
const addSection = async (req, res) => {
  try {
    const { name, story, tagline, bannerText, parentSection } = req.body;

    if (!name || !String(name).trim()) {
      return res.json({ success: false, message: "Collection name is required" });
    }

    const normalizedParent = normalizeParentId(parentSection);
    const parentCheck = await validateParentAssignment({
      targetParentId: normalizedParent,
    });
    if (!parentCheck.valid) {
      return res.json({ success: false, message: parentCheck.message });
    }

    const uniquenessCheck = await assertUniqueSiblingSlug({
      name,
      parentSection: parentCheck.parentId,
    });
    if (!uniquenessCheck.valid) {
      return res.json({ success: false, message: uniquenessCheck.message });
    }

    const uploadedFile = req.files?.bannerImage?.[0];
    // Top-level collections require a banner image; subcollections can omit it
    if (!parentCheck.parentId && !uploadedFile) {
      return res.json({
        success: false,
        message: "Banner image is required for top-level collections",
      });
    }

    const bannerImage = uploadedFile ? [await uploadBannerImage(uploadedFile)] : [];

    const sectionData = {
      name: uniquenessCheck.name,
      slug: uniquenessCheck.slug,
      parentSection: parentCheck.parentId,
      story: story || "",
      tagline: tagline || "",
      bannerText: bannerText || "",
      bannerImage,
      date: Date.now(),
    };

    const section = new sectionModel(sectionData);
    await section.save();

    res.json({
      success: true,
      message: parentCheck.parentId
        ? "Subcollection added successfully"
        : "New collection added successfully",
      section,
    });
  } catch (error) {
    console.error("Error adding section:", error);
    return res.status(500).json({
      success: false,
      message: "Error adding collection",
      error: error.message,
    });
  }
};

// update an existing collection or subcollection
const updateSection = async (req, res) => {
  try {
    const {
      id,
      name,
      story,
      tagline,
      bannerText,
      parentSection,
      removeBannerImage,
    } = req.body;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.json({ success: false, message: "Valid collection ID is required" });
    }

    const existing = await sectionModel.findById(id);
    if (!existing) {
      return res.json({ success: false, message: "Collection not found" });
    }

    const nextName =
      typeof name !== "undefined" ? String(name).trim() : existing.name;
    if (!nextName) {
      return res.json({ success: false, message: "Collection name is required" });
    }

    let nextParentId = existing.parentSection || null;
    if (typeof parentSection !== "undefined") {
      const parentCheck = await validateParentAssignment({
        sectionId: id,
        targetParentId: parentSection,
      });
      if (!parentCheck.valid) {
        return res.json({ success: false, message: parentCheck.message });
      }
      nextParentId = parentCheck.parentId;
    }

    const uniquenessCheck = await assertUniqueSiblingSlug({
      name: nextName,
      parentSection: nextParentId,
      excludeId: id,
    });
    if (!uniquenessCheck.valid) {
      return res.json({ success: false, message: uniquenessCheck.message });
    }

    const uploadedFile = req.files?.bannerImage?.[0];
    const shouldRemoveBanner =
      removeBannerImage === true || removeBannerImage === "true";

    let nextBannerImage = Array.isArray(existing.bannerImage)
      ? existing.bannerImage
      : [];
    const oldBannerImagesToDelete = [];

    if (uploadedFile) {
      if (nextBannerImage.length > 0) {
        oldBannerImagesToDelete.push(...nextBannerImage);
      }
      nextBannerImage = [await uploadBannerImage(uploadedFile)];
    } else if (shouldRemoveBanner) {
      if (!nextParentId) {
        return res.json({
          success: false,
          message: "Top-level collections must keep a banner image",
        });
      }
      if (nextBannerImage.length > 0) {
        oldBannerImagesToDelete.push(...nextBannerImage);
      }
      nextBannerImage = [];
    }

    if (!nextParentId && nextBannerImage.length === 0) {
      return res.json({
        success: false,
        message: "A banner image is required when promoting to a top-level collection",
      });
    }

    const oldName = existing.name;

    existing.name = uniquenessCheck.name;
    existing.slug = uniquenessCheck.slug;
    existing.parentSection = nextParentId;
    if (typeof story !== "undefined") existing.story = story;
    if (typeof tagline !== "undefined") existing.tagline = tagline;
    if (typeof bannerText !== "undefined") existing.bannerText = bannerText;
    existing.bannerImage = nextBannerImage;

    await existing.save();

    if (oldBannerImagesToDelete.length > 0) {
      await destroyBannerImages(oldBannerImagesToDelete);
    }

    if (oldName !== existing.name) {
      await Promise.all([
        productModel.updateMany(
          {
            isSingleDrop: { $ne: true },
            $or: [
              { sectionId: existing._id },
              { sectionId: null, section: oldName },
              { sectionId: { $exists: false }, section: oldName },
            ],
          },
          {
            $set: {
              section: existing.name,
              sectionId: existing._id,
            },
          },
        ),
        campaignModel.updateMany(
          { eligibleCollections: oldName },
          { $set: { "eligibleCollections.$": existing.name } },
        ),
      ]);
    }

    res.json({
      success: true,
      message: "Collection updated successfully",
      section: existing,
    });
  } catch (error) {
    console.error("Error updating section:", error);
    return res.status(500).json({
      success: false,
      message: "Error updating collection",
      error: error.message,
    });
  }
};

// move an existing collection under another collection or promote to top-level
const moveSection = async (req, res) => {
  try {
    const { id, targetParentId } = req.body;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.json({ success: false, message: "Valid collection ID is required" });
    }

    const existing = await sectionModel.findById(id);
    if (!existing) {
      return res.json({ success: false, message: "Collection not found" });
    }

    const parentCheck = await validateParentAssignment({
      sectionId: id,
      targetParentId,
    });
    if (!parentCheck.valid) {
      return res.json({ success: false, message: parentCheck.message });
    }

    const uniquenessCheck = await assertUniqueSiblingSlug({
      name: existing.name,
      parentSection: parentCheck.parentId,
      excludeId: id,
    });
    if (!uniquenessCheck.valid) {
      return res.json({ success: false, message: uniquenessCheck.message });
    }

    if (
      !parentCheck.parentId &&
      (!existing.bannerImage || existing.bannerImage.length === 0)
    ) {
      return res.json({
        success: false,
        message:
          "Please add a banner image to this subcollection before promoting it to a top-level collection",
      });
    }

    existing.parentSection = parentCheck.parentId;
    existing.slug = uniquenessCheck.slug;
    await existing.save();

    res.json({
      success: true,
      message: parentCheck.parentId
        ? `Moved "${existing.name}" under "${parentCheck.parentDoc.name}"`
        : `Promoted "${existing.name}" to a top-level collection`,
      section: existing,
    });
  } catch (error) {
    console.error("Error moving section:", error);
    return res.status(500).json({
      success: false,
      message: "Error moving collection",
      error: error.message,
    });
  }
};

// remove a collection or subcollection (guarded when children or products exist)
const removeSection = async (req, res) => {
  try {
    const { id } = req.body;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.json({ success: false, message: "Valid collection ID is required" });
    }

    const existing = await sectionModel.findById(id);
    if (!existing) {
      return res.json({ success: false, message: "Collection not found" });
    }

    const [childCount, productCount] = await Promise.all([
      sectionModel.countDocuments({ parentSection: existing._id }),
      productModel.countDocuments({
        isSingleDrop: { $ne: true },
        $or: [
          { sectionId: existing._id },
          { sectionId: null, section: existing.name },
          { sectionId: { $exists: false }, section: existing.name },
        ],
      }),
    ]);

    if (childCount > 0) {
      return res.json({
        success: false,
        message: `Cannot delete "${existing.name}" while it contains ${childCount} subcollection${childCount === 1 ? "" : "s"}. Move or delete them first.`,
      });
    }

    if (productCount > 0) {
      return res.json({
        success: false,
        message: `Cannot delete "${existing.name}" while ${productCount} product${productCount === 1 ? " is" : "s are"} assigned to it. Reassign those products first.`,
      });
    }

    await destroyBannerImages(existing.bannerImage);
    await sectionModel.findByIdAndDelete(existing._id);

    res.json({
      success: true,
      message: "Collection removed successfully",
    });
  } catch (error) {
    console.error("Error removing section:", error);
    return res.status(500).json({
      success: false,
      message: "Error removing collection",
      error: error.message,
    });
  }
};

// list sections with hierarchy metadata and counts
const listSections = async (req, res) => {
  try {
    const [rawSections, products] = await Promise.all([
      sectionModel.find({}).sort({ date: 1, _id: 1 }).lean(),
      productModel
        .find({
          isSingleDrop: { $ne: true },
          section: { $nin: ["", null] },
        })
        .select("section sectionId")
        .lean(),
    ]);

    const subcollectionCounts = new Map();
    const sectionsById = new Map();
    const topLevelByName = new Map();
    const anyByName = new Map();

    for (const sec of rawSections) {
      const idStr = String(sec._id);
      sectionsById.set(idStr, sec);
      const lowerName = (sec.name || "").trim().toLowerCase();
      if (!sec.parentSection) {
        if (!topLevelByName.has(lowerName)) topLevelByName.set(lowerName, idStr);
      } else {
        const parentStr = String(sec.parentSection);
        subcollectionCounts.set(
          parentStr,
          (subcollectionCounts.get(parentStr) || 0) + 1,
        );
      }
      if (!anyByName.has(lowerName)) anyByName.set(lowerName, idStr);
    }

    const productCounts = new Map();
    for (const product of products) {
      let targetId = product.sectionId ? String(product.sectionId) : null;
      if (!targetId || !sectionsById.has(targetId)) {
        const lowerName = (product.section || "").trim().toLowerCase();
        targetId =
          topLevelByName.get(lowerName) || anyByName.get(lowerName) || null;
      }
      if (targetId) {
        productCounts.set(targetId, (productCounts.get(targetId) || 0) + 1);
      }
    }

    const sections = rawSections.map((sec) => {
      const idStr = String(sec._id);
      return {
        ...sec,
        slug: sec.slug || slugifySectionName(sec.name),
        parentSection: sec.parentSection ? String(sec.parentSection) : null,
        productCount: productCounts.get(idStr) || 0,
        subcollectionCount: subcollectionCounts.get(idStr) || 0,
      };
    });

    res.json({ success: true, sections });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

export {
  addSection,
  listSections,
  updateSection,
  moveSection,
  removeSection,
};
