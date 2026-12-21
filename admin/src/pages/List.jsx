import axios from "axios";
import React, { useEffect, useState } from "react";
import { backendUrl, currency } from "../App";
import { toast } from "react-toastify";
import { FaSearch } from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import ArrayInput from "../components/ArrayInput";
import CollectionSelect from "../components/CollectionSelect";
import SetPiecesEditor from "../components/SetPiecesEditor";
import MeasurementFieldsEditor from "../components/MeasurementFieldsEditor";
import {
  hydrateSetPieceForEditor,
  isSetPieceDetailed,
  serializeSetPiecesForApi,
  uploadPendingSetPieceImages,
  validateSetPiecesClient,
} from "../utils/setPieceUtils";
import {
  createDefaultMeasurementFields,
  serializeMeasurementFieldsForApi,
  validateMeasurementFieldsClient,
} from "../utils/measurementUtils";
import { slugifyProductName } from "../utils/slugUtils";
import { resolveSectionDisplay } from "../utils/sectionUtils";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import { assets } from "../assets/assets";
import {
  MAX_PRODUCT_IMAGES,
  createEmptyProductImages,
} from "../utils/productImageUtils";
import { useScrollLock } from "../hooks/useScrollLock";

const List = ({ token }) => {
  const [list, setList] = useState([]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editProduct, setEditProduct] = useState(null); // product being edited
  const [availableSections, setAvailableSections] = useState([]);
  const [releaseFilter, setReleaseFilter] = useState("all");
  const [editFields, setEditFields] = useState({
    name: "",
    slug: "",
    description: "",
    price: "",
    section: "",
    isSingleDrop: false,
    sizes: [],
    bestseller: false,
    onSale: false,
    salePrice: "",
    preorder: false,
    soldOut: false,
    extendedProductionTime: false,
    partPaymentEnabled: false,
    weight: "",
    fitLength: [],
    colors: [],
    sellPiecesSeparately: false,
    setPieces: [],
    customMeasurementsEnabled: true,
    measurementFields: [],
  });
  const [editImages, setEditImages] = useState(createEmptyProductImages);
  const [removedImageSlots, setRemovedImageSlots] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [bulkUpdatingPartPay, setBulkUpdatingPartPay] = useState(false);

  const handleBulkPartPayment = async (productIds, enabled) => {
    if (!Array.isArray(productIds) || productIds.length === 0) return;
    setBulkUpdatingPartPay(true);
    try {
      const response = await axios.post(
        backendUrl + "/api/product/bulk-part-payment",
        { productIds, partPaymentEnabled: enabled },
        { headers: { token } },
      );
      if (response.data.success) {
        toast.success(
          `${enabled ? "Enabled" : "Disabled"} part payment for ${response.data.matchedCount || productIds.length} product(s)`,
        );
        await fetchList();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setBulkUpdatingPartPay(false);
    }
  };

  const FEATURE_EDIT_PRODUCTS = true;

  useScrollLock(Boolean(editProduct) || Boolean(showConfirm && selectedProduct));

  const fetchList = async () => {
    try {
      const response = await axios.get(backendUrl + "/api/product/list");
      if (response.data.success) {
        setList(response.data.products.reverse());
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.message);
    }
  };

  const handleDeleteClick = (product) => {
    setSelectedProduct(product);
    setShowConfirm(true);
  };

  const confirmDelete = async () => {
    if (!selectedProduct) return;
    try {
      const response = await axios.post(
        backendUrl + "/api/product/remove",
        { id: selectedProduct._id },
        { headers: { token } },
      );

      if (response.data.success) {
        toast.success(response.data.message);
        await fetchList();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.message);
    }
    setShowConfirm(false);
    setSelectedProduct(null);
  };

  const cancelDelete = () => {
    setShowConfirm(false);
    setSelectedProduct(null);
  };

  const updateEditImage = (index, file) => {
    setEditImages((currentImages) =>
      currentImages.map((image, imageIndex) =>
        imageIndex === index ? file : image,
      ),
    );
    if (file) {
      setRemovedImageSlots((prev) => {
        if (!prev.has(index)) return prev;
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  };

  const removeEditImage = (index) => {
    setEditImages((currentImages) =>
      currentImages.map((image, imageIndex) =>
        imageIndex === index ? null : image,
      ),
    );
    if (editProduct?.image?.[index]?.url) {
      setRemovedImageSlots((prev) => {
        const next = new Set(prev);
        next.add(index);
        return next;
      });
    }
  };

  const hasEditImageAtSlot = (index) =>
    Boolean(
      editImages[index] ||
        (!removedImageSlots.has(index) && editProduct?.image?.[index]?.url),
    );

  const getEditImagePreview = (index) => {
    const replacementImage = editImages[index];
    const existingImageUrl = removedImageSlots.has(index)
      ? null
      : editProduct?.image?.[index]?.url;

    if (replacementImage) {
      return URL.createObjectURL(replacementImage);
    }

    return existingImageUrl
      ? getOptimizedUrl(existingImageUrl, 180)
      : assets.upload_area;
  };

  const fetchSections = async () => {
    try {
      const response = await axios.get(backendUrl + "/api/section/list");
      if (response.data.success) {
        setAvailableSections(response.data.sections || []);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    fetchList();
    fetchSections();
  }, []);

  // Filtered list based on release type & search
  const filteredList = list.filter((item) => {
    const isDrop = Boolean(item.isSingleDrop || !item.section);
    if (releaseFilter === "single-drop" && !isDrop) return false;
    if (releaseFilter === "collection" && isDrop) return false;
    if (releaseFilter === "part-payment" && !item.partPaymentEnabled) return false;

    const q = search.toLowerCase().trim();
    if (!q) return true;
    const { label, parentDoc } = resolveSectionDisplay(item, availableSections);
    return (
      (item.name || "").toLowerCase().includes(q) ||
      (item.section || "").toLowerCase().includes(q) ||
      label.toLowerCase().includes(q) ||
      (parentDoc?.name || "").toLowerCase().includes(q) ||
      (isDrop &&
        ("single drop".includes(q) ||
          "single-drop".includes(q) ||
          "standalone".includes(q)))
    );
  });

  return (
    <>
      <div className="bg-white shadow-xl rounded-2xl p-4 sm:p-8 border border-gray-100 max-w-6xl mx-auto w-full">
        <div className="flex items-center justify-between">
          <p className="mb-4 text-2xl font-bold text-red-700">
            All Products List
          </p>
          <button
            onClick={() => setShowSearch(!showSearch)}
            className="bg-red-700 hover:bg-red-800 transition text-white px-6 py-2 rounded-full text-base font-semibold shadow"
          >
            {showSearch ? <IoClose /> : <FaSearch />}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "All" },
              { id: "collection", label: "Collections" },
              { id: "single-drop", label: "Single Drops" },
              { id: "part-payment", label: "Part Pay / Pickup" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReleaseFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-semibold transition cursor-pointer ${
                  releaseFilter === tab.id
                    ? "bg-red-700 text-white shadow-sm"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredList.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={bulkUpdatingPartPay}
                onClick={() =>
                  handleBulkPartPayment(
                    filteredList.map((p) => p._id),
                    true,
                  )
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200 disabled:opacity-50 transition cursor-pointer"
              >
                Enable Part Pay ({filteredList.length})
              </button>
              <button
                type="button"
                disabled={bulkUpdatingPartPay}
                onClick={() =>
                  handleBulkPartPayment(
                    filteredList.map((p) => p._id),
                    false,
                  )
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50 transition cursor-pointer"
              >
                Disable Part Pay ({filteredList.length})
              </button>
            </div>
          )}
        </div>

        {showSearch && (
          <input
            type="text"
            placeholder="Search by name, collection, or 'single drop'..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-4 px-4 py-2 border rounded-lg w-full focus:ring-2 focus:ring-red-200 outline-none transition"
          />
        )}
        <div className="flex flex-col gap-2">
          <div className="hidden md:grid grid-cols-[1fr_3fr_1fr_1fr_1fr] items-center py-2 px-4 border-b border-gray-200 bg-gray-50 text-base font-semibold text-gray-700 rounded-t-xl">
            <b>Image</b>
            <b>Name</b>
            <b>Collection</b>
            <b>Price</b>
            <b className="text-center">Action</b>
          </div>
          {filteredList.map((item, index) => (
            <div
              className="grid grid-cols-[1fr] md:grid-cols-[1fr_3fr_1fr_1fr_1fr] items-center gap-2 py-3 px-4 border-b border-gray-100 text-base bg-white hover:bg-gray-50 transition rounded-xl border-2"
              key={item._id || index}
            >
              <img
                className="w-14 h-14 object-cover rounded-lg border"
                src={getOptimizedUrl(item.image[0]?.url, 100)}
                alt=""
              />
              <div className="flex flex-col gap-1">
                <p className="font-medium">{item.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  {item.sellPiecesSeparately &&
                    Array.isArray(item.setPieces) &&
                    item.setPieces.length > 0 && (
                      <span className="inline-block w-fit px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-100 text-purple-800">
                        Set + {item.setPieces.length} piece
                        {item.setPieces.length === 1 ? "" : "s"}
                        {item.setPieces.some(isSetPieceDetailed)
                          ? " · Detailed"
                          : ""}
                      </span>
                    )}
                  {item.extendedProductionTime && (
                    <span className="inline-block w-fit px-2 py-0.5 text-[11px] font-semibold rounded-full bg-red-100 text-red-800 border border-red-200">
                      15-Day Production
                    </span>
                  )}
                  {item.partPaymentEnabled && (
                    <span className="inline-block w-fit px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                      50% Part Pay / Pickup
                    </span>
                  )}
                </div>
              </div>
              <div>
                {item.isSingleDrop || !item.section ? (
                  <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                    Single Drop
                  </span>
                ) : (() => {
                  const { parentDoc, sectionDoc, isSubcollection } =
                    resolveSectionDisplay(item, availableSections);
                  return isSubcollection && parentDoc ? (
                    <div className="flex flex-col">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                        {parentDoc.name}
                      </span>
                      <span className="text-sm font-medium text-gray-800">
                        {sectionDoc?.name || item.section}
                      </span>
                    </div>
                  ) : (
                    <p>{sectionDoc?.name || item.section}</p>
                  );
                })()}
              </div>
              <p className="flex items-center gap-1 font-semibold text-red-700">
                {currency}
                {item.price}
              </p>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => handleDeleteClick(item)}
                  className="text-center text-lg bg-red-100 text-red-700 rounded-full px-4 py-1 font-bold hover:bg-red-200 transition"
                >
                  X
                </button>
                {FEATURE_EDIT_PRODUCTS && (
                  <button
                    onClick={() => {
                      const { sectionDoc } = resolveSectionDisplay(
                        item,
                        availableSections,
                      );
                      setEditProduct(item);
                      setEditImages(createEmptyProductImages());
                      setRemovedImageSlots(new Set());
                      setEditFields({
                        name: item.name || "",
                        slug: item.slug || "",
                        description: item.description || "",
                        specificDetails: item.specificDetails || "",
                        price: item.price || "",
                        section:
                          item.sectionId ||
                          sectionDoc?._id ||
                          item.section ||
                          "",
                        isSingleDrop: Boolean(item.isSingleDrop || !item.section),
                        weight: item.weight || "",
                        // store colors as array
                        colors: item.colors || [],
                        sizes: item.sizes || [],
                        // fitLength: item.length || [],
                        fitLength: item.fitLength || [],
                        bestseller: item.bestseller || false,
                        preorder: item.preorder || false,
                        soldOut: item.soldOut || false,
                        extendedProductionTime: Boolean(
                          item.extendedProductionTime,
                        ),
                        partPaymentEnabled: Boolean(item.partPaymentEnabled),
                        onSale: item.onSale || false,
                        salePrice:
                          item.salePrice !== undefined &&
                          item.salePrice !== null
                            ? item.salePrice
                            : "",
                        sellPiecesSeparately: Boolean(item.sellPiecesSeparately),
                        setPieces: Array.isArray(item.setPieces)
                          ? item.setPieces.map(hydrateSetPieceForEditor)
                          : [],
                        customMeasurementsEnabled:
                          item.customMeasurementsEnabled !== false,
                        measurementFields:
                          Array.isArray(item.measurementFields) &&
                          item.measurementFields.length > 0
                            ? item.measurementFields.map((f) => ({
                                name: f.name || "",
                                label: f.label || "",
                                placeholder: f.placeholder || "",
                              }))
                            : item.customMeasurementsEnabled === false
                              ? []
                              : createDefaultMeasurementFields(),
                      });
                    }}
                    className="bg-blue-100 text-blue-700 rounded-full px-4 py-1 font-bold hover:bg-blue-200"
                  >
                    Edit
                  </button>
                )}
                {FEATURE_EDIT_PRODUCTS && (
                  <button
                    type="button"
                    disabled={bulkUpdatingPartPay}
                    onClick={() =>
                      handleBulkPartPayment(
                        [item._id],
                        !item.partPaymentEnabled,
                      )
                    }
                    className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      item.partPaymentEnabled
                        ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {item.partPaymentEnabled ? "Part Pay: ON" : "Part Pay: OFF"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ........... EDIT PRODUCTS MODAL .............. */}
      {editProduct && (
        <div
          className="fixed inset-0 z-100 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto overscroll-contain"
          style={{ backdropFilter: "blur(2px)" }}
        >
          <div className="bg-white rounded-2xl shadow-2xl p-5 sm:p-8 w-full max-w-2xl relative my-auto max-h-[90vh] overflow-y-auto overscroll-contain">
            <button
              className="absolute top-3 right-3 text-gray-400 hover:text-red-600 text-2xl font-bold"
              onClick={() => setEditProduct(null)}
              aria-label="Close"
            >
              &times;
            </button>
            <h2 className="text-xl font-bold mb-4">Edit Product</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const hasRemainingProductImage = Array.from(
                  { length: MAX_PRODUCT_IMAGES },
                  (_, idx) => hasEditImageAtSlot(idx),
                ).some(Boolean);
                if (!hasRemainingProductImage) {
                  toast.error("At least one product image is required");
                  return;
                }
                if (!editFields.isSingleDrop && !String(editFields.section || "").trim()) {
                  toast.error("Please select a collection or mark as a Single Drop");
                  return;
                }
                const setPiecesError = validateSetPiecesClient(
                  editFields.setPieces,
                  editFields.sellPiecesSeparately,
                );
                if (setPiecesError) {
                  toast.error(setPiecesError);
                  return;
                }
                const measurementFieldsError = validateMeasurementFieldsClient(
                  editFields.measurementFields,
                  editFields.customMeasurementsEnabled,
                );
                if (measurementFieldsError) {
                  toast.error(measurementFieldsError);
                  return;
                }
                setIsSaving(true);
                try {
                  const formData = new FormData();

                  formData.append("id", editProduct._id);
                  formData.append("name", editFields.name || "");
                  if (
                    editFields.slug !== (editProduct.slug || "") ||
                    !editProduct.slug
                  ) {
                    formData.append("slug", (editFields.slug || "").trim());
                  }
                  formData.append("description", editFields.description || "");
                  formData.append(
                    "specificDetails",
                    editFields.specificDetails || "",
                  );
                  formData.append("price", editFields.price || "");
                  formData.append("isSingleDrop", editFields.isSingleDrop);
                  formData.append(
                    "section",
                    editFields.isSingleDrop ? "" : editFields.section || "",
                  );
                  formData.append("weight", editFields.weight || "0");
                  formData.append("bestseller", editFields.bestseller);
                  formData.append("preorder", editFields.preorder);
                  formData.append("soldOut", editFields.soldOut);
                  formData.append(
                    "extendedProductionTime",
                    Boolean(editFields.extendedProductionTime),
                  );
                  formData.append(
                    "partPaymentEnabled",
                    Boolean(editFields.partPaymentEnabled),
                  );
                  formData.append("onSale", editFields.onSale);
                  formData.append("salePrice", editFields.salePrice || "0");
                  formData.append("sizes", JSON.stringify(editFields.sizes));
                  formData.append("colors", JSON.stringify(editFields.colors));
                  formData.append(
                    "fitLength",
                    JSON.stringify(editFields.fitLength),
                  );
                  let uploadedSetPieces = editFields.setPieces;
                  if (
                    Array.isArray(editFields.setPieces) &&
                    editFields.setPieces.length > 0
                  ) {
                    uploadedSetPieces = await uploadPendingSetPieceImages(
                      editFields.setPieces,
                      {
                        backendUrl,
                        token,
                        axiosInstance: axios,
                      },
                    );
                    setEditFields((f) => ({
                      ...f,
                      setPieces: uploadedSetPieces,
                    }));
                  }

                  formData.append(
                    "sellPiecesSeparately",
                    editFields.sellPiecesSeparately,
                  );
                  formData.append(
                    "setPieces",
                    JSON.stringify(
                      serializeSetPiecesForApi(uploadedSetPieces),
                    ),
                  );
                  formData.append(
                    "customMeasurementsEnabled",
                    editFields.customMeasurementsEnabled,
                  );
                  formData.append(
                    "measurementFields",
                    JSON.stringify(
                      serializeMeasurementFieldsForApi(
                        editFields.measurementFields,
                      ),
                    ),
                  );

                  if (removedImageSlots.size > 0) {
                    formData.append(
                      "removedImageIndices",
                      JSON.stringify([...removedImageSlots]),
                    );
                  }

                  editImages.forEach((image, index) => {
                    if (image) {
                      formData.append(`image${index + 1}`, image);
                    }
                  });

                  const response = await axios.post(
                    backendUrl + "/api/product/update",
                    formData,
                    {
                      headers: {
                        "Content-Type": "multipart/form-data",
                        token,
                      },
                    },
                  );
                  if (response.data.success) {
                    toast.success("Product updated successfully");
                    setIsSaving(false);
                    setEditProduct(null);
                    setEditImages(createEmptyProductImages());
                    setRemovedImageSlots(new Set());
                    await fetchList();
                  } else {
                    toast.error(response.data.message);
                    setIsSaving(false);
                  }
                } catch (error) {
                  toast.error(error.message);
                  setIsSaving(false);
                }
              }}
              className="flex flex-col gap-4"
            >
              <div>
                <p className="mb-2 font-semibold text-gray-700">
                  Product Images
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Array.from({ length: MAX_PRODUCT_IMAGES }, (_, index) => {
                    const hasImage = hasEditImageAtSlot(index);
                    return (
                      <div key={index} className="relative w-24 h-24">
                        <label
                          htmlFor={`edit-image${index + 1}`}
                          className="block w-full h-full"
                        >
                          <img
                            className="w-full h-full object-cover rounded-xl border-2 border-gray-200 cursor-pointer"
                            src={getEditImagePreview(index)}
                            alt={`Product image ${index + 1}`}
                          />
                          <input
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) updateEditImage(index, file);
                              e.target.value = "";
                            }}
                            type="file"
                            id={`edit-image${index + 1}`}
                            accept="image/*"
                            hidden
                          />
                        </label>
                        {hasImage && (
                          <button
                            type="button"
                            onClick={() => removeEditImage(index)}
                            aria-label={`Remove product image ${index + 1}`}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold flex items-center justify-center hover:bg-red-600 transition cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Example fields */}
              <label className="font-medium">
                Name
                <input
                  className="w-full px-3 py-2 border rounded-lg mt-1"
                  value={editFields.name || ""}
                  onChange={(e) =>
                    setEditFields((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </label>

              <label className="font-medium">
                URL Slug
                <input
                  className="w-full px-3 py-2 border rounded-lg mt-1 text-sm font-mono"
                  value={editFields.slug || ""}
                  placeholder={
                    slugifyProductName(editFields.name) ||
                    "auto-generated-from-name"
                  }
                  onChange={(e) =>
                    setEditFields((f) => ({ ...f, slug: e.target.value }))
                  }
                />
                <span className="block text-xs font-normal text-gray-500 mt-1">
                  Preview: /product/
                  {slugifyProductName(editFields.slug || editFields.name) ||
                    "product"}{" "}
                  · Keep unchanged to preserve existing shared links.
                </span>
              </label>

              <div className="flex flex-col gap-2">
                <span className="font-medium">Release Type</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditFields((f) => ({ ...f, isSingleDrop: false }))
                    }
                    className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold transition cursor-pointer ${
                      !editFields.isSingleDrop
                        ? "bg-red-50 border-red-600 text-red-700"
                        : "bg-gray-50 border-gray-200 text-gray-700"
                    }`}
                  >
                    Collection
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditFields((f) => ({
                        ...f,
                        isSingleDrop: true,
                        section: "",
                      }))
                    }
                    className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold transition cursor-pointer ${
                      editFields.isSingleDrop
                        ? "bg-amber-50 border-amber-600 text-amber-800"
                        : "bg-gray-50 border-gray-200 text-gray-700"
                    }`}
                  >
                    Single Drop
                  </button>
                </div>
                {!editFields.isSingleDrop && (
                  <label className="font-medium mt-1">
                    Collection
                    <CollectionSelect
                      sections={availableSections}
                      value={editFields.section || ""}
                      onChange={(val) =>
                        setEditFields((f) => ({ ...f, section: val }))
                      }
                      placeholder="Select a collection"
                      className="w-full px-3 py-2 border rounded-lg mt-1 font-normal"
                    />
                  </label>
                )}
              </div>
              <div className="flex gap-2">
                <label className="font-medium">
                  Price
                  <input
                    type="number"
                    className="w-full px-3 py-2 border rounded-lg mt-1"
                    value={editFields.price || ""}
                    min="0"
                    onChange={(e) =>
                      setEditFields((f) => ({ ...f, price: e.target.value }))
                    }
                  />
                </label>
                <label className="font-medium">
                  Weight(grams)
                  <input
                    type="number"
                    className="w-full px-3 py-2 border rounded-lg mt-1"
                    value={editFields.weight || ""}
                    min="0"
                    onChange={(e) =>
                      setEditFields((f) => ({ ...f, weight: e.target.value }))
                    }
                  />
                </label>
              </div>
              {/* <label className="font-medium">
                Price
                <input
                  type="number"
                  className="w-full px-3 py-2 border rounded-lg mt-1"
                  value={editFields.price || ""}
                  min="0"
                  onChange={(e) =>
                    setEditFields((f) => ({ ...f, price: e.target.value }))
                  }
                />
              </label> */}
              <label className="font-medium">
                Description
                <textarea
                  className="w-full px-3 py-2 border rounded-lg mt-1"
                  value={editFields.description || ""}
                  onChange={(e) =>
                    setEditFields((f) => ({
                      ...f,
                      description: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="font-medium">
                Specific Details
                <textarea
                  className="w-full px-3 py-2 border rounded-lg mt-1"
                  value={editFields.specificDetails || ""}
                  onChange={(e) =>
                    setEditFields((f) => ({
                      ...f,
                      specificDetails: e.target.value,
                    }))
                  }
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-medium">Sizes</span>
                <ArrayInput
                  value={editFields.sizes}
                  onChange={(newSizes) =>
                    setEditFields((f) => ({ ...f, sizes: newSizes }))
                  }
                  placeholder="Type size (e.g. 18) and press Enter"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium">Fit Length</span>
                <ArrayInput
                  value={editFields.fitLength}
                  onChange={(newLength) =>
                    setEditFields((f) => ({ ...f, fitLength: newLength }))
                  }
                  placeholder="Type length (e.g. Petite) and press Enter"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-medium">Colors</span>
                <ArrayInput
                  value={editFields.colors}
                  onChange={(newColors) =>
                    setEditFields((f) => ({ ...f, colors: newColors }))
                  }
                  placeholder="Type color (e.g. Red) and press Enter"
                />
              </div>

              <SetPiecesEditor
                enabled={editFields.sellPiecesSeparately}
                onToggle={(checked) =>
                  setEditFields((f) => ({ ...f, sellPiecesSeparately: checked }))
                }
                pieces={editFields.setPieces}
                onChange={(nextPieces) =>
                  setEditFields((f) => ({ ...f, setPieces: nextPieces }))
                }
                showSalePrice={editFields.onSale}
                idPrefix="edit-set-pieces"
              />

              <MeasurementFieldsEditor
                enabled={editFields.customMeasurementsEnabled}
                onToggle={(checked) =>
                  setEditFields((f) => ({
                    ...f,
                    customMeasurementsEnabled: checked,
                  }))
                }
                fields={editFields.measurementFields}
                onChange={(nextFields) =>
                  setEditFields((f) => ({ ...f, measurementFields: nextFields }))
                }
                idPrefix="edit-measurement-fields"
              />

              <div className="grid grid-cols-2">
                <label className="font-medium">
                  Bestseller
                  <input
                    type="checkbox"
                    className="ml-2 accent-red-600"
                    checked={editFields.bestseller}
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        bestseller: e.target.checked,
                      }))
                    }
                  />
                </label>
                <label className="font-medium">
                  Preorder
                  <input
                    type="checkbox"
                    className="ml-2 accent-red-600"
                    checked={editFields.preorder}
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        preorder: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label htmlFor="" className="font-medium">
                  Sold Out
                  <input
                    type="checkbox"
                    className="ml-2 accent-red-600"
                    checked={editFields.soldOut}
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        soldOut: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="font-medium text-red-900">
                  15-Day Production
                  <input
                    type="checkbox"
                    className="ml-2 accent-red-600"
                    checked={Boolean(editFields.extendedProductionTime)}
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        extendedProductionTime: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="font-medium text-amber-900">
                  Part Pay / Pickup
                  <input
                    type="checkbox"
                    className="ml-2 accent-amber-600"
                    checked={Boolean(editFields.partPaymentEnabled)}
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        partPaymentEnabled: e.target.checked,
                      }))
                    }
                  />
                </label>
              </div>

              <label className="font-medium">
                On Sale
                <input
                  type="checkbox"
                  className="ml-2 accent-red-600"
                  checked={editFields.onSale}
                  onChange={(e) =>
                    setEditFields((f) => ({ ...f, onSale: e.target.checked }))
                  }
                />
              </label>
              {editFields.onSale && (
                <label className="font-medium">
                  Sale Price
                  <input
                    type="number"
                    className="w-full px-3 py-2 border rounded-lg mt-1"
                    value={
                      editFields.salePrice !== undefined &&
                      editFields.salePrice !== null
                        ? editFields.salePrice
                        : ""
                    }
                    onChange={(e) =>
                      setEditFields((f) => ({
                        ...f,
                        salePrice: e.target.value,
                      }))
                    }
                    placeholder="Sale Price"
                    min={0}
                  />
                </label>
              )}

              {/* more fields?*/}
              <div className="flex gap-2 mt-4">
                <button
                  type="submit"
                  className="flex-1 bg-red-700 hover:bg-red-800 text-white font-bold py-2 rounded-lg transition"
                  disabled={isSaving}
                >
                  {isSaving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold py-2 rounded-lg transition"
                  onClick={() => setEditProduct(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirm && selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overscroll-contain"
          style={{ backdropFilter: "blur(2px)" }}
        >
          <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 w-full max-w-sm max-h-[90vh] overflow-y-auto flex flex-col items-center">
            <img
              src={selectedProduct.image[0]?.url}
              alt={selectedProduct.name}
              className="w-20 h-20 object-cover rounded-xl mb-4 border"
            />
            <p className="text-lg font-semibold text-gray-800 mb-2">
              Remove{" "}
              <span className="text-red-700">{selectedProduct.name}</span>?
            </p>
            <p className="text-gray-600 mb-6 text-center">
              Are you sure you want to delete this product? This action cannot
              be undone.
            </p>
            <div className="flex gap-4 w-full">
              <button
                onClick={confirmDelete}
                className="flex-1 py-2 rounded-lg bg-red-700 text-white font-bold hover:bg-red-800 transition"
              >
                Yes, Remove
              </button>
              <button
                onClick={cancelDelete}
                className="flex-1 py-2 rounded-lg bg-gray-200 text-gray-700 font-semibold hover:bg-gray-300 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default List;
