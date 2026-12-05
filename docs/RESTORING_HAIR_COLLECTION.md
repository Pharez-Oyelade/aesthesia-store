# Restoring the Hair ("Still Her") Collection & Products

All hair (`Still Her`, `Hair`, `Wigs`, and their subcollections) were hidden exclusively on the **frontend** in commit `d8b24be` (with loading-state refinements in `Cart.jsx` and `Wishlist.jsx`). Backend models, routes, database documents, and the admin dashboard were left untouched, so all hair collections and products are still stored in MongoDB.

> [!NOTE]
> Because later commits (`cfe54ae`, `1884af9`, `464e5b3`) also updated `ShopContext.jsx`, `CollectionPage.jsx`, `Cart.jsx`, and `Wishlist.jsx` (for set-piece pricing and dynamic measurements), **Option 1 (targeted restore)** is recommended over a blind `git revert d8b24be` so newer features are preserved without merge conflicts.

---

## Option 1: Targeted Restore (Recommended)

### 1. Expose Hair Collections & Products in `ShopContext`
In `frontend/src/context/ShopContext.jsx`:

1. Update `collection` and `products` (lines 216–226) so they return the unfiltered lists instead of calling `filterVisibleCollections` / `filterVisibleProducts`:
   ```js
   const collection = rawCollection;
   const products = collectionsLoading ? [] : rawProducts;
   ```
   *(Or return `rawProducts` directly without gating on `collectionsLoading`, and remove the unused `filterVisibleCollections` / `filterVisibleProducts` imports at lines 11–14.)*
2. Once exposed here, hair collections, subcollections, and products will immediately reappear in:
   - `Navbar.jsx` (desktop mega-menu and mobile drawer)
   - `MobileDrawerSearch.jsx` (predictive search and quick jump)
   - `Collection.jsx` (`/collection` grid and sidebar filters)
   - `CollectionPage.jsx` (`/collection/still-her` and `/collection/still-her/<subcollection>`)
   - `Product.jsx` (`/product/:productId`)
   - `RelatedProducts.jsx`, `Cart.jsx`, `Wishlist.jsx`, and `PlaceOrder.jsx`

### 2. Re-enable Open Graph Previews in Edge Middleware
In `frontend/middleware.js` (lines 69–71):

Change:
```js
if (!product || isHairCollection(product, sections)) {
  return;
}
```
back to:
```js
if (!product) {
  return;
}
```
*(You can also remove the `isHairCollection` import at line 28 and the parallel `/api/section/list` fetch at line 63 if no longer needed.)*

### 3. Restore the Deleted `/wigs` Page and `HairSection` Component (Optional)
If you also want the dedicated `/wigs` landing page and homepage `HairSection` back:

1. Restore the two deleted files from the parent of commit `d8b24be`:
   ```bash
   git checkout d8b24be^ -- frontend/src/pages/Wigs.jsx frontend/src/components/Hair.jsx
   ```
2. In `frontend/src/App.jsx`, re-add the lazy import, pathname check, and route:
   ```jsx
   const Wigs = lazy(() => import("./pages/Wigs"));
   // ...
   const isWig = pathname === "/wigs";
   // ...
   {isHome || isClothing || isWig || isRere || isJewelry || isPromo || isChannel ? (
     <Routes>
       {/* ... */}
       <Route path="/wigs" element={<Wigs />} />
   ```
3. In `frontend/src/pages/Home.jsx`, re-add `HairSection` if you want it displayed on the homepage:
   ```jsx
   import HairSection from "../components/Hair";
   // ...
   <NewProducts />
   <HairSection />
   ```

### 4. Check Existing Hair-Specific Frontend Behaviors
These behaviors were preserved in the codebase and will automatically activate once hair products are visible again:
- **`frontend/src/components/NewProducts.jsx` (line 19):** Continues filtering out `!isHairCollection(item, collection)` so hair items appear in `HairSection` / collection pages rather than the general "New Products" clothing grid. Remove `.filter((item) => !isHairCollection(item, collection))` if you want hair products in New Products as well.
- **`frontend/src/pages/Product.jsx` (lines 237–246) & `frontend/src/utils/measurementHelpers.js` (lines 61–95):** Automatically hides body-measurement inputs for legacy hair products (`isHair: true`) and shows `"Delivery in 3-5 working days"` instead of `"7-10 working days production time"` (line 1412 of `Product.jsx`).

### 5. Update Helper Tests & Verify
- If you keep `filterVisibleCollections` / `filterVisibleProducts` in `frontend/src/utils/collectionHelpers.js` for future toggling, all existing tests in `backend/tests/collectionHierarchy.test.js` remain valid.
- If you remove `filterVisibleCollections` / `filterVisibleProducts` completely, remove the corresponding test block (`"frontend collectionHelpers: hides all hair / Still Her collections and products"`) in `backend/tests/collectionHierarchy.test.js`.
- Run verification before deploying:
  ```bash
  node --test backend/tests/*.test.js
  npm --prefix frontend run build
  ```

---

## Option 2: Reverting via Git (`git revert`)

If you want to revert commit `d8b24be` using Git:

```bash
git revert d8b24be
```

Because commits after `d8b24be` modified `ShopContext.jsx`, `CollectionPage.jsx`, `Cart.jsx`, and `Wishlist.jsx`:
1. Resolve any conflicts in those files by **keeping** the set-piece (`setPieceHelpers`) and dynamic-measurement (`measurementHelpers`) logic from `HEAD`, while removing only the `filterVisibleCollections` / `filterVisibleProducts` filtering and `collectionsLoading` gating.
2. Keep the `BeatLoader` loading checks in `Cart.jsx` and `Wishlist.jsx` (safe with or without hair products).
3. Run `node --test backend/tests/*.test.js` and `npm --prefix frontend run build` to confirm everything builds and passes.

---

## Quick Toggle Pattern (Optional Future Enhancement)
If you expect to toggle hair visibility on and off frequently, you can keep `filterVisibleCollections` and `filterVisibleProducts` in `frontend/src/utils/collectionHelpers.js` and gate them behind an environment flag (similar to `frontend/src/config/features.js`):

```js
// frontend/src/config/features.js
export const isHairCollectionVisible =
  import.meta.env.VITE_HAIR_COLLECTION_VISIBLE === "true";
```

Then in `ShopContext.jsx` and `middleware.js`, only apply `filterVisibleCollections`, `filterVisibleProducts`, and `isHairCollection` filtering when `!isHairCollectionVisible`.
