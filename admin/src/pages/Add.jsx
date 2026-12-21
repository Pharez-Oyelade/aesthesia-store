import React, { useState, useEffect } from "react";
import { assets } from "../assets/assets";
import axios from "axios";
import { toast } from "react-toastify";
import CollectionSelect from "../components/CollectionSelect";
import SetPiecesEditor from "../components/SetPiecesEditor";
import MeasurementFieldsEditor from "../components/MeasurementFieldsEditor";
import {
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
import { createEmptyProductImages } from "../utils/productImageUtils";

const Add = ({ token }) => {
  const [images, setImages] = useState(createEmptyProductImages);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [story, setStory] = useState("");
  const [specificDetails, setSpecificDetails] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [section, setSection] = useState("");
  const [isSingleDrop, setIsSingleDrop] = useState(false);
  const [bestseller, setBestseller] = useState(false);
  const [preorder, setPreorder] = useState(false);
  const [extendedProductionTime, setExtendedProductionTime] = useState(false);
  const [partPaymentEnabled, setPartPaymentEnabled] = useState(false);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [newColor, setNewColor] = useState("");
  const [weight, setWeight] = useState("");
  const [sellPiecesSeparately, setSellPiecesSeparately] = useState(false);
  const [setPieces, setSetPieces] = useState([]);
  const [customMeasurementsEnabled, setCustomMeasurementsEnabled] =
    useState(true);
  const [measurementFields, setMeasurementFields] = useState(
    createDefaultMeasurementFields,
  );

  const [loading, setLoading] = useState(false);

  const [availableSections, setAvailableSections] = useState([]);

  const backendUrl = import.meta.env.VITE_BACKEND_URL;

  const fetchSections = async () => {
    try {
      const response = await axios.get(backendUrl + "/api/section/list");
      if (response.data.success) {
        setAvailableSections(response.data.sections);
      } else {
        toast.error("Error fetching sections");
      }
    } catch (error) {
      console.log(error);
      toast.error("Error fetching sections");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    // Validation for price and image1
    if (!price || isNaN(price) || Number(price) <= 0) {
      toast.error("Please enter a valid price greater than 0");
      setLoading(false);
      return;
    }
    if (!images.some(Boolean)) {
      toast.error("Please upload at least one product image");
      setLoading(false);
      return;
    }
    if (!isSingleDrop && !section) {
      toast.error("Please select a collection or mark as a Single Drop");
      setLoading(false);
      return;
    }

    const setPiecesError = validateSetPiecesClient(
      setPieces,
      sellPiecesSeparately,
    );
    if (setPiecesError) {
      toast.error(setPiecesError);
      setLoading(false);
      return;
    }

    const measurementFieldsError = validateMeasurementFieldsClient(
      measurementFields,
      customMeasurementsEnabled,
    );
    if (measurementFieldsError) {
      toast.error(measurementFieldsError);
      setLoading(false);
      return;
    }

    try {
      const formData = new FormData();

      formData.append("name", name);
      if (slug.trim()) {
        formData.append("slug", slug.trim());
      }
      formData.append("tagline", tagline);
      formData.append("story", story);
      formData.append("specificDetails", specificDetails);
      formData.append("description", description);
      formData.append("price", price);
      formData.append("isSingleDrop", isSingleDrop);
      formData.append("section", isSingleDrop ? "" : section);
      formData.append("bestseller", bestseller);
      formData.append("preorder", preorder);
      formData.append("extendedProductionTime", extendedProductionTime);
      formData.append("partPaymentEnabled", partPaymentEnabled);
      formData.append("sizes", JSON.stringify(sizes.length > 0 ? sizes : []));
      formData.append(
        "colors",
        JSON.stringify(colors.length > 0 ? colors : []),
      );
      formData.append("weight", weight || "0");
      let uploadedSetPieces = setPieces;
      if (sellPiecesSeparately && setPieces.length > 0) {
        uploadedSetPieces = await uploadPendingSetPieceImages(setPieces, {
          backendUrl,
          token,
          axiosInstance: axios,
        });
        setSetPieces(uploadedSetPieces);
      }

      formData.append("sellPiecesSeparately", sellPiecesSeparately);
      formData.append(
        "setPieces",
        JSON.stringify(
          sellPiecesSeparately ? serializeSetPiecesForApi(uploadedSetPieces) : [],
        ),
      );
      formData.append("customMeasurementsEnabled", customMeasurementsEnabled);
      formData.append(
        "measurementFields",
        JSON.stringify(
          customMeasurementsEnabled
            ? serializeMeasurementFieldsForApi(measurementFields)
            : [],
        ),
      );

      images.forEach((image, index) => {
        if (image) {
          formData.append(`image${index + 1}`, image);
        }
      });

      const response = await axios.post(
        backendUrl + "/api/product/add",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            token,
          },
        },
      );

      if (response.data.success) {
        toast.success("Product added successfully");
        setName("");
        setSlug("");
        setTagline("");
        setSpecificDetails("");
        setStory("");
        setDescription("");
        setPrice("");
        setSection("");
        setIsSingleDrop(false);
        setBestseller(false);
        setPreorder(false);
        setExtendedProductionTime(false);
        setPartPaymentEnabled(false);
        setSizes([]);
        setColors([]);
        setNewColor("");
        setWeight("");
        setSellPiecesSeparately(false);
        setSetPieces([]);
        setCustomMeasurementsEnabled(true);
        setMeasurementFields(createDefaultMeasurementFields());
        setImages(createEmptyProductImages());
        setLoading(false);
      } else {
        toast.error(response.data.message);
        setLoading(false);
      }
    } catch (error) {
      toast.error(error.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSections();
  }, []);

  const updateImage = (index, file) => {
    setImages((currentImages) =>
      currentImages.map((image, imageIndex) =>
        imageIndex === index ? file : image,
      ),
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white shadow-xl rounded-2xl p-4 sm:p-8 w-full max-w-3xl mx-auto flex flex-col gap-6 border border-gray-100"
    >
      <div>
        <p className="mb-2 font-semibold text-gray-700">Upload Image</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {images.map((image, index) => (
            <div key={index} className="relative w-24 sm:w-32 h-24 sm:h-32">
              <label htmlFor={`image${index + 1}`} className="block w-full h-full">
                <img
                  className="w-full h-full object-cover rounded-xl border-2 border-gray-200 cursor-pointer"
                  src={!image ? assets.upload_area : URL.createObjectURL(image)}
                  alt={`Product upload ${index + 1}`}
                />
                <input
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) updateImage(index, file);
                    e.target.value = "";
                  }}
                  type="file"
                  id={`image${index + 1}`}
                  accept="image/*"
                  hidden
                />
              </label>
              {image && (
                <button
                  type="button"
                  onClick={() => updateImage(index, null)}
                  aria-label={`Remove product image ${index + 1}`}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold flex items-center justify-center hover:bg-red-600 transition cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product name*
        </label>
        <input
          onChange={(e) => setName(e.target.value)}
          value={name}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          type="text"
          placeholder="Enter product name here"
          required
        />
      </div>
      <div>
        <label className="mb-1.5 font-semibold text-gray-700 block">
          URL Slug (Optional)
        </label>
        <input
          onChange={(e) => setSlug(e.target.value)}
          value={slug}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition text-sm"
          type="text"
          placeholder={slugifyProductName(name) || "auto-generated-from-name"}
        />
        <p className="text-xs text-gray-500 mt-1">
          Preview: <span className="font-mono text-gray-700">/product/{slugifyProductName(slug || name) || "product"}</span>
        </p>
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product tagline
        </label>
        <input
          onChange={(e) => setTagline(e.target.value)}
          value={tagline}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          type="text"
          placeholder="Enter product tagline"
        />
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product description*
        </label>
        <textarea
          onChange={(e) => setDescription(e.target.value)}
          value={description}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          placeholder="Describe your product here"
          required
        />
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Specific Details
        </label>
        <textarea
          onChange={(e) => setSpecificDetails(e.target.value)}
          value={specificDetails}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          placeholder="Specific Details"
        />
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product story
        </label>
        <textarea
          onChange={(e) => setStory(e.target.value)}
          value={story}
          className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          placeholder="Product Story"
        />
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Release Type
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setIsSingleDrop(false)}
            className={`px-4 py-2.5 rounded-lg border-2 font-semibold text-sm transition text-left cursor-pointer ${
              !isSingleDrop
                ? "bg-red-50 border-red-600 text-red-700"
                : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100"
            }`}
          >
            Collection Product
            <span className="block text-xs font-normal text-gray-500 mt-0.5">
              Assign this piece to an existing collection
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSingleDrop(true);
              setSection("");
            }}
            className={`px-4 py-2.5 rounded-lg border-2 font-semibold text-sm transition text-left cursor-pointer ${
              isSingleDrop
                ? "bg-amber-50 border-amber-600 text-amber-800"
                : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100"
            }`}
          >
            Single Drop (Standalone)
            <span className="block text-xs font-normal text-gray-500 mt-0.5">
              Publish directly without a parent collection
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <label className="mb-2 font-semibold text-gray-700 block">
            Collection{!isSingleDrop && "*"}
          </label>
          <CollectionSelect
            sections={availableSections}
            value={isSingleDrop ? "" : section}
            onChange={setSection}
            disabled={isSingleDrop}
            placeholder={
              isSingleDrop
                ? "Not required (Single Drop)"
                : "Select a collection"
            }
            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
          />
          {isSingleDrop && (
            <p className="text-xs text-amber-700 mt-1.5">
              This product will be published as a standalone single-drop.
            </p>
          )}
        </div>
        <div className="flex-1">
          <label className="mb-2 font-semibold text-gray-700 block">
            Product price
          </label>
          <input
            onChange={(e) => setPrice(e.target.value)}
            value={price}
            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
            type="number"
            placeholder="20,000"
            required
          />
        </div>

        <div className="flex-1">
          <label className="mb-2 font-semibold text-gray-700 block">
            Product Weight
          </label>
          <input
            onChange={(e) => setWeight(e.target.value)}
            value={weight}
            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:rung-2 focus:ring-red-200 outline-none transition"
            type="number"
            placeholder="500"
            min="0"
            step="1"
          />
        </div>
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product Sizes
        </label>
        <div className="flex gap-3 flex-wrap">
          {["6", "8", "10", "12", "14", "16", "18", "20", "22"].map((sz) => (
            <div
              key={sz}
              onClick={() =>
                setSizes((prev) =>
                  prev.includes(sz)
                    ? prev.filter((item) => item !== sz)
                    : [...prev, sz],
                )
              }
              className={`cursor-pointer px-4 py-2 rounded-lg border-2 font-semibold transition ${
                sizes.includes(sz)
                  ? "bg-red-100 border-red-600 text-red-700"
                  : "bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {sz}
            </div>
          ))}
        </div>
      </div>
      <div>
        <label className="mb-2 font-semibold text-gray-700 block">
          Product Colors (Optional)
        </label>
        <div className="flex flex-wrap gap-2 mb-3">
          <input
            type="text"
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            placeholder="Add a color (e.g., Red, Blue, Black)"
            className="w-full sm:flex-1 px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-red-200 outline-none transition"
          />
          <button
            type="button"
            onClick={() => {
              if (newColor.trim() && !colors.includes(newColor.trim())) {
                setColors([...colors, newColor.trim()]);
                setNewColor("");
              }
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            Add
          </button>
        </div>
        {colors.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {colors.map((color, index) => (
              <div
                key={index}
                className="flex items-center gap-2 bg-gray-100 px-3 py-1 rounded-lg"
              >
                <span className="text-sm font-medium">{color}</span>
                <button
                  type="button"
                  onClick={() =>
                    setColors(colors.filter((_, i) => i !== index))
                  }
                  className="text-red-500 hover:text-red-700 text-sm"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <SetPiecesEditor
        enabled={sellPiecesSeparately}
        onToggle={setSellPiecesSeparately}
        pieces={setPieces}
        onChange={setSetPieces}
        idPrefix="add-set-pieces"
      />
      <MeasurementFieldsEditor
        enabled={customMeasurementsEnabled}
        onToggle={setCustomMeasurementsEnabled}
        fields={measurementFields}
        onChange={setMeasurementFields}
        idPrefix="add-measurement-fields"
      />
      <div className="flex items-center gap-3 mt-2">
        <input
          onChange={() => setBestseller((prev) => !prev)}
          checked={bestseller}
          type="checkbox"
          id="bestseller"
          className="accent-red-700 w-5 h-5"
        />
        <label
          className="cursor-pointer font-medium text-gray-700"
          htmlFor="bestseller"
        >
          Add to bestseller
        </label>
      </div>
      <div className="flex items-center gap-3 mt-2">
        <input
          onChange={() => setPreorder((prev) => !prev)}
          checked={preorder}
          type="checkbox"
          id="preorder"
          className="accent-red-700 w-5 h-5"
        />
        <label
          className="cursor-pointer font-medium text-gray-700"
          htmlFor="preorder"
        >
          Add to preorder
        </label>
      </div>
      <div className="flex items-center gap-3 mt-2">
        <input
          onChange={() => setExtendedProductionTime((prev) => !prev)}
          checked={extendedProductionTime}
          type="checkbox"
          id="extendedProductionTime"
          className="accent-red-700 w-5 h-5"
        />
        <label
          className="cursor-pointer font-medium text-gray-700"
          htmlFor="extendedProductionTime"
        >
          Extended production time (15 working days)
        </label>
      </div>
      <div className="flex items-center gap-3 mt-2">
        <input
          onChange={() => setPartPaymentEnabled((prev) => !prev)}
          checked={partPaymentEnabled}
          type="checkbox"
          id="partPaymentEnabled"
          className="accent-amber-600 w-5 h-5"
        />
        <label
          className="cursor-pointer font-medium text-gray-700"
          htmlFor="partPaymentEnabled"
        >
          Eligible for Part Payment / Exhibition Pickup (50% deposit or 100% pickup)
        </label>
      </div>
      <button
        className="w-full py-3 mt-4 bg-gradient-to-r from-red-700 to-red-500 hover:from-red-800 hover:to-red-600 text-white rounded-xl font-bold text-lg shadow transition flex items-center justify-center"
        type="submit"
        disabled={loading}
      >
        {loading ? (
          <>
            <svg
              className="animate-spin h-5 w-5 mr-2 text-white"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8z"
              ></path>
            </svg>
            Adding...
          </>
        ) : (
          "ADD"
        )}
      </button>
    </form>
  );
};

export default Add;
