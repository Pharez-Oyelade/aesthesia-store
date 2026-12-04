import React, { useContext, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { BeatLoader } from "react-spinners";
import { shopContext } from "../context/ShopContext";
import Title from "./Title";
import ProductItem from "./ProductItem";
import { isHairCollection } from "../utils/collectionHelpers";

const HairSection = () => {
  const { products, collection } = useContext(shopContext);
  const [hairs, sethairs] = useState([]);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // setLatestProducts(products.reverse().slice(0, 10));
    sethairs(
      [...products]
        .filter((item) => isHairCollection(item, collection))
        .reverse()
        .slice(0, 10),
    );
    setLoading(false);
  }, [products, collection]);

  if (loading) {
    return (
      <div className="text-center m-auto my-20">
        <BeatLoader color="#b90606" />
      </div>
    );
  }

  return (
    <div>
      <div className="px-4 sm:px-[5vw] md:px-[7vw] lg:px-[9vw] py-10">
        <div className="text-center  py-8 text-3xl">
          <Title text1={"Hair"} text2={"Collection"} />
          <p className="w-3/4 m-auto text-xs sm:text-sm md:text-base text-gray-600">
            Hair Made Effortless
          </p>
        </div>

        {/* Render Products */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6">
          {hairs.map((lp, index) => (
            <ProductItem
              key={index}
              id={lp._id}
              image={lp.image}
              name={lp.name}
              price={lp.price}
              bestseller={lp.bestseller}
              soldOut={lp.soldOut}
              preorder={lp.preorder}
              onSale={lp.onSale}
              salePrice={lp.salePrice}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default HairSection;
