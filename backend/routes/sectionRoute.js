import express from "express";
import {
  addSection,
  listSections,
  moveSection,
  removeSection,
  updateSection,
} from "../controllers/sectionController.js";
import upload from "../middleware/multer.js";
import adminAuth from "../middleware/adminAuth.js";

const sectionRouter = express.Router();

// Route for listing all sections
sectionRouter.get("/list", listSections);

// Route for adding a new section or subcollection
sectionRouter.post(
  "/add-section",
  adminAuth,
  upload.fields([{ name: "bannerImage", maxCount: 1 }]),
  addSection
);

// Route for updating an existing section or subcollection
sectionRouter.post(
  "/update",
  adminAuth,
  upload.fields([{ name: "bannerImage", maxCount: 1 }]),
  updateSection
);

// Route for moving a collection under a parent or promoting to top-level
sectionRouter.post("/move", adminAuth, moveSection);

// Route for removing a collection or subcollection
sectionRouter.post("/remove", adminAuth, removeSection);

export default sectionRouter;
