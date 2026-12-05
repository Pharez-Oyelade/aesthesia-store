import React, { useContext, useEffect, useState } from "react";
import { shopContext } from "../context/ShopContext";
import Title from "./Title";
import ProductItem from "./ProductItem";
import {
  getCollectionHierarchyForProduct,
  isProductDirectlyInCollection,
  isProductInCollectionOrSub,
} from "../utils/collectionHelpers";

const RelatedProducts = ({
  section,
  sectionId,
  currentProductId,
  isSingleDrop = false,
}) => {
  const { products, collection } = useContext(shopContext);
  const [related, setRelated] = useState([]);

  useEffect(() => {
    if (products.length > 0) {
      if (isSingleDrop) {
        const dropMatches = products.filter(
          (item) =>
            item._id !== currentProductId &&
            Boolean(item.isSingleDrop || !item.section),
        );
        setRelated(dropMatches.slice(0, 5));
        return;
      }

      const currentRef = { section, sectionId, isSingleDrop: false };
      const { parent, subcollection } = getCollectionHierarchyForProduct(
        currentRef,
        collection,
      );
      const primaryTarget = subcollection || parent;

      const directMatches = products.filter((item) => {
        if (item._id === currentProductId || item.isSingleDrop) return false;
        if (primaryTarget && primaryTarget._id) {
          return isProductDirectlyInCollection(item, primaryTarget, collection);
        }
        return Boolean(section) && section === item.section;
      });

      if (directMatches.length >= 5 || !subcollection || !parent?._id) {
        setRelated(directMatches.slice(0, 5));
        return;
      }

      const seenIds = new Set(directMatches.map((p) => String(p._id)));
      const familyMatches = products.filter((item) => {
        if (
          item._id === currentProductId ||
          item.isSingleDrop ||
          seenIds.has(String(item._id))
        ) {
          return false;
        }
        return isProductInCollectionOrSub(item, parent, collection);
      });

      setRelated([...directMatches, ...familyMatches].slice(0, 5));
    } else {
      setRelated([]);
    }
  }, [products, collection, section, sectionId, currentProductId, isSingleDrop]);

  if (related.length === 0) {
    return null;
  }

  return (
    <div className="my-24">
      <div className="text-center text-3xl py-2">
        <Title
          text1={isSingleDrop ? "MORE" : "RELATED"}
          text2={isSingleDrop ? "SINGLE DROPS" : "PRODUCTS"}
        />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6">
        {related.map((item) => (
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
            salePrice={item.salePrice}
            soldOut={item.soldOut}
            sellPiecesSeparately={item.sellPiecesSeparately}
            setPieces={item.setPieces}
            isSingleDrop={Boolean(item.isSingleDrop || !item.section)}
          />
        ))}
      </div>
    </div>
  );
};

export default RelatedProducts;
