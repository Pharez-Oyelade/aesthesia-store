import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MdOutlineClose, MdOutlineSearch } from "react-icons/md";
import { LuArrowRight, LuClock, LuSparkles } from "react-icons/lu";
import { shopContext } from "../context/ShopContext";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import {
  buildCollectionTree,
  getCollectionHierarchyForProduct,
  getCollectionUrl,
} from "../utils/collectionHelpers";
import {
  clearRecentSearches,
  getRecentSearches,
  saveRecentSearch,
  searchCatalog,
} from "../utils/searchHelpers";
import { getProductCardPricing } from "../utils/setPieceHelpers";
import { getProductUrl } from "../utils/productSlugHelpers";

const MobileDrawerSearch = ({ isOpen, onClose, children }) => {
  const {
    products,
    collection,
    currency,
    convertPrice,
    setSearch,
    setShowSearch,
    navigate,
  } = useContext(shopContext);

  const [query, setQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() =>
    getRecentSearches(),
  );
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setIsFocused(false);
    } else {
      setRecentSearches(getRecentSearches());
    }
  }, [isOpen]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;

  const { topLevel } = useMemo(
    () => buildCollectionTree(collection),
    [collection],
  );

  const quickCollections = useMemo(
    () => [...topLevel].reverse().slice(0, 3),
    [topLevel],
  );

  const results = useMemo(
    () =>
      searchCatalog({
        query: trimmedQuery,
        products,
        collections: collection,
        productLimit: 6,
        collectionLimit: 4,
      }),
    [trimmedQuery, products, collection],
  );

  const commitSearchToCollectionPage = (searchTerm = trimmedQuery) => {
    const clean = String(searchTerm || "").trim();
    if (!clean) return;
    setRecentSearches(saveRecentSearch(clean));
    setSearch(clean);
    setShowSearch(true);
    onClose();
    navigate("/collection");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!trimmedQuery) {
      inputRef.current?.focus();
      return;
    }
    commitSearchToCollectionPage(trimmedQuery);
  };

  const handleClear = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  const handleSelectProduct = (product) => {
    if (trimmedQuery) {
      setRecentSearches(saveRecentSearch(trimmedQuery));
    }
    onClose();
    navigate(getProductUrl(product));
  };

  const handleSelectCollection = (url) => {
    if (trimmedQuery) {
      setRecentSearches(saveRecentSearch(trimmedQuery));
    }
    onClose();
    navigate(url);
  };

  const hasAnyResults =
    results.matchedCollections.length > 0 ||
    results.matchedProducts.length > 0 ||
    results.includesSingleDrops;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Sticky Search Input */}
      <form onSubmit={handleSubmit} className="px-5 pt-4 pb-2 shrink-0">
        <div className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 rounded-xl bg-gray-100 border border-transparent focus-within:border-gray-300 focus-within:bg-white transition">
          <MdOutlineSearch className="text-gray-500 text-lg shrink-0" />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onFocus={() => setIsFocused(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pieces, colors, collections..."
            aria-label="Search pieces and collections"
            className="w-full bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400 py-1"
          />
          {hasQuery && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer transition"
              >
                <MdOutlineClose className="text-base" />
              </button>
              <button
                type="submit"
                aria-label="View all search results"
                className="p-1.5 rounded-lg bg-[#691110] hover:bg-red-800 text-white cursor-pointer transition"
              >
                <LuArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Scrollable Body: Live Predictive Results OR Standard Nav */}
      <div className="flex-1 overflow-y-auto px-5 py-3 flex flex-col gap-1">
        {hasQuery ? (
          hasAnyResults ? (
            <div className="flex flex-col gap-5 pb-4">
              {/* Matching Collections / Subcollections / Single Drops */}
              {(results.matchedCollections.length > 0 ||
                results.includesSingleDrops) && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Collections
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {results.includesSingleDrops && (
                      <button
                        type="button"
                        onClick={() => handleSelectCollection("/single-drops")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-[#691110] cursor-pointer hover:bg-amber-100/70 transition"
                      >
                        <LuSparkles className="w-3 h-3" />
                        <span>Single Drops</span>
                      </button>
                    )}
                    {results.matchedCollections.map((col) => (
                      <button
                        key={col._id}
                        type="button"
                        onClick={() => handleSelectCollection(col.url)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-medium text-gray-800 cursor-pointer transition text-left"
                      >
                        {col.parentName && (
                          <span className="text-gray-400">
                            {col.parentName} /
                          </span>
                        )}
                        <span>{col.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Products */}
              {results.matchedProducts.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      Products
                    </p>
                    <span className="text-[11px] text-gray-400">
                      {results.totalProductMatches} match
                      {results.totalProductMatches === 1 ? "" : "es"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {results.matchedProducts.map((item) => {
                      const isDrop = Boolean(item.isSingleDrop || !item.section);
                      const { parent, subcollection } =
                        getCollectionHierarchyForProduct(item, collection);
                      const label = isDrop
                        ? "Single Drop"
                        : subcollection && parent
                          ? `${parent.name} / ${subcollection.name}`
                          : parent?.name || item.section;
                      const cardPricing = getProductCardPricing(item);
                      const effectivePrice = cardPricing.lowestOptionPrice;

                      return (
                        <button
                          key={item._id}
                          type="button"
                          onClick={() => handleSelectProduct(item)}
                          className="w-full flex items-center gap-3 p-2 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-gray-100/80 transition text-left cursor-pointer"
                        >
                          <div className="w-12 h-14 rounded-lg overflow-hidden bg-gray-200 shrink-0">
                            {item.image?.[0]?.url && (
                              <img
                                src={getOptimizedUrl(item.image[0].url, 120)}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate mt-0.5">
                              {label}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs font-bold text-[#691110]">
                                {cardPricing.showFromPrefix ? "From " : ""}
                                {currency}
                                {convertPrice(effectivePrice)}
                              </span>
                              {!cardPricing.showFromPrefix &&
                                item.onSale &&
                                Number(item.salePrice) > 0 && (
                                  <span className="text-[10px] text-gray-400 line-through">
                                    {currency}
                                    {convertPrice(item.price)}
                                  </span>
                                )}
                              {item.soldOut && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                  Sold Out
                                </span>
                              )}
                            </div>
                          </div>
                          <LuArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* View All Matching Products CTA */}
              {results.totalProductMatches > 0 && (
                <button
                  type="button"
                  onClick={() => commitSearchToCollectionPage(trimmedQuery)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                >
                  <span>
                    View all {results.totalProductMatches} result
                    {results.totalProductMatches === 1 ? "" : "s"}
                  </span>
                  <LuArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="py-10 px-4 text-center flex flex-col items-center">
              <p className="text-sm font-semibold text-gray-800">
                No pieces found for "{trimmedQuery}"
              </p>
              <p className="text-xs text-gray-500 mt-1 mb-5">
                Try another product name, color, or collection.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Reset search
                </button>
                <Link
                  to="/collection"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#691110] text-white text-xs font-semibold hover:bg-red-800"
                >
                  Browse Collections
                </Link>
              </div>
            </div>
          )
        ) : (
          <>
            {/* Quick Discovery Panel when focused & empty */}
            {isFocused &&
              (recentSearches.length > 0 || quickCollections.length > 0) && (
                <div className="mb-3 pb-3 border-b border-gray-100 flex flex-col gap-3">
                  {recentSearches.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                          Recent Searches
                        </span>
                        <button
                          type="button"
                          onClick={() => setRecentSearches(clearRecentSearches())}
                          className="text-[11px] text-gray-400 hover:text-gray-700 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setQuery(term);
                              inputRef.current?.focus();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-xs text-gray-700 cursor-pointer transition"
                          >
                            <LuClock className="w-3 h-3 text-gray-400" />
                            <span>{term}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1.5">
                      Quick Jump
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectCollection("/single-drops")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-medium text-[#691110] cursor-pointer"
                      >
                        {/* <LuSparkles className="w-3 h-3" /> */}
                        <span>Single Drops</span>
                      </button>
                      {quickCollections.map((col) => (
                        <button
                          key={col._id}
                          type="button"
                          onClick={() =>
                            handleSelectCollection(
                              getCollectionUrl(col, collection),
                            )
                          }
                          className="px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-xs text-gray-700 cursor-pointer transition"
                        >
                          {col.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            {children}
          </>
        )}
      </div>
    </div>
  );
};

export default MobileDrawerSearch;
