import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  LuChevronDown,
  LuChevronUp,
  LuClock,
  LuMaximize2,
} from "react-icons/lu";
import { shopContext } from "../context/ShopContext";
import { assets } from "../assets/assets";
import RelatedProducts from "../components/RelatedProducts";
import { trackAddToCart, trackViewContent } from "../utils/metaPixel";
import {
  trackAddToCart as trackAddToCartTT,
  trackViewContent as trackViewContentTT,
} from "../utils/tiktokPixel";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import { productReviews } from "../../data/productReview";
import ProductReview from "../components/ProductReview";
import ProductImageLightbox from "../components/ProductImageLightbox";
import AddedToCartModal from "../components/AddedToCartModal";
import SetPiecesShowcase from "../components/SetPiecesShowcase";
import {
  getCollectionHierarchyForProduct,
  getCollectionUrl,
  isHairCollection,
} from "../utils/collectionHelpers";
import {
  FULL_SET_LABEL,
  findSetPieceByQueryParam,
  getProductCardPricing,
  getSetPieceOptions,
  getSetPieceQueryParam,
  hasDetailedSetPieces,
  hasSeparatePieces,
  resolveProductOptionDetails,
  resolveProductOptionPricing,
  SET_PIECE_KEY,
} from "../utils/setPieceHelpers";
import { ADDITIONAL_NOTES_KEY } from "../utils/measurementHelpers";
import {
  findProductByParam,
  getProductSlug,
  getProductUrl,
  isValidObjectIdString,
} from "../utils/productSlugHelpers";

const HEIGHT_FIT_GUIDE = [
  { label: "Petite", range: "5'0\"–5'5\"" },
  { label: "Regular", range: "5'6\"–5'8\"" },
  { label: "Tall", range: "5'9\"–5'11\"" },
];

const Product = () => {
  const { slug, productId, id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  const routeParam = slug || productId || id;
  const {
    products,
    productsLoading,
    collection,
    currency,
    addToCart,
    wishlist,
    addToWishlist,
    convertPrice,
    navigate,
    PLUS_SIZE_FEE,
    CUSTOM_COLOR_FEE,
    isPlusSize,
    isCustomColor,
    paymentConfig,
  } = useContext(shopContext);

  const [productData, setProductData] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [lightboxMode, setLightboxMode] = useState(null); // "image" | "size-guide" | null
  const [activeLightboxMode, setActiveLightboxMode] = useState("image");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [fitLength, setFitLength] = useState("");
  const [selectedPiece, setSelectedPiece] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [measurements, setMeasurements] = useState({});
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [showMeasurements, setShowMeasurements] = useState(false);
  const trackedProductId = useRef(null);
  const [displayedReviews, setDisplayedReviews] = useState([]);
  const [activeTab, setActiveTab] = useState("description");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [missingFieldKey, setMissingFieldKey] = useState("");
  const [addedToCartSummary, setAddedToCartSummary] = useState(null);

  const productTopRef = useRef(null);
  const pieceSectionRef = useRef(null);
  const sizeSectionRef = useRef(null);
  const colorSectionRef = useRef(null);
  const customColorSectionRef = useRef(null);
  const customColorInputRef = useRef(null);
  const fitLengthSectionRef = useRef(null);
  const descriptionSectionRef = useRef(null);

  const isCustom = isCustomColor(color);
  const reviewsEnabled = import.meta.env.VITE_REVIEWS_ENABLED === "true";

  const isHairProduct = useMemo(
    () => isHairCollection(productData, collection),
    [productData, collection],
  );
  const activeOption = useMemo(
    () =>
      resolveProductOptionDetails(productData, selectedPiece, {
        isHair: isHairProduct,
      }),
    [productData, selectedPiece, isHairProduct],
  );
  const productImages = activeOption.images;
  const activeImageIndex =
    productImages.length > 0
      ? Math.min(selectedImageIndex, productImages.length - 1)
      : 0;
  const image = productImages[activeImageIndex]?.url || "";
  const activeDescription = activeOption.description;
  const activeSpecificDetails = activeOption.specificDetails;
  const isCurrentOptionSoldOut = Boolean(
    productData?.soldOut || activeOption.soldOut,
  );
  const isPieceOnlySoldOut = Boolean(
    !productData?.soldOut && activeOption.isPieceSoldOut,
  );

  const sizeGuideImages = useMemo(() => [{ url: assets.size_chart }], []);

  const openImageModal = useCallback(() => {
    setActiveLightboxMode("image");
    setLightboxMode("image");
  }, []);

  const openSizeGuideModal = useCallback(() => {
    setActiveLightboxMode("size-guide");
    setLightboxMode("size-guide");
  }, []);

  const closeLightboxModal = useCallback(() => {
    setLightboxMode(null);
  }, []);

  const noopSelectIndex = useCallback(() => {}, []);

  const closeAddedModal = useCallback(() => {
    setAddedToCartSummary(null);
  }, []);

  const scrollToTab = useCallback((e, tabId) => {
    e.preventDefault();
    setActiveTab(tabId);
    descriptionSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, []);

  const tabs = useMemo(() => {
    const list = [{ id: "description", label: "Description" }];
    if (productData?.story?.trim()) {
      list.push({ id: "story", label: "Story" });
    }
    list.push({ id: "size-guide", label: "Size Guide" });
    return list;
  }, [productData]);

  const renderTabContent = () => {
    switch (activeTab) {
      case "description":
        return (
          <div className="space-y-3">
            <p className="font-bold text-gray-900">
              {productData.name}
              {activeOption.isIndividualPiece && (
                <span className="ml-2 text-sm font-semibold text-[#691110]">
                  — {activeOption.pieceLabel}
                </span>
              )}
            </p>
            {productData.tagline && (
              <p className="italic text-gray-600">{productData.tagline}</p>
            )}
            <p className="whitespace-pre-wrap">{activeDescription}</p>
            {activeSpecificDetails && (
              <p className="pt-2 font-medium text-gray-800 whitespace-pre-wrap">
                {activeSpecificDetails}
              </p>
            )}
          </div>
        );
      case "story":
        return <p className="whitespace-pre-wrap">{productData.story}</p>;
      case "size-guide":
        return (
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={openSizeGuideModal}
              aria-label="View full size Aesthesia size guide chart"
              className="group relative w-full max-w-2xl mx-auto rounded-lg overflow-hidden cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110]"
            >
              <img
                src={assets.size_chart}
                className="w-full h-auto rounded-lg block"
                alt="Aesthesia size guide chart"
              />
              <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-sm px-3 py-1.5 text-xs font-medium text-white shadow-md opacity-90 md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100 transition-opacity duration-200">
                <LuMaximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Expand</span>
              </span>
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  const charLimit = 220;

  // Reset product state when navigating between products
  useEffect(() => {
    if (products && products.length > 0) {
      const prod = findProductByParam(products, routeParam);
      if (
        prod &&
        isValidObjectIdString(routeParam) &&
        String(prod._id) === String(routeParam).trim()
      ) {
        const canonicalSlug = getProductSlug(prod);
        if (canonicalSlug && canonicalSlug !== routeParam) {
          navigate(getProductUrl(prod), { replace: true });
          return;
        }
      }
      setProductData(prod || null);
      const initialPieceParam = searchParamsRef.current.get("piece") || "";
      const matchedInitialPiece = findSetPieceByQueryParam(
        prod,
        initialPieceParam,
      );
      setSelectedImageIndex(0);
      setLightboxMode(null);
      setAddedToCartSummary(null);
      setSize("");
      setColor("");
      setFitLength("");
      setSelectedPiece(matchedInitialPiece);
      setQuantity(1);
      setNote("");
      setAdditionalNotes("");
      setActiveTab("description");
      setShowMeasurements(false);
      setMeasurements({});
      setFormError("");
      setMissingFieldKey("");
    } else if (!productsLoading) {
      setProductData(null);
    }
  }, [products, productsLoading, routeParam, navigate]);

  useEffect(() => {
    if (!productData || trackedProductId.current === productData._id) return;

    trackViewContent(productData);
    trackViewContentTT(productData);
    trackedProductId.current = productData._id;
  }, [productData]);

  useEffect(() => {
    if (productData) {
      const filtered = productReviews.filter(
        (review) =>
          review.product === productData.name ||
          (Boolean(productData.section) &&
            review.product === productData.section),
      );
      setDisplayedReviews(filtered);
    }
  }, [productData]);

  const handleMeasurementChange = (e) => {
    setMeasurements({ ...measurements, [e.target.name]: e.target.value });
  };

  const collectionHierarchy = useMemo(
    () => getCollectionHierarchyForProduct(productData, collection),
    [productData, collection],
  );
  const measurementFields = activeOption.measurementFields;
  const requiresMeasurements = Boolean(
    productData && measurementFields.length > 0,
  );
  const availableSizes = useMemo(
    () => activeOption.sizes.slice().sort((a, b) => Number(a) - Number(b)),
    [activeOption.sizes],
  );
  const availableColors = activeOption.colors;
  const availableFitLengths = activeOption.fitLength;
  const hasPieceOptions = useMemo(
    () => hasSeparatePieces(productData),
    [productData],
  );
  const showPiecesShowcase = useMemo(
    () => hasDetailedSetPieces(productData),
    [productData],
  );
  const pieceOptions = useMemo(
    () => getSetPieceOptions(productData),
    [productData],
  );
  const cardPricing = useMemo(
    () => getProductCardPricing(productData),
    [productData],
  );
  const selectedPricing = useMemo(
    () => resolveProductOptionPricing(productData, selectedPiece),
    [productData, selectedPiece],
  );

  const handleSelectPiece = useCallback(
    (nextPieceName) => {
      if (!productData) return;

      const nextOption = resolveProductOptionDetails(
        productData,
        nextPieceName,
        { isHair: isHairProduct },
      );

      setSelectedPiece(nextPieceName);
      setSelectedImageIndex(0);
      setFormError("");
      setMissingFieldKey((prev) => (prev === "setPiece" ? "" : prev));

      // Preserve selections that stay valid under the new piece's overrides
      setSize((prevSize) =>
        prevSize && nextOption.sizes.includes(prevSize) ? prevSize : "",
      );
      setColor((prevColor) => {
        const keep = prevColor && nextOption.colors.includes(prevColor);
        if (!keep) {
          setNote("");
          return "";
        }
        return prevColor;
      });
      setFitLength((prevFit) =>
        prevFit && nextOption.fitLength.includes(prevFit) ? prevFit : "",
      );
      setMeasurements((prevMeasurements) => {
        const allowedKeys = new Set(
          nextOption.measurementFields.map((field) => field.name),
        );
        const nextMeasurements = {};
        for (const [key, val] of Object.entries(prevMeasurements)) {
          if (allowedKeys.has(key)) {
            nextMeasurements[key] = val;
          }
        }
        return nextMeasurements;
      });

      const nextParams = new URLSearchParams(searchParamsRef.current);
      const pieceSlug = getSetPieceQueryParam(nextPieceName);
      if (pieceSlug) {
        nextParams.set("piece", pieceSlug);
      } else {
        nextParams.delete("piece");
      }
      setSearchParams(nextParams, { replace: true });
    },
    [productData, isHairProduct, setSearchParams],
  );

  const handleShowcaseSelectPiece = useCallback(
    (pieceName) => {
      handleSelectPiece(pieceName);
      productTopRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    },
    [handleSelectPiece],
  );

  // Check required selections in top-to-bottom visual order
  const missingOption = useMemo(() => {
    if (hasPieceOptions && !selectedPiece) {
      return {
        key: "setPiece",
        message: "Please select a set option or piece",
        ref: pieceSectionRef,
      };
    }
    if (availableSizes.length > 0 && !size) {
      return {
        key: "size",
        message: "Please select a size",
        ref: sizeSectionRef,
      };
    }
    if (availableColors.length > 0 && !color) {
      return {
        key: "color",
        message: "Please select a color",
        ref: colorSectionRef,
      };
    }
    if (isCustom && !note.trim()) {
      return {
        key: "customColor",
        message: "Please enter a custom color",
        ref: customColorSectionRef,
        focusRef: customColorInputRef,
      };
    }
    if (availableFitLengths.length > 0 && !fitLength) {
      return {
        key: "fitLength",
        message: "Please select a length",
        ref: fitLengthSectionRef,
      };
    }
    return null;
  }, [
    hasPieceOptions,
    selectedPiece,
    availableSizes.length,
    size,
    availableColors.length,
    color,
    isCustom,
    note,
    availableFitLengths.length,
    fitLength,
  ]);

  const averageRating = useMemo(() => {
    if (!displayedReviews.length) return 0;
    const sum = displayedReviews.reduce(
      (acc, r) => acc + (Number(r.rating) || 0),
      0,
    );
    return Math.round((sum / displayedReviews.length) * 10) / 10;
  }, [displayedReviews]);

  const enteredMeasurementCount = measurementFields.filter(
    (field) => String(measurements[field.name] || "").trim() !== "",
  ).length;

  const baseUnitPrice = selectedPricing.unitPrice;
  const originalBasePrice = selectedPricing.basePrice;
  const isSelectedOptionOnSale = selectedPricing.isOnSale;
  const plusSizeUnitFee = size && isPlusSize(size) ? PLUS_SIZE_FEE : 0;
  const customColorUnitFee = isCustom ? CUSTOM_COLOR_FEE : 0;
  const totalUnitFees = plusSizeUnitFee + customColorUnitFee;
  const unitTotalPrice = baseUnitPrice + totalUnitFees;
  const lineTotalPrice = unitTotalPrice * quantity;

  const scrollToMissingOption = (missing) => {
    setMissingFieldKey(missing.key);
    setFormError(missing.message);

    const sectionEl = missing.ref?.current;
    if (sectionEl) {
      sectionEl.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusTarget =
        missing.focusRef?.current ||
        sectionEl.querySelector(
          "button:not([disabled]), input:not([disabled])",
        );
      focusTarget?.focus({ preventScroll: true });
    }
  };

  const handleAddToCart = (e) => {
    e.preventDefault();
    if (!productData || isCurrentOptionSoldOut) return;

    if (missingOption) {
      scrollToMissingOption(missingOption);
      return;
    }

    setFormError("");
    setMissingFieldKey("");

    const filledMeasurements = {};
    for (const field of measurementFields) {
      const val = String(measurements[field.name] || "").trim();
      if (val) {
        filledMeasurements[field.name] = val;
      }
    }

    const trimmedAdditionalNotes = additionalNotes.trim();
    const cartMeasurements = {
      ...filledMeasurements,
      ...(fitLength ? { fitLength } : {}),
      ...(hasPieceOptions ? { [SET_PIECE_KEY]: selectedPiece } : {}),
      ...(trimmedAdditionalNotes
        ? { [ADDITIONAL_NOTES_KEY]: trimmedAdditionalNotes }
        : {}),
    };

    addToCart(productData._id, size, color, cartMeasurements, quantity, note);
    trackAddToCart(productData, quantity, {
      size,
      color,
      fitLength,
      setPiece: hasPieceOptions ? selectedPiece : undefined,
    });
    trackAddToCartTT(productData, quantity, {
      setPiece: hasPieceOptions ? selectedPiece : undefined,
    });

    setAddedToCartSummary({
      name: productData.name,
      imageUrl: activeOption.primaryImageUrl || image,
      setPiece: hasPieceOptions ? selectedPiece : "",
      size,
      color,
      note: isCustom ? note.trim() : "",
      additionalNotes: trimmedAdditionalNotes,
      fitLength,
      quantity,
      lineTotal: lineTotalPrice,
      preorder: Boolean(productData.preorder),
    });
  };

  if (productsLoading && (!products || products.length === 0)) {
    return (
      <div className="min-h-screen py-6 md:py-10">
        <div className="max-w-6xl mx-auto bg-white rounded-3xl shadow-2xl px-4 py-5 md:p-12 animate-pulse">
          <div className="h-4 w-48 bg-gray-200 rounded mb-6" />
          <div className="flex flex-col md:flex-row gap-12">
            <div className="flex-1 flex flex-col gap-4">
              <div className="w-full aspect-square bg-gray-200 rounded-2xl" />
              <div className="flex justify-center gap-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="w-16 h-16 bg-gray-200 rounded-lg" />
                ))}
              </div>
            </div>
            <div className="flex-1 space-y-5">
              <div className="h-9 w-2/3 bg-gray-200 rounded" />
              <div className="h-6 w-1/3 bg-gray-200 rounded" />
              <div className="h-20 w-full bg-gray-200 rounded" />
              <div className="h-12 w-3/4 bg-gray-200 rounded" />
              <div className="h-12 w-3/4 bg-gray-200 rounded" />
              <div className="h-14 w-1/2 bg-gray-200 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!productData) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Product not found
        </h1>
        <p className="text-gray-600 mb-6">
          This piece may no longer be available or the link is invalid.
        </p>
        <Link
          to="/collection"
          className="bg-[#691110] hover:bg-red-800 text-white px-6 py-3 rounded-xl font-semibold transition"
        >
          Browse Collections
        </Link>
      </div>
    );
  }

  const isWishlisted = Boolean(wishlist && wishlist.includes(productData._id));
  const ctaLabel = isCurrentOptionSoldOut
    ? "Sold Out"
    : missingOption
      ? "Select Options"
      : productData.preorder
        ? "Preorder Now"
        : "Add to Cart";

  return (
    <div>
      <div className="min-h-screen py-6 md:py-10">
        <div
          ref={productTopRef}
          className="max-w-6xl mx-auto bg-white rounded-3xl shadow-2xl px-4 py-5 md:p-12 scroll-mt-24"
        >
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center flex-wrap gap-2 text-xs sm:text-sm text-gray-500 mb-6"
          >
            <Link to="/" className="hover:text-[#691110] transition-colors">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              to="/collection"
              className="hover:text-[#691110] transition-colors"
            >
              Collections
            </Link>
            {productData.isSingleDrop || !productData.section ? (
              <>
                <span aria-hidden="true">/</span>
                <Link
                  to="/single-drops"
                  className="hover:text-[#691110] transition-colors"
                >
                  Single Drops
                </Link>
              </>
            ) : (
              <>
                {collectionHierarchy.parent && (
                  <>
                    <span aria-hidden="true">/</span>
                    <Link
                      to={getCollectionUrl(
                        collectionHierarchy.parent,
                        collection,
                      )}
                      className="hover:text-[#691110] transition-colors"
                    >
                      {collectionHierarchy.parent.name}
                    </Link>
                  </>
                )}
                {collectionHierarchy.subcollection && (
                  <>
                    <span aria-hidden="true">/</span>
                    <Link
                      to={getCollectionUrl(
                        collectionHierarchy.subcollection,
                        collection,
                      )}
                      className="hover:text-[#691110] transition-colors"
                    >
                      {collectionHierarchy.subcollection.name}
                    </Link>
                  </>
                )}
              </>
            )}
            <span aria-hidden="true">/</span>
            <span
              aria-current="page"
              className="text-gray-800 font-medium truncate max-w-[200px] sm:max-w-xs"
            >
              {productData.name}
            </span>
          </nav>

          <div className="flex flex-col md:flex-row gap-10 lg:gap-12">
            {/* Product Images (Sticky on desktop) */}
            <div className="flex-1 flex flex-col gap-5 md:sticky md:top-32 md:self-start md:h-fit">
              <div className="w-full aspect-square bg-gray-50 rounded-2xl flex items-center justify-center overflow-hidden shadow-md relative group">
                {activeOption.isIndividualPiece &&
                  activeOption.isUsingPieceImages && (
                    <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="pointer-events-auto inline-flex items-center px-3 py-1 rounded-full bg-black/70 backdrop-blur-sm text-white text-xs font-semibold shadow-sm">
                        Viewing: {activeOption.pieceLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectPiece(FULL_SET_LABEL)}
                        className="pointer-events-auto px-3 py-1 rounded-full bg-white/95 hover:bg-white text-gray-900 text-xs font-semibold shadow-sm border border-gray-200 transition cursor-pointer"
                      >
                        View Full Set
                      </button>
                    </div>
                  )}
                {image ? (
                  <button
                    type="button"
                    onClick={openImageModal}
                    className="relative w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] rounded-2xl overflow-hidden block"
                    aria-label={`View full size image of ${
                      activeOption.isIndividualPiece
                        ? `${productData.name} — ${activeOption.pieceLabel}`
                        : productData.name
                    }`}
                  >
                    <img
                      src={getOptimizedUrl(image, 800)}
                      className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
                      alt={
                        activeOption.isIndividualPiece
                          ? `${productData.name} — ${activeOption.pieceLabel}`
                          : productData.name
                      }
                    />
                    <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-sm px-3 py-1.5 text-xs font-medium text-white shadow-md opacity-90 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity duration-200">
                      <LuMaximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Expand</span>
                    </span>
                  </button>
                ) : (
                  <div className="text-sm text-gray-400">
                    No image available
                  </div>
                )}
              </div>
              {productImages.length > 0 && (
                <div className="flex flex-wrap gap-3 justify-center">
                  {productImages.map((item, index) => (
                    <button
                      type="button"
                      key={`${item.url}-${index}`}
                      onClick={() => setSelectedImageIndex(index)}
                      aria-label={`View ${productData.name} image ${index + 1}`}
                      aria-current={
                        activeImageIndex === index ? "true" : undefined
                      }
                      className={`w-16 h-16 rounded-lg border-2 cursor-pointer overflow-hidden transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] ${
                        activeImageIndex === index
                          ? "border-[#691110] scale-105"
                          : "border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      <img
                        loading="lazy"
                        src={getOptimizedUrl(item.url, 400)}
                        className="w-full h-full object-cover block"
                        alt={`${productData.name} thumbnail ${index + 1}`}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Details & Purchasing Flow */}
            <div className="flex-1 flex flex-col gap-6 justify-between">
              <div>
                {(productData.isSingleDrop || !productData.section) && (
                  <span className="inline-block mb-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold uppercase tracking-wider">
                    Single Drop
                  </span>
                )}
                <h1 className="font-bold text-2xl sm:text-3xl md:text-4xl text-gray-900 mb-1.5">
                  {productData.name}
                </h1>

                {productData.tagline && (
                  <p className="text-sm italic text-gray-600 mb-3">
                    {productData.tagline}
                  </p>
                )}

                {/* Social Proof Reviews Anchor */}
                {reviewsEnabled && displayedReviews.length > 0 && (
                  <a
                    href="#reviews-section"
                    className="inline-flex items-center gap-2 mb-4 cursor-pointer hover:underline text-sm text-gray-600"
                  >
                    <div className="flex text-yellow-400" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <svg
                          key={star}
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill={
                            star <= Math.round(averageRating)
                              ? "currentColor"
                              : "none"
                          }
                          stroke="currentColor"
                          strokeWidth={1.5}
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                          />
                        </svg>
                      ))}
                    </div>
                    <span>
                      {averageRating.toFixed(1)} ({displayedReviews.length}{" "}
                      {displayedReviews.length === 1 ? "Review" : "Reviews"})
                    </span>
                  </a>
                )}

                {/* Preorder Tag */}
                {productData.preorder && !productData.soldOut && (
                  <div className="mb-4">
                    <span className="inline-block bg-yellow-400 text-yellow-950 text-xs font-bold px-3 py-1 rounded-full shadow-xs">
                      Preorder
                    </span>
                    <div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-sm text-yellow-900">
                        <strong>Preorder Notice:</strong> This item is available
                        for preorder and will ship once it becomes available.
                      </p>
                    </div>
                  </div>
                )}

                {/* Sold Out Tag */}
                {productData.soldOut && (
                  <div className="mb-4">
                    <span className="inline-block bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full shadow-xs">
                      Sold Out
                    </span>
                    <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-800">
                        <strong>Sold Out:</strong> This product is currently out
                        of stock and cannot be ordered.
                      </p>
                    </div>
                  </div>
                )}

                {isPieceOnlySoldOut && (
                  <div className="mb-4">
                    <span className="inline-block bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full shadow-xs">
                      {activeOption.pieceLabel} Sold Out
                    </span>
                    <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-800">
                        <strong>Sold Out:</strong> {activeOption.pieceLabel} is
                        currently out of stock. Select Full Set or another
                        available piece to order.
                      </p>
                    </div>
                  </div>
                )}

                {/* Price */}
                <div className="mb-4">
                  <div className="text-2xl sm:text-3xl font-semibold text-[#691110] flex items-center flex-wrap gap-2">
                    {hasPieceOptions &&
                    !selectedPiece &&
                    cardPricing.showFromPrefix ? (
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="flex items-center">
                          From {currency}
                          {convertPrice(
                            cardPricing.lowestOptionPrice + totalUnitFees,
                          )}
                        </span>
                        {productData.onSale && (
                          <span className="bg-red-500 text-white px-2 py-0.5 rounded text-xs font-bold">
                            Sale
                          </span>
                        )}
                      </div>
                    ) : isSelectedOptionOnSale ? (
                      <p className="flex flex-wrap items-center">
                        <span className="flex items-center line-through text-gray-400 mr-3 text-xl">
                          {currency}
                          {convertPrice(originalBasePrice)}
                        </span>
                        <span className="flex items-center text-red-600">
                          {currency}
                          {convertPrice(unitTotalPrice)}
                        </span>
                        <span className="ml-2 bg-red-500 text-white px-2 py-0.5 rounded text-xs font-bold">
                          Sale
                        </span>
                      </p>
                    ) : (
                      <div className="flex items-center">
                        {currency}
                        {convertPrice(unitTotalPrice)}
                      </div>
                    )}
                  </div>
                  {hasPieceOptions && !selectedPiece && (
                    <p className="mt-1 text-xs sm:text-sm text-gray-500">
                      Full Set: {currency}
                      {convertPrice(cardPricing.fullSetEffectivePrice)} · Choose
                      an option below to see exact pricing
                    </p>
                  )}
                  {totalUnitFees > 0 && (
                    <p className="mt-1 text-xs sm:text-sm text-gray-600 flex flex-wrap items-center gap-x-1.5">
                      <span>
                        {selectedPiece ? `${selectedPiece}: ` : "Base: "}
                        {currency}
                        {convertPrice(baseUnitPrice)}
                      </span>
                      {plusSizeUnitFee > 0 && (
                        <span>
                          + Plus Size ({currency}
                          {convertPrice(plusSizeUnitFee)})
                        </span>
                      )}
                      {customColorUnitFee > 0 && (
                        <span>
                          + Custom Color ({currency}
                          {convertPrice(customColorUnitFee)})
                        </span>
                      )}
                    </p>
                  )}
                  {paymentConfig?.enabled &&
                    productData?.partPaymentEnabled && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs sm:text-sm text-amber-950">
                        <p className="font-semibold text-amber-900">
                          {paymentConfig.pickupLabel || "Exhibition Pickup"}{" "}
                          Available
                        </p>
                        <p className="mt-0.5 text-amber-800">
                          Reserve with a{" "}
                          <span className="font-semibold">
                            {paymentConfig.depositPercent || 50}% deposit (
                            {currency}
                            {convertPrice(
                              Math.ceil(
                                ((hasPieceOptions &&
                                !selectedPiece &&
                                cardPricing.showFromPrefix
                                  ? cardPricing.lowestOptionPrice +
                                    totalUnitFees
                                  : unitTotalPrice) *
                                  (paymentConfig.depositPercent || 50)) /
                                  100,
                              ),
                            )}
                            )
                          </span>{" "}
                          and pay the rest at pickup, or pay 100% upfront for
                          pickup.
                        </p>
                      </div>
                    )}
                </div>

                {/* Summary Description */}
                <p className="text-gray-600 mb-4 leading-relaxed text-base">
                  {activeDescription.length > charLimit
                    ? activeDescription.substring(0, charLimit) + "..."
                    : activeDescription}{" "}
                  {activeDescription.length > charLimit && (
                    <a
                      onClick={(e) => scrollToTab(e, "description")}
                      href="#description"
                      className="cursor-pointer underline text-sm font-medium text-[#691110] hover:text-red-700"
                    >
                      Full description
                    </a>
                  )}
                </p>

                {activeSpecificDetails && (
                  <p className="mb-5 text-sm font-semibold text-gray-800 whitespace-pre-wrap">
                    {activeSpecificDetails}
                  </p>
                )}

                {/* Extended Production Time Notice */}
                {productData.extendedProductionTime && !productData.soldOut && (
                  <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-start gap-2.5">
                      <LuClock
                        className="w-4 h-4 text-[#691110] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="text-sm text-gray-800 leading-relaxed">
                        <p className="font-semibold text-[#691110] mb-0.5">
                          15 Working Days Production
                        </p>
                        <p>
                          Kindly allow 15 working days for production. This is a
                          premium, carefully crafted piece designed to stand out
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Purchase Form */}
                <form
                  onSubmit={handleAddToCart}
                  className="flex flex-col gap-5"
                >
                  {/* Set Piece Selection */}
                  {hasPieceOptions && (
                    <div
                      ref={pieceSectionRef}
                      role="group"
                      aria-labelledby="select-piece-label"
                      className={`scroll-mt-36 rounded-xl transition-all duration-200 ${
                        missingFieldKey === "setPiece"
                          ? "ring-2 ring-red-400 bg-red-50/50 p-3 -mx-3"
                          : ""
                      }`}
                    >
                      <p
                        id="select-piece-label"
                        className="font-medium text-gray-900 mb-2"
                      >
                        Select Option
                        {selectedPiece && (
                          <span className="ml-2 text-sm font-semibold text-[#691110]">
                            — {selectedPiece}
                          </span>
                        )}
                      </p>
                      <div className="flex gap-2.5 flex-wrap">
                        {pieceOptions.map((opt) => {
                          const isSelected = opt.name === selectedPiece;
                          const isOptSoldOut = Boolean(opt.soldOut);
                          const showThumb = Boolean(
                            opt.isIndividualPiece && opt.primaryImageUrl,
                          );
                          return (
                            <button
                              type="button"
                              key={opt.name}
                              aria-pressed={isSelected}
                              onClick={() => handleSelectPiece(opt.name)}
                              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-lg border-2 transition-all duration-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] cursor-pointer ${
                                isSelected
                                  ? "border-[#691110] bg-red-50 text-[#691110]"
                                  : isOptSoldOut
                                    ? "border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400"
                              }`}
                            >
                              {showThumb && (
                                <img
                                  src={getOptimizedUrl(opt.primaryImageUrl, 120)}
                                  alt={opt.name}
                                  className={`w-10 h-10 rounded-md object-cover shrink-0 border border-gray-200 ${
                                    isOptSoldOut ? "opacity-60" : ""
                                  }`}
                                />
                              )}
                              <div className="min-w-0">
                                <span className="flex items-center gap-1.5 font-semibold text-sm">
                                  <span>{opt.name}</span>
                                  {isOptSoldOut && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-red-100 text-red-700">
                                      Sold Out
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                                  {opt.isOnSale && (
                                    <span className="line-through text-gray-400">
                                      {currency}
                                      {convertPrice(opt.basePrice)}
                                    </span>
                                  )}
                                  <span
                                    className={
                                      isSelected
                                        ? "font-bold text-[#691110]"
                                        : "font-medium text-gray-600"
                                    }
                                  >
                                    {currency}
                                    {convertPrice(opt.unitPrice)}
                                  </span>
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {activeOption.isIndividualPiece &&
                        activeOption.isUsingPieceImages && (
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 md:hidden">
                            <span>
                              Showing photos for{" "}
                              <strong className="text-gray-900">
                                {activeOption.pieceLabel}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={openImageModal}
                              className="font-semibold text-[#691110] underline shrink-0 cursor-pointer"
                            >
                              Open gallery
                            </button>
                          </div>
                        )}
                      {missingFieldKey === "setPiece" && (
                        <p className="text-xs font-medium text-red-600 mt-2">
                          Please select the full set or an individual piece to
                          continue.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Size Selection */}
                  {availableSizes.length > 0 && (
                    <div
                      ref={sizeSectionRef}
                      role="group"
                      aria-labelledby="select-size-label"
                      className={`scroll-mt-36 rounded-xl transition-all duration-200 ${
                        missingFieldKey === "size"
                          ? "ring-2 ring-red-400 bg-red-50/50 p-3 -mx-3"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p
                          id="select-size-label"
                          className="font-medium text-gray-900"
                        >
                          Select Size
                          {size && (
                            <span className="ml-2 text-sm font-semibold text-[#691110]">
                              — {size}
                            </span>
                          )}
                        </p>
                        <a
                          onClick={(e) => scrollToTab(e, "size-guide")}
                          href="#description"
                          className="text-xs sm:text-sm text-[#691110] underline hover:text-red-700"
                        >
                          Size guide
                        </a>
                      </div>
                      <div className="flex gap-2.5 flex-wrap">
                        {availableSizes.map((item, index) => (
                          <button
                            type="button"
                            aria-pressed={item === size}
                            disabled={isCurrentOptionSoldOut}
                            onClick={() => {
                              setSize(item);
                              if (missingFieldKey === "size") {
                                setMissingFieldKey("");
                              }
                              setFormError("");
                            }}
                            key={index}
                            className={`px-4 py-2 rounded-lg border-2 transition-all duration-200 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              item === size
                                ? "border-[#691110] bg-red-50 text-[#691110]"
                                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400"
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                      {missingFieldKey === "size" && (
                        <p className="text-xs font-medium text-red-600 mt-2">
                          Please select a size to continue.
                        </p>
                      )}
                      {size && isPlusSize(size) && (
                        <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <p className="text-xs sm:text-sm text-blue-800">
                            <strong>Plus Size Notice:</strong> An additional fee
                            of {currency}
                            {convertPrice(PLUS_SIZE_FEE)} applies to size {size}
                            .
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Color Selection */}
                  {availableColors.length > 0 && (
                    <div
                      ref={colorSectionRef}
                      role="group"
                      aria-labelledby="select-color-label"
                      className={`scroll-mt-36 rounded-xl transition-all duration-200 ${
                        missingFieldKey === "color"
                          ? "ring-2 ring-red-400 bg-red-50/50 p-3 -mx-3"
                          : ""
                      }`}
                    >
                      <p
                        id="select-color-label"
                        className="font-medium text-gray-900 mb-2"
                      >
                        Select Color
                        {color && (
                          <span className="ml-2 text-sm font-semibold text-[#691110]">
                            — {color}
                          </span>
                        )}
                      </p>
                      <div className="flex gap-2.5 flex-wrap">
                        {availableColors.map((item, index) => (
                          <button
                            type="button"
                            aria-pressed={item === color}
                            disabled={isCurrentOptionSoldOut}
                            onClick={() => {
                              setColor(item);
                              if (
                                missingFieldKey === "color" ||
                                (missingFieldKey === "customColor" &&
                                  !isCustomColor(item))
                              ) {
                                setMissingFieldKey("");
                              }
                              setFormError("");
                              if (!isCustomColor(item)) {
                                setNote("");
                              }
                            }}
                            key={index}
                            className={`px-4 py-2 rounded-lg border-2 transition-all duration-200 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              item === color
                                ? "border-[#691110] bg-red-50 text-[#691110]"
                                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400"
                            } ${isCustomColor(item) ? "italic border-[#691110]/60" : ""}`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                      {missingFieldKey === "color" && (
                        <p className="text-xs font-medium text-red-600 mt-2">
                          Please select a color to continue.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Custom Color Note */}
                  {isCustom && (
                    <div
                      ref={customColorSectionRef}
                      className={`scroll-mt-36 rounded-xl transition-all duration-200 ${
                        missingFieldKey === "customColor"
                          ? "ring-2 ring-red-400 bg-red-50/50 p-3 -mx-3"
                          : ""
                      }`}
                    >
                      <label
                        htmlFor="custom-color-note"
                        className="block font-medium text-gray-900"
                      >
                        Custom Color
                      </label>
                      <p className="mb-2 text-xs sm:text-sm text-gray-600">
                        Custom color attracts an additional fee of {currency}
                        {convertPrice(CUSTOM_COLOR_FEE)}.
                      </p>
                      <input
                        ref={customColorInputRef}
                        type="text"
                        name="customColorNote"
                        id="custom-color-note"
                        disabled={isCurrentOptionSoldOut}
                        placeholder="In what stunning color do you want your piece?"
                        className="px-4 py-2.5 rounded-lg border-2 transition-all duration-200 text-sm sm:text-base font-medium text-gray-800 focus:outline-none focus:border-[#691110] border-gray-300 w-full disabled:opacity-50 disabled:cursor-not-allowed"
                        value={note}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNote(val);
                          if (val.trim()) {
                            if (missingFieldKey === "customColor") {
                              setMissingFieldKey("");
                            }
                            setFormError("");
                          }
                        }}
                      />
                      {missingFieldKey === "customColor" && (
                        <p className="text-xs font-medium text-red-600 mt-2">
                          Please specify your preferred custom color.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Fit Length Selection */}
                  {availableFitLengths.length > 0 && (
                    <div
                      ref={fitLengthSectionRef}
                      role="group"
                      aria-labelledby="select-length-label"
                      className={`scroll-mt-36 rounded-xl transition-all duration-200 ${
                        missingFieldKey === "fitLength"
                          ? "ring-2 ring-red-400 bg-red-50/50 p-3 -mx-3"
                          : ""
                      }`}
                    >
                      <p
                        id="select-length-label"
                        className="font-medium text-gray-900 mb-2"
                      >
                        Select Length
                        {fitLength && (
                          <span className="ml-2 text-sm font-semibold text-[#691110]">
                            — {fitLength}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-2 text-xs text-gray-600 mb-2.5">
                        {HEIGHT_FIT_GUIDE.map((item) => (
                          <span
                            key={item.label}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100"
                          >
                            <strong className="text-gray-800">
                              {item.label}:
                            </strong>
                            <span>{item.range}</span>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2.5 flex-wrap">
                        {availableFitLengths.map((item, index) => (
                          <button
                            type="button"
                            aria-pressed={item === fitLength}
                            disabled={isCurrentOptionSoldOut}
                            onClick={() => {
                              setFitLength(item);
                              if (missingFieldKey === "fitLength") {
                                setMissingFieldKey("");
                              }
                              setFormError("");
                            }}
                            key={index}
                            className={`px-4 py-2 rounded-lg border-2 transition-all duration-200 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#691110] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              item === fitLength
                                ? "border-[#691110] bg-red-50 text-[#691110]"
                                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400"
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                      {missingFieldKey === "fitLength" && (
                        <p className="text-xs font-medium text-red-600 mt-2">
                          Please select a fit length to continue.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Collapsible Optional Body Measurements */}
                  {requiresMeasurements && (
                    <div className="border border-gray-200 rounded-xl overflow-hidden bg-gray-50/60">
                      <button
                        type="button"
                        aria-expanded={showMeasurements}
                        onClick={() => setShowMeasurements((prev) => !prev)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-gray-100/70 transition cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-gray-900">
                              Custom Body Measurements (Optional)
                            </span>
                            {enteredMeasurementCount > 0 && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-[#691110]">
                                {enteredMeasurementCount} entered
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">
                            Standard sizing for your selected size is used if
                            left blank.
                          </p>
                        </div>
                        {showMeasurements ? (
                          <LuChevronUp className="w-5 h-5 text-gray-600 shrink-0" />
                        ) : (
                          <LuChevronDown className="w-5 h-5 text-gray-600 shrink-0" />
                        )}
                      </button>

                      {showMeasurements && (
                        <div className="px-4 pb-4 pt-2 border-t border-gray-200 bg-white space-y-4">
                          {availableFitLengths.length === 0 && (
                            <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                              {HEIGHT_FIT_GUIDE.map((item) => (
                                <span
                                  key={item.label}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100"
                                >
                                  <strong className="text-gray-800">
                                    {item.label}:
                                  </strong>
                                  <span>{item.range}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="p-3 border-l-4 border-[#691110] bg-red-50 text-red-900 rounded-r-md text-xs sm:text-sm">
                            <p className="mb-1">
                              Enter your exact measurements for a tailored fit,
                              or leave blank to use standard sizing.
                            </p>
                            <a
                              onClick={(e) => scrollToTab(e, "size-guide")}
                              href="#description"
                              className="underline font-medium text-[#691110] hover:text-red-700"
                            >
                              View our Size Guide
                            </a>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {measurementFields.map((field) => (
                              <div key={field.name}>
                                <label
                                  htmlFor={`measurement-${field.name}`}
                                  className="block text-xs font-medium text-gray-700 mb-1"
                                >
                                  {field.label}
                                </label>
                                <input
                                  id={`measurement-${field.name}`}
                                  type="text"
                                  inputMode="decimal"
                                  name={field.name}
                                  disabled={isCurrentOptionSoldOut}
                                  value={measurements[field.name] || ""}
                                  onChange={handleMeasurementChange}
                                  placeholder={
                                    field.placeholder || "Enter value"
                                  }
                                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#691110] disabled:opacity-50"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Additional Notes */}
                  <div>
                    <label
                      htmlFor="additional-notes"
                      className="block font-medium text-gray-900 mb-1.5"
                    >
                      Additional Notes (Optional)
                    </label>
                    <textarea
                      id="additional-notes"
                      name="additionalNotes"
                      rows={3}
                      disabled={isCurrentOptionSoldOut}
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      placeholder="Add any extra sizing details, styling requests, or special instructions..."
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#691110] disabled:opacity-50 disabled:cursor-not-allowed resize-y"
                    />
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center gap-4">
                    <span className="font-medium text-gray-900">Quantity:</span>
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isCurrentOptionSoldOut || quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="w-8 h-8 rounded-full bg-gray-200 text-xl font-bold flex items-center justify-center hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        -
                      </button>
                      <span className="text-lg font-semibold w-8 text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isCurrentOptionSoldOut}
                        onClick={() => setQuantity((q) => q + 1)}
                        aria-label="Increase quantity"
                        className="w-8 h-8 rounded-full bg-gray-200 text-xl font-bold flex items-center justify-center hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Sticky Mobile / Static Desktop Purchase Bar */}
                  <div className="fixed md:static bottom-0 left-0 w-full bg-white md:bg-transparent px-3 py-2.5 md:p-0 border-t md:border-none border-gray-200 shadow-[0_-4px_10px_-2px_rgba(0,0,0,0.1)] md:shadow-none z-30 md:z-auto flex flex-col gap-1.5 md:gap-2">
                    {formError && (
                      <div
                        role="alert"
                        className="flex items-center justify-center md:justify-start gap-1.5 text-red-600 font-semibold text-xs md:text-sm"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          aria-hidden="true"
                          className="w-4 h-4 shrink-0"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                          />
                        </svg>
                        <p>{formError}</p>
                      </div>
                    )}
                    {!isCurrentOptionSoldOut &&
                      (totalUnitFees > 0 || quantity > 1) && (
                        <div className="flex items-center justify-between md:justify-start md:gap-2 text-xs md:text-sm text-gray-700 font-medium">
                          <span>
                            Total{quantity > 1 ? ` (${quantity} items)` : ""}:
                          </span>
                          <span className="text-sm md:text-base font-bold text-[#691110] inline-flex items-center">
                            {currency}
                            {convertPrice(lineTotalPrice)}
                          </span>
                        </div>
                      )}
                    <div className="flex items-center gap-2 md:gap-3 justify-center md:justify-start w-full">
                      <button
                        type="submit"
                        disabled={isCurrentOptionSoldOut}
                        className={`flex-1 md:flex-none w-full md:w-auto px-5 md:px-8 py-2.5 md:py-3 rounded-lg md:rounded-xl text-base md:text-lg font-bold shadow-lg transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 ${
                          !isCurrentOptionSoldOut && missingOption
                            ? "bg-gray-900 hover:bg-gray-800 text-white"
                            : "bg-gradient-to-r from-[#691110] to-red-700 hover:from-red-800 hover:to-red-600 text-white"
                        }`}
                      >
                        {ctaLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => addToWishlist(productData._id)}
                        aria-label={
                          isWishlisted
                            ? "Remove from Wishlist"
                            : "Add to Wishlist"
                        }
                        aria-pressed={isWishlisted}
                        title={
                          isWishlisted
                            ? "Remove from Wishlist"
                            : "Add to Wishlist"
                        }
                        className={`p-2.5 md:p-3 rounded-lg md:rounded-xl border-2 transition-all flex items-center justify-center shrink-0 cursor-pointer ${
                          isWishlisted
                            ? "border-red-600 bg-red-50 text-red-600"
                            : "border-gray-300 bg-white text-gray-500 hover:border-gray-400"
                        }`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill={isWishlisted ? "currentColor" : "none"}
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          aria-hidden="true"
                          className="w-5 h-5 md:w-6 md:h-6"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Trust Indicators */}
              <div className="border-t pt-6 mt-4 text-sm text-gray-600 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-green-50 p-2 rounded-full">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                      aria-hidden="true"
                      className="w-5 h-5 text-green-600"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z"
                      />
                    </svg>
                  </div>
                  <p className="font-medium">100% Original Product</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="bg-blue-50 p-2 rounded-full">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                      aria-hidden="true"
                      className="w-5 h-5 text-blue-600"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                      />
                    </svg>
                  </div>
                  <p className="font-medium">Secure Online Payment</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="bg-orange-50 p-2 rounded-full">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                      aria-hidden="true"
                      className="w-5 h-5 text-orange-600"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium">
                      {productData.preorder && !productData.soldOut
                        ? "Preorder: ships once item becomes available"
                        : productData.extendedProductionTime
                          ? "15 working days production time"
                          : !isHairProduct
                            ? "7-10 working days production time"
                            : "Delivery in 3-5 working days"}
                    </p>
                    <Link
                      to="/shipping-policy"
                      className="text-xs text-[#691110] underline hover:text-red-700"
                    >
                      Shipping & delivery policy
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="text-center pt-10 text-sm text-gray-500">
            Aesthesia- Where women see themselves again.
          </p>
        </div>

        {/* Buy Pieces Separately Showcase Strip */}
        {showPiecesShowcase && (
          <SetPiecesShowcase
            product={productData}
            pieceOptions={pieceOptions}
            selectedPiece={selectedPiece}
            currency={currency}
            convertPrice={convertPrice}
            onSelectPiece={handleShowcaseSelectPiece}
          />
        )}

        {/* Description & Size Guide Tabs */}
        <div
          ref={descriptionSectionRef}
          id="description"
          className="max-w-6xl mx-auto mt-12 bg-white rounded-2xl shadow-lg p-6 sm:p-8 scroll-mt-32"
        >
          <div
            role="tablist"
            aria-label="Product information tabs"
            className="flex gap-6 border-b border-gray-200 mb-6"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={tab.id === activeTab}
                aria-controls={`tabpanel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 -mb-px text-base sm:text-lg font-medium cursor-pointer border-b-2 transition-colors ${
                  tab.id === activeTab
                    ? "text-[#691110] border-[#691110]"
                    : "text-gray-600 border-transparent hover:text-gray-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div
            id={`tabpanel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            className="text-gray-600 text-base sm:text-lg leading-relaxed"
          >
            {renderTabContent()}
          </div>
        </div>

        {/* Reviews */}
        <div
          id="reviews-section"
          className="max-w-6xl mx-auto px-4 mt-12 scroll-mt-32"
        >
          <ProductReview reviews={displayedReviews} />
        </div>

        {/* Related Products */}
        <div className="max-w-6xl mx-auto px-4 mt-12 pb-32 md:pb-0">
          <RelatedProducts
            section={productData.section}
            sectionId={productData.sectionId}
            isSingleDrop={Boolean(
              productData.isSingleDrop || !productData.section,
            )}
            currentProductId={productData._id}
          />
        </div>
      </div>

      <ProductImageLightbox
        isOpen={Boolean(lightboxMode)}
        images={
          activeLightboxMode === "size-guide" ? sizeGuideImages : productImages
        }
        currentIndex={
          activeLightboxMode === "size-guide" ? 0 : activeImageIndex
        }
        productName={
          activeLightboxMode === "size-guide"
            ? "Aesthesia Size Guide"
            : activeOption.isIndividualPiece
              ? `${productData.name} — ${activeOption.pieceLabel}`
              : productData.name
        }
        onClose={closeLightboxModal}
        onSelectIndex={
          activeLightboxMode === "size-guide"
            ? noopSelectIndex
            : setSelectedImageIndex
        }
      />

      <AddedToCartModal
        summary={addedToCartSummary}
        currency={currency}
        convertPrice={convertPrice}
        onContinueShopping={closeAddedModal}
        onGoToCart={() => {
          setAddedToCartSummary(null);
          navigate("/cart");
        }}
      />
    </div>
  );
};

export default Product;
