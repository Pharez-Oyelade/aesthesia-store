import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BeatLoader } from "react-spinners";
import { shopContext } from "../context/ShopContext";
import Title from "../components/Title";
import ProductItem from "../components/ProductItem";
import SortSelect from "../components/SortSelect";
import { getProductCardPricing } from "../utils/setPieceHelpers";

const PRODUCTS_PER_PAGE = 20;

const getEffectivePrice = (product) =>
  getProductCardPricing(product).lowestOptionPrice;

const SingleDrops = () => {
  const { products, productsLoading } = useContext(shopContext);
  const [dropProducts, setDropProducts] = useState([]);
  const [sortType, setSortType] = useState("relevant");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const filtered = [...products]
      .filter((item) => Boolean(item.isSingleDrop || !item.section))
      .reverse();

    switch (sortType) {
      case "lowest-highest":
        filtered.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
        break;
      case "highest-lowest":
        filtered.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
        break;
      default:
        break;
    }

    setDropProducts(filtered);
    setCurrentPage(1);
  }, [products, sortType]);

  const totalPages = Math.ceil(dropProducts.length / PRODUCTS_PER_PAGE);
  const startIdx = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const paginatedProducts = dropProducts.slice(
    startIdx,
    startIdx + PRODUCTS_PER_PAGE,
  );

  const goToPage = (page) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  if (productsLoading && (!products || products.length === 0)) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <BeatLoader color="#b90606" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-5 pt-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="text-lg sm:text-2xl">
              <Title text1={"SINGLE"} text2={"DROPS"} />
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Standalone releases outside our collections.
            </p>
          </div>
          {dropProducts.length > 0 && (
            <SortSelect sortType={sortType} setSortType={setSortType} />
          )}
        </div>

        {dropProducts.length > 0 ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {paginatedProducts.map((item) => (
                <ProductItem
                  key={item._id}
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
                  isSingleDrop={true}
                />
              ))}
            </div>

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
          </>
        ) : (
          <div className="text-center py-20 bg-gray-50 rounded-2xl border border-gray-100">
            <h2 className="text-xl font-semibold text-gray-800 mb-2">
              No single drops available right now
            </h2>
            <p className="text-gray-500 mb-6 text-sm">
              Explore our curated collections while new standalone drops are on the way.
            </p>
            <Link
              to="/collection"
              className="inline-block px-6 py-2.5 bg-[#691110] text-white rounded-xl font-semibold hover:bg-red-800 transition"
            >
              Browse All Collections
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default SingleDrops;
