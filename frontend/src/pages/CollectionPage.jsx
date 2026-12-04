import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { BeatLoader } from "react-spinners";
import { shopContext } from "../context/ShopContext";
import Title from "../components/Title";
import {
  buildCollectionTree,
  findCollectionFromRoute,
  getCollectionBannerUrl,
  getCollectionUrl,
  isProductDirectlyInCollection,
  isProductInCollectionOrSub,
  resolveProductCollection,
} from "../utils/collectionHelpers";

const CollectionPage = () => {
  const { sectionName, subSectionName } = useParams();
  const { collection, collectionsLoading, products, convertPrice, currency } =
    useContext(shopContext);
  const [loading, setLoading] = useState(true);
  const [activeSubFilter, setActiveSubFilter] = useState("all");
  const [currentSlide, setCurrentSlide] = useState(0);
  const navigate = useNavigate();

  const { collectionData, parentCollection, childSubcollections } = useMemo(
    () => findCollectionFromRoute({ sectionName, subSectionName }, collection),
    [sectionName, subSectionName, collection],
  );

  const siblingSubcollections = useMemo(() => {
    if (!parentCollection) return [];
    const { childrenByParentId } = buildCollectionTree(collection);
    return childrenByParentId.get(String(parentCollection._id)) || [];
  }, [parentCollection, collection]);

  useEffect(() => {
    setActiveSubFilter("all");
    setCurrentSlide(0);
  }, [sectionName, subSectionName]);

  useEffect(() => {
    if (!collection) return;

    if (collectionsLoading === false || collection.length > 0) {
      setLoading(false);
    }

    const timeout = setTimeout(() => {
      setLoading(false);
    }, 2000);

    return () => clearTimeout(timeout);
  }, [collection, collectionsLoading, sectionName, subSectionName]);

  // All non-single-drop products belonging to this collection (including subcollections if parent)
  const allMatchingProducts = useMemo(() => {
    if (!collectionData || !Array.isArray(products)) return [];
    return products.filter((item) => {
      if (item.isSingleDrop) return false;
      return parentCollection
        ? isProductDirectlyInCollection(item, collectionData, collection)
        : isProductInCollectionOrSub(item, collectionData, collection);
    });
  }, [products, collectionData, parentCollection, collection]);

  const directProductsCount = useMemo(() => {
    if (!collectionData) return 0;
    return allMatchingProducts.filter((item) =>
      isProductDirectlyInCollection(item, collectionData, collection),
    ).length;
  }, [allMatchingProducts, collectionData, collection]);

  const subcollectionCounts = useMemo(() => {
    const counts = new Map();
    for (const sub of childSubcollections) {
      counts.set(
        String(sub._id),
        allMatchingProducts.filter((item) =>
          isProductDirectlyInCollection(item, sub, collection),
        ).length,
      );
    }
    return counts;
  }, [childSubcollections, allMatchingProducts, collection]);

  const displayedProducts = useMemo(() => {
    if (activeSubFilter === "all") return allMatchingProducts;
    if (activeSubFilter === "__DIRECT__") {
      return allMatchingProducts.filter((item) =>
        isProductDirectlyInCollection(item, collectionData, collection),
      );
    }
    const targetSub = childSubcollections.find(
      (s) => String(s._id) === String(activeSubFilter),
    );
    if (!targetSub) return allMatchingProducts;
    return allMatchingProducts.filter((item) =>
      isProductDirectlyInCollection(item, targetSub, collection),
    );
  }, [
    activeSubFilter,
    allMatchingProducts,
    childSubcollections,
    collectionData,
    collection,
  ]);

  useEffect(() => {
    setCurrentSlide(0);
  }, [activeSubFilter]);

  // Carousel timer
  useEffect(() => {
    if (displayedProducts.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % displayedProducts.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [displayedProducts.length]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <BeatLoader color="#b90606" />
      </div>
    );
  }

  if (!collectionData) {
    return (
      <div className="w-full m-0 min-h-screen flex flex-col items-center justify-center">
        <h2 className="text-2xl font-bold mb-4">Collection Not Found</h2>
        <button
          onClick={() => navigate("/collection")}
          className="px-6 py-2 bg-black text-white hover:bg-gray-800 transition-colors cursor-pointer"
        >
          Browse Collections
        </button>
      </div>
    );
  }

  const heroBannerUrl = getCollectionBannerUrl(
    collectionData,
    parentCollection,
    allMatchingProducts,
    collection,
  );
  const activeSlideProduct =
    displayedProducts[currentSlide] || displayedProducts[0] || null;
  const activeSubObj = childSubcollections.find(
    (s) => String(s._id) === String(activeSubFilter),
  );

  return (
    <div className="min-h-screen">
      {heroBannerUrl ? (
        <div className="px-4 sm:px-10 lg:px-10 pb-6">
          <div className="w-full min-h-[60vh] md:h-[70vh] mt-4 md:mt-8 rounded-3xl md:rounded-[2.5rem] flex flex-col md:flex-row items-center relative overflow-hidden shadow-2xl border border-gray-100 group">
            {/* Background Image (Collection Banner or Inherited Parent Banner) */}
            <div className="absolute inset-0 z-0 bg-gray-50">
              <img
                src={heroBannerUrl}
                alt={collectionData.name}
                className="w-full h-full object-cover object-center opacity-90 transition-transform duration-1000 md:group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-b md:bg-gradient-to-r from-white/85 via-white/80 to-black/20 md:to-transparent"></div>
            </div>

            {/* Text Section (Left) */}
            <div className="text-center md:text-left flex flex-col items-center md:items-start z-10 w-full md:w-[60%] lg:w-[55%] px-6 md:px-12 lg:px-20 relative h-full justify-center pt-10 pb-40 md:pb-0 md:py-0">
              <div className="inline-block px-4 py-1.5 mb-4 md:mb-6 border border-gray-200 bg-white/60 backdrop-blur-md text-gray-900 rounded-full text-xs font-bold tracking-widest uppercase shadow-sm">
                {parentCollection
                  ? `${parentCollection.name} · Subcollection`
                  : collectionData.name}
              </div>
              <h1 className="outfit-bold text-3xl sm:text-4xl md:text-5xl lg:text-6xl tracking-tight text-gray-900 mb-3 md:mb-5 leading-[1.1] capitalize max-w-full md:max-w-xl">
                {collectionData.bannerText || collectionData.name}
              </h1>
              {collectionData.tagline && (
                <p className="text-base sm:text-lg md:text-xl text-gray-800 font-light tracking-wide mb-6 md:mb-8 max-w-md drop-shadow-sm">
                  {collectionData.tagline}
                </p>
              )}
            </div>

            {/* Floating Product Card Carousel (Right/Bottom) */}
            {activeSlideProduct && (
              <div
                onClick={() => navigate(`/product/${activeSlideProduct._id}`)}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:bottom-12 md:right-12 z-20 bg-white/85 backdrop-blur-lg p-3 md:p-4 rounded-[2rem] shadow-2xl flex items-center gap-4 w-[90%] sm:w-[400px] md:w-[380px] lg:w-[420px] border border-white/60 group/card cursor-pointer hover:bg-white transition-colors duration-300"
              >
                <div className="w-32 h-32 rounded-2xl overflow-hidden flex-shrink-0 p-2 flex items-center justify-center">
                  <img
                    key={activeSlideProduct._id}
                    src={activeSlideProduct.image?.[0]?.url}
                    alt={activeSlideProduct.name}
                    className="w-full h-full object-cover mix-blend-multiply group-hover/card:scale-110 transition-transform duration-500 rounded-2xl"
                  />
                </div>
                <div className="flex flex-col justify-center flex-1 pr-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="px-2 py-0.5 bg-gray-900 text-white text-[10px] uppercase font-bold rounded-sm tracking-wider">
                      Featured
                    </span>
                    {displayedProducts.length > 1 && (
                      <div className="flex gap-1.5">
                        {displayedProducts.slice(0, 5).map((_, idx) => (
                          <div
                            key={idx}
                            className={`w-1.5 h-1.5 rounded-full transition-colors ${idx === currentSlide % 5 ? "bg-gray-900" : "bg-gray-300"}`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <h3 className="outfit-bold text-gray-900 text-base md:text-lg lg:text-xl line-clamp-1">
                    {activeSlideProduct.name}
                  </h3>
                  <p className="text-gray-600 text-xs md:text-sm mt-0.5 mb-2 md:mb-3 line-clamp-2 leading-snug">
                    {activeSlideProduct.tagline ||
                      "Discover this collection highlight."}
                  </p>
                  <div className="flex justify-between items-center w-full mt-1">
                    <span className="outfit-bold text-gray-900 text-sm md:text-base">
                      {currency}
                      {convertPrice(
                        activeSlideProduct.salePrice ||
                          activeSlideProduct.price,
                      )}
                    </span>
                    <button className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-black text-white flex items-center justify-center hover:bg-gray-800 transition-all group-hover/card:-rotate-45 shrink-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-4 h-4 md:w-5 md:h-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <div className="container mx-auto px-4 py-8">
        {/* Hierarchical Breadcrumb */}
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
          {parentCollection && (
            <>
              <span aria-hidden="true">/</span>
              <Link
                to={getCollectionUrl(parentCollection, collection)}
                className="hover:text-[#691110] transition-colors"
              >
                {parentCollection.name}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-gray-900 font-medium">
            {collectionData.name}
          </span>
        </nav>

        <Title title={collectionData.name} />

        {collectionData.story && (
          <div className="mb-10 max-w-3xl mx-auto">
            <p className="text-center text-gray-700 leading-relaxed">
              {collectionData.story}
            </p>
          </div>
        )}

        {/* Sibling Subcollection Switcher (when viewing a subcollection) */}
        {parentCollection && (
          <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
            <Link
              to={getCollectionUrl(parentCollection, collection)}
              className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border border-gray-300 text-gray-700 hover:border-black hover:text-black transition"
            >
              &larr; All {parentCollection.name}
            </Link>
            {siblingSubcollections.map((sib) => {
              const isCurrent = String(sib._id) === String(collectionData._id);
              return (
                <Link
                  key={sib._id}
                  to={getCollectionUrl(sib, collection)}
                  className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition ${
                    isCurrent
                      ? "bg-[#691110] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {sib.name}
                </Link>
              );
            })}
          </div>
        )}

        {/* Subcollections Showcase & Filter Tabs (when viewing a parent collection with subcollections) */}
        {childSubcollections.length > 0 && (
          <div className="mb-10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm sm:text-base font-bold uppercase tracking-wider text-gray-800">
                Subcollections in {collectionData.name}
              </h2>
              <span className="text-xs text-gray-500">
                {childSubcollections.length} subcollection
                {childSubcollections.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
              {childSubcollections.map((sub) => {
                const subImg = getCollectionBannerUrl(
                  sub,
                  collectionData,
                  allMatchingProducts,
                  collection,
                );
                const count = subcollectionCounts.get(String(sub._id)) || 0;
                return (
                  <Link
                    key={sub._id}
                    to={getCollectionUrl(sub, collection)}
                    className="group relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-50 aspect-[4/3] shadow-sm hover:shadow-md transition"
                  >
                    {subImg ? (
                      <img
                        src={subImg}
                        alt={sub.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                      <p className="font-semibold text-sm sm:text-base leading-tight">
                        {sub.name}
                      </p>
                      <p className="text-[11px] text-white/80 mt-0.5">
                        {count} piece{count === 1 ? "" : "s"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Interactive Filter Chips for Rolled-Up Products */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-gray-200 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSubFilter("all")}
                  className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer ${
                    activeSubFilter === "all"
                      ? "bg-[#691110] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  All ({allMatchingProducts.length})
                </button>
                {childSubcollections.map((sub) => {
                  const count = subcollectionCounts.get(String(sub._id)) || 0;
                  const isActive =
                    String(activeSubFilter) === String(sub._id);
                  return (
                    <button
                      key={sub._id}
                      type="button"
                      onClick={() => setActiveSubFilter(String(sub._id))}
                      className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer ${
                        isActive
                          ? "bg-[#691110] text-white shadow-sm"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {sub.name} ({count})
                    </button>
                  );
                })}
                {directProductsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveSubFilter("__DIRECT__")}
                    className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer ${
                      activeSubFilter === "__DIRECT__"
                        ? "bg-[#691110] text-white shadow-sm"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    More in {collectionData.name} ({directProductsCount})
                  </button>
                )}
              </div>

              {activeSubObj && (
                <Link
                  to={getCollectionUrl(activeSubObj, collection)}
                  className="text-xs sm:text-sm font-semibold text-[#691110] hover:underline"
                >
                  View {activeSubObj.name} page &rarr;
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Display products grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {displayedProducts.map((product) => {
            const productCol = resolveProductCollection(product, collection);
            const showSubBadge =
              !parentCollection &&
              activeSubFilter === "all" &&
              productCol?.parentSection;

            return (
              <div
                key={product._id}
                onClick={() => navigate(`/product/${product._id}`)}
                className="cursor-pointer group"
              >
                <div className="aspect-[3/4] w-full overflow-hidden bg-gray-200 group-hover:opacity-75 rounded-2xl relative">
                  <img
                    src={product.image?.[0]?.url}
                    alt={product.name}
                    className="h-full w-full object-cover object-center"
                  />
                  {showSubBadge && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-xs text-[11px] font-semibold text-gray-800 shadow-xs">
                      {productCol.name}
                    </span>
                  )}
                </div>
                <div className="mt-4 flex justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-gray-900">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {product.tagline}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-gray-900 shrink-0">
                    {product.onSale ? (
                      <>
                        <span className="line-through text-xs text-gray-400">
                          {currency}
                          {convertPrice(product.price)}
                        </span>
                        <span className="pl-2">
                          {currency}
                          {convertPrice(product.salePrice)}
                        </span>
                      </>
                    ) : (
                      <span>
                        {currency}
                        {convertPrice(product.price)}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {displayedProducts.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">
              No products available in this collection yet.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CollectionPage;
