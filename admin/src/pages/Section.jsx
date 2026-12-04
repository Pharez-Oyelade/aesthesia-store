import React, { useEffect, useMemo, useState } from "react";
import { assets } from "../assets/assets";
import axios from "axios";
import { toast } from "react-toastify";
import { useScrollLock } from "../hooks/useScrollLock";

const Section = ({ token }) => {
  const [bannerImage, setBannerImage] = useState(false);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [story, setStory] = useState("");
  const [bannerText, setBannerText] = useState("");
  const [parentSection, setParentSection] = useState("");

  const [sections, setSections] = useState([]);
  const [isAddSection, setIsAddSection] = useState(false);
  const [loading, setLoading] = useState(false);

  // Edit modal state
  const [editTarget, setEditTarget] = useState(null);
  const [editName, setEditName] = useState("");
  const [editTagline, setEditTagline] = useState("");
  const [editBannerText, setEditBannerText] = useState("");
  const [editStory, setEditStory] = useState("");
  const [editBannerFile, setEditBannerFile] = useState(null);
  const [removeExistingBanner, setRemoveExistingBanner] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Move modal state
  const [moveTarget, setMoveTarget] = useState(null);
  const [moveParentId, setMoveParentId] = useState("");
  const [isMoving, setIsMoving] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useScrollLock(Boolean(editTarget || moveTarget || deleteTarget));

  const backendUrl = import.meta.env.VITE_BACKEND_URL;

  const fetchSections = async () => {
    try {
      const response = await axios.get(backendUrl + "/api/section/list");
      if (response.data.success) {
        setSections(response.data.sections || []);
      } else {
        toast.error("Error fetching collections");
      }
    } catch (error) {
      console.log(error);
      toast.error(error.message);
    }
  };

  useEffect(() => {
    fetchSections();
  }, []);

  const { topLevelSections, childrenByParent, sectionsById } = useMemo(() => {
    const parents = [];
    const grouped = new Map();
    const byId = new Map();

    for (const sec of sections) {
      byId.set(String(sec._id), sec);
      if (!sec.parentSection) {
        parents.push(sec);
      } else {
        const pid = String(sec.parentSection);
        if (!grouped.has(pid)) grouped.set(pid, []);
        grouped.get(pid).push(sec);
      }
    }

    return {
      topLevelSections: parents,
      childrenByParent: grouped,
      sectionsById: byId,
    };
  }, [sections]);

  const resetCreateForm = () => {
    setName("");
    setTagline("");
    setStory("");
    setBannerText("");
    setParentSection("");
    setBannerImage(false);
  };

  const openCreateSubcollection = (parentId) => {
    resetCreateForm();
    setParentSection(parentId);
    setIsAddSection(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSectionSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    if (!name.trim()) {
      toast.error("Collection name is required");
      setLoading(false);
      return;
    }

    if (!parentSection && !bannerImage) {
      toast.error("Banner image is required for top-level collections");
      setLoading(false);
      return;
    }

    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("tagline", tagline);
      formData.append("story", story);
      formData.append("bannerText", bannerText);
      if (parentSection) {
        formData.append("parentSection", parentSection);
      }
      if (bannerImage) {
        formData.append("bannerImage", bannerImage);
      }

      const response = await axios.post(
        backendUrl + "/api/section/add-section",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            token,
          },
        },
      );

      if (response.data.success) {
        toast.success(response.data.message);
        resetCreateForm();
        setIsAddSection(false);
        await fetchSections();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Error adding collection");
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (section) => {
    setEditTarget(section);
    setEditName(section.name || "");
    setEditTagline(section.tagline || "");
    setEditBannerText(section.bannerText || "");
    setEditStory(section.story || "");
    setEditBannerFile(null);
    setRemoveExistingBanner(false);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editName.trim()) {
      toast.error("Collection name is required");
      return;
    }

    setIsSavingEdit(true);
    try {
      const formData = new FormData();
      formData.append("id", editTarget._id);
      formData.append("name", editName.trim());
      formData.append("tagline", editTagline);
      formData.append("bannerText", editBannerText);
      formData.append("story", editStory);
      if (editBannerFile) {
        formData.append("bannerImage", editBannerFile);
      }
      if (removeExistingBanner) {
        formData.append("removeBannerImage", "true");
      }

      const response = await axios.post(
        backendUrl + "/api/section/update",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            token,
          },
        },
      );

      if (response.data.success) {
        toast.success(response.data.message);
        setEditTarget(null);
        await fetchSections();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Error updating collection");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openMoveModal = (section) => {
    setMoveTarget(section);
    setMoveParentId(section.parentSection || "");
  };

  const handleMoveSubmit = async (e) => {
    e.preventDefault();
    if (!moveTarget) return;

    setIsMoving(true);
    try {
      const response = await axios.post(
        backendUrl + "/api/section/move",
        {
          id: moveTarget._id,
          targetParentId: moveParentId || null,
        },
        { headers: { token } },
      );

      if (response.data.success) {
        toast.success(response.data.message);
        setMoveTarget(null);
        await fetchSections();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Error moving collection");
    } finally {
      setIsMoving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const response = await axios.post(
        backendUrl + "/api/section/remove",
        { id: deleteTarget._id },
        { headers: { token } },
      );

      if (response.data.success) {
        toast.success(response.data.message);
        setDeleteTarget(null);
        await fetchSections();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Error deleting collection");
    } finally {
      setIsDeleting(false);
    }
  };

  const isCreatingSub = Boolean(parentSection);

  return (
    <div className="w-full max-w-6xl mx-auto py-2 sm:py-4">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
            Collections & Subcollections
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Organize collections, create subcollections inside them, or move existing collections.
          </p>
        </div>
        <button
          onClick={() => {
            if (isAddSection) {
              resetCreateForm();
            }
            setIsAddSection(!isAddSection);
          }}
          className="bg-red-700 hover:bg-red-800 text-white px-4 sm:px-6 py-2 rounded-full font-semibold shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer"
        >
          <span className="text-xl">{isAddSection ? "×" : "+"}</span>
          {isAddSection ? "Close" : "Add New"}
        </button>
      </div>

      {/* Add Section / Subcollection Form */}
      <div
        className={`transition-all duration-500 ease-in-out overflow-hidden ${
          isAddSection ? "max-h-[1400px] opacity-100 mb-10" : "max-h-0 opacity-0"
        }`}
      >
        <form
          onSubmit={handleSectionSubmit}
          className="bg-white shadow-xl rounded-2xl p-4 sm:p-8 border border-gray-100 max-w-3xl mx-auto"
        >
          <h3 className="text-xl font-bold text-gray-700 mb-6">
            {isCreatingSub ? "Create Subcollection" : "Create New Collection"}
          </h3>

          <div className="mb-6">
            <label className="mb-2 font-semibold text-gray-700 block">
              Parent Collection (Optional)
            </label>
            <select
              value={parentSection}
              onChange={(e) => setParentSection(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition bg-white"
            >
              <option value="">None (Top-Level Collection)</option>
              {topLevelSections.map((col) => (
                <option key={col._id} value={col._id}>
                  {col.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1.5">
              {isCreatingSub
                ? "This collection will live inside the selected parent collection (1 level max)."
                : "Leave as Top-Level, or choose an existing collection to nest this inside."}
            </p>
          </div>

          <div className="mb-6">
            <p className="mb-2 font-semibold text-gray-700">
              Banner Image{" "}
              {isCreatingSub ? (
                <span className="text-sm font-normal text-gray-500">
                  (Optional for subcollections — falls back to parent banner)
                </span>
              ) : (
                <span className="text-red-600">*</span>
              )}
            </p>
            <label
              htmlFor="bannerImage"
              className="block w-full h-56 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:bg-gray-50 transition relative overflow-hidden group"
            >
              <img
                className={`w-full h-full object-cover ${!bannerImage ? "p-12 opacity-50" : ""}`}
                src={
                  !bannerImage
                    ? assets.upload_area
                    : URL.createObjectURL(bannerImage)
                }
                onError={(e) => {
                  e.target.src = assets.banner_placeholder || assets.upload_area;
                }}
                alt="Banner Preview"
              />
              {!bannerImage && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400">
                  <p className="font-medium">Click to upload banner</p>
                </div>
              )}

              <input
                onChange={(e) => setBannerImage(e.target.files[0])}
                id="bannerImage"
                type="file"
                accept="image/*"
                hidden
              />
            </label>
            {bannerImage && (
              <button
                type="button"
                onClick={() => setBannerImage(false)}
                className="mt-2 text-xs text-red-600 hover:underline cursor-pointer"
              >
                Clear selected banner
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6">
            <div>
              <label className="mb-2 font-semibold text-gray-700 block">
                {isCreatingSub ? "Subcollection Name*" : "Collection Name*"}
              </label>
              <input
                type="text"
                placeholder={
                  isCreatingSub ? "e.g. Silk Dresses" : "e.g. Summer Essentials"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
                required
              />
            </div>

            <div>
              <label className="mb-2 font-semibold text-gray-700 block">
                Tagline
              </label>
              <input
                type="text"
                placeholder="e.g. Discover the warmth"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
              />
            </div>

            <div>
              <label className="mb-2 font-semibold text-gray-700 block">
                Banner Text
              </label>
              <input
                type="text"
                placeholder="Overlay text for the banner"
                value={bannerText}
                onChange={(e) => setBannerText(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
              />
            </div>

            <div>
              <label className="mb-2 font-semibold text-gray-700 block">
                Collection Story
              </label>
              <textarea
                placeholder="Tell the story behind this collection..."
                value={story}
                onChange={(e) => setStory(e.target.value)}
                rows="4"
                className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition resize-none"
              />
            </div>
          </div>

          <button
            className="w-full py-4 mt-8 bg-gradient-to-r from-red-700 to-red-600 hover:from-red-800 hover:to-red-700 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center cursor-pointer"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Creating..."
              : isCreatingSub
                ? "Create Subcollection"
                : "Create Collection"}
          </button>
        </form>
      </div>

      {/* Hierarchical Collections List */}
      <div className="flex flex-col gap-6">
        {topLevelSections.map((parent) => {
          const children = childrenByParent.get(String(parent._id)) || [];
          const hasChildren = children.length > 0;
          const parentBanner = parent.bannerImage?.[0]?.url;

          return (
            <div
              key={parent._id}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
            >
              {/* Parent Collection Header */}
              <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100">
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0">
                    {parentBanner ? (
                      <img
                        src={parentBanner}
                        alt={parent.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">
                        No Image
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-bold text-gray-900">
                        {parent.name}
                      </h3>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                        {parent.productCount || 0} direct product
                        {parent.productCount === 1 ? "" : "s"}
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700">
                        {children.length} subcollection
                        {children.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    {parent.tagline && (
                      <p className="text-sm text-gray-500 mt-1">
                        {parent.tagline}
                      </p>
                    )}
                  </div>
                </div>

                {/* Parent Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreateSubcollection(parent._id)}
                    className="px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    + Subcollection
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(parent)}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-semibold transition cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => openMoveModal(parent)}
                    disabled={hasChildren}
                    title={
                      hasChildren
                        ? "Move or remove subcollections before nesting this collection"
                        : "Move under another collection"
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(parent)}
                    className="px-3.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold transition cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Nested Subcollections Tray */}
              <div className="bg-gray-50/70 px-5 sm:px-6 py-4">
                {hasChildren ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {children.map((sub) => {
                      const subBanner = sub.bannerImage?.[0]?.url;
                      return (
                        <div
                          key={sub._id}
                          className="bg-white rounded-xl border border-gray-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-14 h-14 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 shrink-0 relative">
                              {subBanner || parentBanner ? (
                                <img
                                  src={subBanner || parentBanner}
                                  alt={sub.name}
                                  className={`w-full h-full object-cover ${!subBanner ? "opacity-60" : ""}`}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-400">
                                  No Img
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-gray-900 truncate">
                                  {sub.name}
                                </p>
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                  {sub.productCount || 0} item
                                  {sub.productCount === 1 ? "" : "s"}
                                </span>
                                {!subBanner && (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                    Inherits Banner
                                  </span>
                                )}
                              </div>
                              {sub.tagline && (
                                <p className="text-xs text-gray-500 truncate mt-0.5">
                                  {sub.tagline}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(sub)}
                              className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openMoveModal(sub)}
                              className="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                            >
                              Move
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(sub)}
                              className="px-2.5 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>No subcollections in {parent.name} yet.</span>
                    <button
                      type="button"
                      onClick={() => openCreateSubcollection(parent._id)}
                      className="text-red-700 font-semibold hover:underline cursor-pointer"
                    >
                      + Add one now
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {sections.length === 0 && !loading && (
        <div className="text-center py-20 text-gray-500">
          <p className="text-xl">No collections found.</p>
          <p className="mt-2">Click "Add New" to get started.</p>
        </div>
      )}

      {/* Edit Collection / Subcollection Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto overscroll-contain"
          style={{ backdropFilter: "blur(2px)" }}
        >
          <div className="bg-white rounded-2xl shadow-2xl p-5 sm:p-8 w-full max-w-xl relative my-auto max-h-[90vh] overflow-y-auto overscroll-contain">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="absolute top-3 right-4 text-gray-400 hover:text-red-600 text-2xl font-bold cursor-pointer"
            >
              &times;
            </button>
            <h3 className="text-xl font-bold text-gray-800 mb-1">
              Edit {editTarget.parentSection ? "Subcollection" : "Collection"}
            </h3>
            {editTarget.parentSection && (
              <p className="text-xs text-gray-500 mb-4">
                Inside:{" "}
                <span className="font-semibold">
                  {sectionsById.get(String(editTarget.parentSection))?.name ||
                    "Parent Collection"}
                </span>
              </p>
            )}

            <form onSubmit={handleEditSubmit} className="flex flex-col gap-4 mt-4">
              <div>
                <p className="mb-1.5 text-sm font-semibold text-gray-700">
                  Banner Image{" "}
                  {editTarget.parentSection && (
                    <span className="font-normal text-gray-500">
                      (Optional)
                    </span>
                  )}
                </p>
                <label
                  htmlFor="editBannerImage"
                  className="block w-full h-40 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:bg-gray-50 transition relative overflow-hidden"
                >
                  <img
                    className="w-full h-full object-cover"
                    src={
                      editBannerFile
                        ? URL.createObjectURL(editBannerFile)
                        : !removeExistingBanner &&
                            editTarget.bannerImage?.[0]?.url
                          ? editTarget.bannerImage[0].url
                          : assets.upload_area
                    }
                    alt="Edit banner preview"
                  />
                  <input
                    id="editBannerImage"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      setEditBannerFile(e.target.files[0] || null);
                      setRemoveExistingBanner(false);
                    }}
                    hidden
                  />
                </label>
                {editTarget.parentSection &&
                  (editTarget.bannerImage?.[0]?.url || editBannerFile) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditBannerFile(null);
                        setRemoveExistingBanner(true);
                      }}
                      className="mt-1.5 text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remove custom banner (use parent banner)
                    </button>
                  )}
              </div>

              <label className="text-sm font-semibold text-gray-700">
                Name*
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mt-1 font-normal"
                  required
                />
              </label>

              <label className="text-sm font-semibold text-gray-700">
                Tagline
                <input
                  type="text"
                  value={editTagline}
                  onChange={(e) => setEditTagline(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mt-1 font-normal"
                />
              </label>

              <label className="text-sm font-semibold text-gray-700">
                Banner Text
                <input
                  type="text"
                  value={editBannerText}
                  onChange={(e) => setEditBannerText(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mt-1 font-normal"
                />
              </label>

              <label className="text-sm font-semibold text-gray-700">
                Story
                <textarea
                  rows="3"
                  value={editStory}
                  onChange={(e) => setEditStory(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mt-1 font-normal resize-none"
                />
              </label>

              <div className="flex gap-3 mt-2">
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-1 py-2.5 bg-red-700 hover:bg-red-800 text-white font-bold rounded-lg transition cursor-pointer"
                >
                  {isSavingEdit ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="flex-1 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move Collection Modal */}
      {moveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overscroll-contain"
          style={{ backdropFilter: "blur(2px)" }}
        >
          <div className="bg-white rounded-2xl shadow-2xl p-5 sm:p-8 w-full max-w-md relative max-h-[90vh] overflow-y-auto overscroll-contain">
            <button
              type="button"
              onClick={() => setMoveTarget(null)}
              className="absolute top-3 right-4 text-gray-400 hover:text-red-600 text-2xl font-bold cursor-pointer"
            >
              &times;
            </button>
            <h3 className="text-xl font-bold text-gray-800 mb-2">
              Move "{moveTarget.name}"
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              {moveTarget.parentSection
                ? `Currently a subcollection under "${
                    sectionsById.get(String(moveTarget.parentSection))?.name ||
                    "Parent"
                  }".`
                : "Currently a top-level collection. Choose a parent collection below to turn it into a subcollection."}
            </p>

            {moveTarget.subcollectionCount > 0 && (
              <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                This collection already has {moveTarget.subcollectionCount}{" "}
                subcollection(s). Move or delete its subcollections before
                nesting it under another collection.
              </div>
            )}

            <form onSubmit={handleMoveSubmit} className="flex flex-col gap-4">
              <label className="text-sm font-semibold text-gray-700">
                Destination
                <select
                  value={moveParentId}
                  onChange={(e) => setMoveParentId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg mt-1.5 font-normal bg-white"
                >
                  <option value="">Top-Level Collection (No Parent)</option>
                  {topLevelSections
                    .filter((col) => String(col._id) !== String(moveTarget._id))
                    .map((col) => (
                      <option key={col._id} value={col._id}>
                        Inside: {col.name}
                      </option>
                    ))}
                </select>
              </label>

              <div className="flex gap-3 mt-2">
                <button
                  type="submit"
                  disabled={
                    isMoving ||
                    moveTarget.subcollectionCount > 0 ||
                    (moveParentId || "") === (moveTarget.parentSection || "")
                  }
                  className="flex-1 py-2.5 bg-red-700 hover:bg-red-800 text-white font-bold rounded-lg transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isMoving ? "Moving..." : "Move Collection"}
                </button>
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="flex-1 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overscroll-contain"
          style={{ backdropFilter: "blur(2px)" }}
        >
          <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 w-full max-w-sm max-h-[90vh] overflow-y-auto text-center">
            <h3 className="text-lg font-bold text-gray-800 mb-2">
              Delete "{deleteTarget.name}"?
            </h3>
            <p className="text-sm text-gray-600 mb-6">
              {deleteTarget.subcollectionCount > 0 ||
              deleteTarget.productCount > 0
                ? "Collections with existing subcollections or assigned products cannot be deleted until emptied."
                : "This will permanently remove the collection and its banner image."}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold transition cursor-pointer"
              >
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Section;
