import React, { useContext, useEffect, useState, memo } from "react";
import { shopContext } from "../context/ShopContext";
import { Link } from "react-router-dom";
import { IoMdHeart } from "react-icons/io";
import { getOptimizedUrl } from "../utils/cloudinaryHelper";
import { getProductCardPricing } from "../utils/setPieceHelpers";
import { getProductUrl } from "../utils/productSlugHelpers";

const ProductItem = memo(
  ({
    id,
    slug,
    image,
    name,
    price,
    bestseller,
    onSale,
    salePrice,
    preorder,
    soldOut,
    isSingleDrop,
    sellPiecesSeparately,
    setPieces,
  }) => {
    const { currency, addToWishlist, wishlist, convertPrice } =
      useContext(shopContext);

    const cardPricing = getProductCardPricing({
      price,
      onSale,
      salePrice,
      sellPiecesSeparately,
      setPieces,
    });

    const [isHovered, setIsHovered] = useState(false);
    const [showImage, setShowImage] = useState(image[0]?.url);

    const handleWishlist = (e) => {
      e.preventDefault();
      addToWishlist(id);
    };

    const isWishlisted = wishlist && wishlist.includes(id);

    useEffect(() => {
      setShowImage(image[0]?.url);
    }, [image]);

    return (
      <Link
        to={getProductUrl({ _id: id, name, slug })}
        className="text-gray-700 cursor-pointer"
      >
        <div className="relative group overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 rounded-3xl">
          {/* Status & Release Badges */}
          <div className="absolute left-2 top-2 z-10 flex flex-col items-start gap-1.5">
            {isSingleDrop && (
              <span className="bg-white/90 backdrop-blur-xs text-xs font-bold px-3 py-1 rounded-full shadow text-gray-900">
                Single Drop
              </span>
            )}
            {bestseller && (
              <span className="bg-yellow-400 text-xs font-bold px-3 py-1 rounded-full shadow text-gray-900">
                Bestseller
              </span>
            )}
            {preorder && (
              <span className="bg-yellow-400 text-xs font-bold px-3 py-1 rounded-full shadow text-gray-900">
                Preorder
              </span>
            )}
            {onSale && (
              <span className="bg-red-500 text-xs font-bold px-3 py-1 rounded-full shadow text-white">
                Sale
              </span>
            )}
            {soldOut && (
              <span className="bg-red-500 text-xs font-bold px-3 py-1 rounded-full shadow text-white">
                Sold Out
              </span>
            )}
          </div>

          {/* <img
            onMouseEnter={() => {
              setIsHovered(true);
              if (image[1]?.url) setShowImage(image[1].url);
            }}
            onMouseLeave={() => {
              setIsHovered(false);
              setShowImage(image[0]?.url);
            }}
            src={getOptimizedUrl(showImage, 320)}
            alt=""
            width="320"
            height="400"
            className={`w-full h-auto ${
              image[1]?.url
                ? ""
                : "hover:scale-115 transition ease-in-out w-full h-auto"
            }`}
          /> */}

          <img
            onMouseEnter={() => {
              setIsHovered(true);
              if (image[1]?.url) setShowImage(image[1].url);
            }}
            onMouseLeave={() => {
              setIsHovered(false);
              setShowImage(image[0]?.url);
            }}
            src={getOptimizedUrl(showImage, 400)}
            alt=""
            width="320"
            height="500"
            className={`w-full aspect-[4/5] object-cover ${
              image[1]?.url ? "" : "hover:scale-115 transition ease-in-out"
            }`}
          />
          <div className="absolute right-2 top-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition">
            <button
              onClick={handleWishlist}
              className={`text-2xl px-3 py-3 rounded-full cursor-pointer ${
                isWishlisted ? "text-red-900" : "text-white"
              }`}
              title={isWishlisted ? "In Wishlist" : "Add to Wishlist"}
            >
              <IoMdHeart />
            </button>
          </div>
        </div>
        <p className="pt-3 pb-1 text-sm">{name}</p>
        {/* <p className="text-sm font-medium flex items-center ">
        {currency}
        {price}
      </p> */}
        <p className="text-sm font-medium flex items-center ">
          {cardPricing.showFromPrefix ? (
            <span className="flex items-center flex-wrap gap-1">
              <span className="text-xs text-gray-500 font-normal">From</span>
              {cardPricing.lowestOptionOnSale && (
                <span className="flex items-center line-through text-gray-400 mr-1">
                  {currency}
                  {convertPrice(cardPricing.lowestOptionBasePrice)}
                </span>
              )}
              <span
                className={`flex items-center ${
                  cardPricing.lowestOptionOnSale
                    ? "text-red-600"
                    : "text-red-900"
                }`}
              >
                {currency}
                {convertPrice(cardPricing.lowestOptionPrice)}
              </span>
            </span>
          ) : onSale ? (
            <span className="flex items-center flex-wrap">
              <span className="flex items-center line-through text-gray-400 mr-2">
                {currency}
                {convertPrice(price)}
              </span>
              <span className="flex items-center   text-red-600">
                {currency}
                {convertPrice(salePrice)}
              </span>
            </span>
          ) : (
            <span className="text-red-900">
              {currency}
              {convertPrice(price)}
            </span>
          )}
        </p>
      </Link>
    );
  },
);

ProductItem.displayName = "ProductItem";

export default ProductItem;
