import React, { useContext, useState, useEffect, useMemo } from "react";
import { BeatLoader } from "react-spinners";
import FeaturedGrid from "../components/FeaturedGrid";
import Title from "../components/Title";
import { shopContext } from "../context/ShopContext";
import { assets } from "../assets/assets";
import ProductItem from "../components/ProductItem";
import SortSelect from "../components/SortSelect";
import {
  buildCollectionTree,
  isProductInCollectionOrSub,
} from "../utils/collectionHelpers";
import { scoreProductMatch } from "../utils/searchHelpers";
import { getProductCardPricing } from "../utils/setPieceHelpers";

const PRODUCTS_PER_PAGE = 20;
const SINGLE_DROP_FILTER = "__SINGLE_DROP__";

const Collection = () => {
  const { products, productsLoading, search, showSearch, collection } =
    useContext(shopContext);
  const [showFilter, setShowFilter] = useState(false);
  const [filterProducts, setFilterProducts] = useState([]);
  const [sectionFilter, setSectionFilter] = useState([]);
  const [sortType, setSortType] = useState("relevant");
  const [currentPage, setCurrentPage] = useState(1);

  const { topLevel, byId, childrenByParentId } = useMemo(
    () => buildCollectionTree(collection),
    [collection],
  );

  // const [loading, setLoading] = useState(true);

  // pagination
  const totalPages = Math.ceil(filterProducts.length / PRODUCTS_PER_PAGE);
  const startIdx = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const endIdx = startIdx + PRODUCTS_PER_PAGE;
  const paginatedProducts = filterProducts.slice(startIdx, endIdx);

  // Handle page change
  const goToPage = (page) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  // toggle logic for section filter
  const toggleSection = (e) => {
    if (sectionFilter.includes(e.target.value)) {
      setSectionFilter((prev) =>
        prev.filter((item) => item !== e.target.value)
      );
    } else {
      setSectionFilter((prev) => [...prev, e.target.value]);
    }
  };

  // const applyFilter = () => {
  //   let filtered = products.slice();
  //   if (showSearch && search) {
  //     filtered = filtered.filter(
  //       (item) =>
  //         item.name.toLowerCase().includes(search.toLowerCase()) ||
  //         item.section.toLowerCase().includes(search.toLowerCase())
  //     );
  //   }
  //   if (sectionFilter.length > 0) {
  //     filtered = filtered.filter((item) =>
  //       sectionFilter.includes(item.section)
  //     );
  //   }
  //   setFilterProducts(filtered);
  // };

  // const sortProduct = () => {
  //   let fpCopy = filterProducts.slice();
  //   switch (sortType) {
  //     case "lowest-highest":
  //       fpCopy.sort((a, b) => a.price - b.price);
  //       setFilterProducts(fpCopy);
  //       break;
  //     case "highest-lowest":
  //       fpCopy.sort((a, b) => b.price - a.price);
  //       setFilterProducts(fpCopy);
  //       break;
  //     default:
  //       applyFilter();
  //       break;
  //   }
  // };

  // useEffect(() => {
  //   applyFilter();
  // }, [sectionFilter, search, showSearch, products]);

  // useEffect(() => {
  //   sortProduct();
  // }, [sortType]);

  useEffect(() => {
    let filtered = products.slice().reverse();
    if (showSearch && search) {
      filtered = filtered.filter(
        (item) => scoreProductMatch(item, search, collection) > 0,
      );
    }
    if (sectionFilter.length > 0) {
      filtered = filtered.filter((item) => {
        const isDrop = Boolean(item.isSingleDrop || !item.section);
        if (isDrop) {
          return sectionFilter.includes(SINGLE_DROP_FILTER);
        }
        return sectionFilter.some((selectedId) => {
          if (selectedId === SINGLE_DROP_FILTER) return false;
          const targetCol = byId.get(String(selectedId));
          if (!targetCol) {
            return (
              String(item.section || "").toLowerCase() ===
              String(selectedId).toLowerCase()
            );
          }
          return isProductInCollectionOrSub(item, targetCol, collection);
        });
      });
    }

    // Sort after filtering
    switch (sortType) {
      case "lowest-highest":
        filtered.sort(
          (a, b) =>
            getProductCardPricing(a).lowestOptionPrice -
            getProductCardPricing(b).lowestOptionPrice,
        );
        break;
      case "highest-lowest":
        filtered.sort(
          (a, b) =>
            getProductCardPricing(b).lowestOptionPrice -
            getProductCardPricing(a).lowestOptionPrice,
        );
        break;
      default:
        break;
    }

    setFilterProducts(filtered);
    setCurrentPage(1);
  }, [sectionFilter, search, showSearch, products, sortType, collection, byId]);

  if (productsLoading && (!products || products.length === 0)) {
    return (
      <div className="flex justify-center items-center min-h-[40vh]">
        <BeatLoader color="#b90606" />
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-white to-gray-100 min-h-screen py-0 ">
      {/* <div className="w-full h-[30vh] overflow-hidden">
        <img src={assets.aesthesia_sale} alt="" className="w-full" />
      </div> */}

      <div className="max-w-7xl mx-auto px-5 pt-5 flex flex-col md:flex-row gap-8">
        {/* FILTER OPTIONS */}
        <aside className="w-full md:w-64 bg-white rounded-xl shadow-xs p-6 mb-0 md:mb-0">
          <p
            onClick={() => setShowFilter(!showFilter)}
            className="my-2 text-xl flex items-center cursor-pointer gap-2 font-semibold text-gray-800"
          >
            FILTERS
            <img
              src={assets.dropdown_icon}
              alt=""
              className={`h-3 md:hidden ${showFilter ? "rotate-90" : ""}`}
            />
          </p>
          {/* SECTION FILTER */}
          <div
            className={`border-t border-gray-200 pt-4 mt-4 ${
              showFilter ? "" : "hidden"
            } md:block`}
          >
            <p className="mb-3 text-sm font-medium text-gray-700">
              COLLECTIONS
            </p>
            <div className="flex flex-col gap-3 text-sm font-light text-gray-700">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="section-single-drop"
                  value={SINGLE_DROP_FILTER}
                  checked={sectionFilter.includes(SINGLE_DROP_FILTER)}
                  onChange={toggleSection}
                />
                <label htmlFor="section-single-drop">Single Drops</label>
              </div>
              {topLevel.map((parent, index) => {
                const subcols = childrenByParentId.get(String(parent._id)) || [];
                const parentId = String(parent._id);
                const inputId = `section-${index}-${String(parent.name).replace(
                  /\s+/g,
                  "-",
                )}`;
                return (
                  <div key={parent._id ?? index} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={inputId}
                        value={parentId}
                        checked={sectionFilter.includes(parentId)}
                        onChange={toggleSection}
                      />
                      <label htmlFor={inputId} className="font-normal">
                        {parent.name}
                      </label>
                    </div>
                    {subcols.length > 0 && (
                      <div className="pl-5 flex flex-col gap-1.5 border-l border-gray-200 ml-1.5">
                        {subcols.map((sub, subIdx) => {
                          const subId = String(sub._id);
                          const subInputId = `subsection-${index}-${subIdx}`;
                          return (
                            <div
                              key={sub._id ?? subIdx}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="checkbox"
                                id={subInputId}
                                value={subId}
                                checked={sectionFilter.includes(subId)}
                                onChange={toggleSection}
                              />
                              <label
                                htmlFor={subInputId}
                                className="text-xs text-gray-600"
                              >
                                {sub.name}
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
        {/* RIGHT SIDE */}
        <main className="flex-1 pb-10">
          <div className="flex sm:flex-row justify-between items-center mb-8 gap-4">
            <div className="text-lg sm:text-2xl ">
              <Title text1={"ALL"} text2={"Collections"} />
            </div>

            {/* PRODUCT SORT */}

            <SortSelect sortType={sortType} setSortType={setSortType} />
          </div>
          {/* MAP PRODUCTS */}
          {paginatedProducts.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {paginatedProducts.map((item, index) => (
                <ProductItem
                  key={item._id || index}
                  id={item._id}
                  slug={item.slug}
                  name={item.name}
                  price={item.price}
                  image={item.image}
                  bestseller={item.bestseller}
                  preorder={item.preorder}
                  onSale={item.onSale}
                  soldOut={item.soldOut}
                  salePrice={item.salePrice}
                  sellPiecesSeparately={item.sellPiecesSeparately}
                  setPieces={item.setPieces}
                  isSingleDrop={Boolean(item.isSingleDrop || !item.section)}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl p-12 text-center text-gray-500">
              No matching products found.
            </div>
          )}
          {/* ........PAGINATION CONTROLS......... */}
          {totalPages > 1 && (
            <div className="flex justify-center mt-10 gap-2">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-4 py-2 border rounded-lg bg-white shadow disabled:opacity-50 hover:bg-gray-100"
              >
                Prev
              </button>
              {[...Array(totalPages)].map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => goToPage(idx + 1)}
                  className={`px-4 py-2 border rounded-lg bg-white shadow hover:bg-red-100 transition-all duration-150 ${
                    currentPage === idx + 1
                      ? "bg-red-600 text-gray-300 border-red-600 font-bold"
                      : ""
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-4 py-2 border rounded-lg bg-white shadow disabled:opacity-50 hover:bg-gray-100"
              >
                Next
              </button>
            </div>
          )}
        </main>
      </div>
      <div className="text-center text-3xl mt-20">
        <Title text1={"FEATURED"} text2={"COLLECTIONS"} />
      </div>
      <div className="max-w-7xl mx-auto my-8 pb-10">
        <FeaturedGrid />
      </div>
    </div>
  );
};

export default Collection;
