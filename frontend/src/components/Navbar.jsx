import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  MdOutlineShoppingCart,
  MdOutlineSearch,
  MdOutlineClose,
} from "react-icons/md";
import { CgProfile } from "react-icons/cg";
import { RiMenuFoldLine } from "react-icons/ri";
import { FaRegHeart } from "react-icons/fa6";
import { LuChevronDown, LuChevronRight, LuSparkles, LuArrowRight } from "react-icons/lu";
import { NavLink, Link, useLocation } from "react-router-dom";
import { assets } from "../assets/assets";
import { shopContext } from "../context/ShopContext";
import LogoutButton from "./LogoutButton";
import {
  buildCollectionTree,
  getCollectionBannerUrl,
  getCollectionUrl,
} from "../utils/collectionHelpers";

const Navbar = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [collectionDropdown, setCollectionDropdown] = useState(false);
  const [hoveredPreviewId, setHoveredPreviewId] = useState(null);
  const [expandedDesktopIds, setExpandedDesktopIds] = useState({});
  const [expandedMobileIds, setExpandedMobileIds] = useState({});
  const [mobileSearch, setMobileSearch] = useState("");
  const location = useLocation();
  const isDark = !(isScrolled || isHovered || collectionDropdown);
  const textColor = isDark ? "text-white" : "text-gray-900";
  const hoverColor = isDark ? "hover:text-white/80" : "hover:text-[#691110]";

  const profileRef = useRef(null);
  const closeDropdownTimerRef = useRef(null);

  const {
    collection,
    products,
    setSearch,
    setShowSearch,
    navigate,
    getCartCount,
    token,
    currencyCode,
    setCurrencyCode,
    supportedCurrencies,
  } = useContext(shopContext);

  const { topLevel: topLevelCollections, childrenByParentId, byId } = useMemo(
    () => buildCollectionTree(collection),
    [collection],
  );

  const orderedTopLevel = useMemo(
    () => [...topLevelCollections].reverse(),
    [topLevelCollections],
  );

  const activePreviewCollection = useMemo(() => {
    if (hoveredPreviewId && byId.has(String(hoveredPreviewId))) {
      return byId.get(String(hoveredPreviewId));
    }
    return orderedTopLevel[0] || null;
  }, [hoveredPreviewId, byId, orderedTopLevel]);

  const activePreviewParent = useMemo(() => {
    if (!activePreviewCollection?.parentSection) return null;
    return byId.get(String(activePreviewCollection.parentSection)) || null;
  }, [activePreviewCollection, byId]);

  const activePreviewImage = useMemo(() => {
    if (!activePreviewCollection) return "";
    return getCollectionBannerUrl(
      activePreviewCollection,
      activePreviewParent,
      products,
      collection,
    );
  }, [activePreviewCollection, activePreviewParent, products, collection]);

  const openCollectionMenu = () => {
    if (closeDropdownTimerRef.current) {
      clearTimeout(closeDropdownTimerRef.current);
      closeDropdownTimerRef.current = null;
    }
    setCollectionDropdown(true);
  };

  const scheduleCloseCollectionMenu = () => {
    if (closeDropdownTimerRef.current) {
      clearTimeout(closeDropdownTimerRef.current);
    }
    closeDropdownTimerRef.current = setTimeout(() => {
      setCollectionDropdown(false);
    }, 120);
  };

  const closeAllMenus = () => {
    setIsVisible(false);
    setCollectionDropdown(false);
    setShowUserDropdown(false);
  };

  const toggleDesktopDropdown = (colId) => {
    setExpandedDesktopIds((prev) => ({
      ...prev,
      [String(colId)]: !prev[String(colId)],
    }));
  };

  const toggleMobileAccordion = (colId) => {
    setExpandedMobileIds((prev) => ({
      ...prev,
      [String(colId)]: !prev[String(colId)],
    }));
  };

  const handleMobileSearchSubmit = (e) => {
    e.preventDefault();
    setSearch(mobileSearch);
    setShowSearch(true);
    setIsVisible(false);
    navigate("/collection");
  };

  useEffect(() => {
    closeAllMenus();
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowUserDropdown(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeAllMenus();
      }
    };
    if (showUserDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showUserDropdown]);

  useEffect(() => {
    document.body.style.overflow = isVisible ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isVisible]);

  useEffect(() => {
    return () => {
      if (closeDropdownTimerRef.current) {
        clearTimeout(closeDropdownTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (location.pathname === "/") {
      const handleScroll = () => {
        setIsScrolled(window.scrollY > 20);
      };
      handleScroll();
      window.addEventListener("scroll", handleScroll);
      return () => window.removeEventListener("scroll", handleScroll);
    } else {
      setIsScrolled(true);
    }
  }, [location.pathname]);

  const cartCount = getCartCount();
  const isCollectionRoute =
    location.pathname.startsWith("/collection") ||
    location.pathname === "/single-drops";

  return (
    <>
      <header
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          scheduleCloseCollectionMenu();
        }}
        className={`fixed top-8 left-0 z-50 w-full py-3.5 sm:py-4 font-medium px-4 sm:px-[5vw] lg:px-[9vw] transition-all duration-300 ${
          isScrolled || isHovered || collectionDropdown
            ? "bg-white/95 backdrop-blur-md text-gray-900 shadow-md"
            : "bg-transparent text-white"
        }`}
      >
      <div className="relative flex items-center justify-between gap-2">
        {/* Brand Logo */}
        <Link to="/" className="shrink-0 flex items-center">
          <img
            src={
              isScrolled || isHovered || collectionDropdown
                ? assets.aesthesia_logo_dark
                : assets.aesthesia_logo_light
            }
            className="w-28 sm:w-36 lg:w-56 h-auto transition-all"
            alt="Aesthesia Logo"
            width={240}
            height={40}
          />
        </Link>

        {/* Desktop Center Navigation */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-5 lg:gap-8 text-sm">
          <NavLink
            onMouseEnter={scheduleCloseCollectionMenu}
            to="/"
            className={`${textColor} ${hoverColor} py-1 transition-colors ${
              !isDark ? "filter nav-anchor" : ""
            }`}
          >
            <span>Home</span>
          </NavLink>

          <div
            onMouseEnter={openCollectionMenu}
            onMouseLeave={scheduleCloseCollectionMenu}
            className="relative py-1"
          >
            <NavLink
              to="/collection"
              onFocus={openCollectionMenu}
              className={`flex items-center gap-1 ${textColor} ${hoverColor} transition-colors ${
                !isDark ? "filter nav-anchor" : ""
              } ${isCollectionRoute ? "active" : ""}`}
            >
              <span>Collections</span>
              <LuChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  collectionDropdown ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </NavLink>
          </div>

          <NavLink
            onMouseEnter={scheduleCloseCollectionMenu}
            to="/about"
            className={`${textColor} ${hoverColor} py-1 transition-colors ${
              !isDark ? "filter nav-anchor" : ""
            }`}
          >
            <span>About</span>
          </NavLink>

          <NavLink
            onMouseEnter={scheduleCloseCollectionMenu}
            to="/contact"
            className={`${textColor} ${hoverColor} py-1 transition-colors ${
              !isDark ? "filter nav-anchor" : ""
            }`}
          >
            <span>Contact</span>
          </NavLink>
        </nav>

        {/* Right Actions — streamlined on mobile/small tablets so icons never crowd */}
        <div
          className={`flex items-center gap-2 sm:gap-3 lg:gap-5 text-lg sm:text-[1.15rem] shrink-0 ${textColor}`}
        >
          {/* Search button: always compact, opens SearchBar on /collection */}
          <button
            type="button"
            aria-label="Search collections"
            onClick={() => {
              setShowSearch(true);
              navigate("/collection");
            }}
            className={`p-1.5 rounded-full cursor-pointer transition-colors ${hoverColor}`}
          >
            <MdOutlineSearch />
          </button>

          {/* Account / Sign In */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              aria-label={token ? "Account menu" : "Sign in or sign up"}
              onClick={() => {
                if (!token) {
                  navigate("/login");
                } else {
                  setShowUserDropdown((prev) => !prev);
                }
              }}
              className={`cursor-pointer ${hoverColor} relative outline-none flex items-center`}
            >
              {token ? (
                <span className="p-1.5 rounded-full block">
                  <CgProfile />
                </span>
              ) : (
                <>
                  {/* Compact icon on < md, pill CTA on md+ */}
                  <span className="md:hidden p-1.5 rounded-full relative block">
                    <CgProfile />
                    <span
                      className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-600"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="hidden md:inline-block text-xs lg:text-sm font-semibold bg-[#691110] hover:bg-red-800 px-3 py-1.5 text-white rounded-full transition shadow-xs">
                    Sign In
                  </span>
                </>
              )}
            </button>

            {token && showUserDropdown && (
              <div className="absolute right-0 pt-3 z-50">
                <div className="flex flex-col gap-1 w-40 py-2.5 px-3 bg-white text-gray-800 rounded-xl shadow-xl border border-gray-100 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      navigate("/profile");
                      setShowUserDropdown(false);
                    }}
                    className="text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-100 cursor-pointer transition"
                  >
                    My Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigate("/orders");
                      setShowUserDropdown(false);
                    }}
                    className="text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-100 cursor-pointer transition"
                  >
                    Orders
                  </button>
                  <div className="px-2.5 py-1.5 rounded-lg hover:bg-gray-100">
                    <LogoutButton />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Wishlist (md+; available inside drawer on < md) */}
          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className={`p-1.5 rounded-full hidden md:flex items-center justify-center transition-colors ${hoverColor}`}
          >
            <FaRegHeart />
          </Link>

          {/* Cart */}
          <Link
            to="/cart"
            aria-label={`Shopping cart with ${cartCount} items`}
            className={`p-1.5 rounded-full relative flex items-center justify-center transition-colors ${hoverColor}`}
          >
            <MdOutlineShoppingCart />
            <span className="absolute -right-0.5 -bottom-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center bg-[#691110] text-white rounded-full text-[9px] font-bold">
              {cartCount}
            </span>
          </Link>

          {/* Currency selector on md+ (lives inside mobile drawer on < md) */}
          <div className="hidden md:block text-sm">
            <label htmlFor="currency_select" className="sr-only">
              Select currency
            </label>
            <select
              id="currency_select"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className={`border rounded-lg px-2 py-1 text-xs lg:text-sm bg-transparent cursor-pointer outline-none transition-colors ${
                isDark ? "border-white/40 text-white" : "border-gray-300 text-gray-800"
              }`}
              name="currency_select"
            >
              {supportedCurrencies.map((cur) => (
                <option key={cur} value={cur} className="text-gray-900 bg-white">
                  {cur}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile Drawer Toggle */}
          <button
            type="button"
            aria-label={isVisible ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isVisible}
            onClick={() => setIsVisible(true)}
            className={`p-1.5 rounded-full cursor-pointer md:hidden ${hoverColor}`}
          >
            <RiMenuFoldLine className="text-xl" />
          </button>
        </div>
      </div>

      {/* Desktop Editorial Collections Mega-Menu */}
      {collectionDropdown && (
        <div
          onMouseEnter={openCollectionMenu}
          onMouseLeave={scheduleCloseCollectionMenu}
          className="hidden md:block absolute top-full left-0 w-full bg-white/98 backdrop-blur-lg shadow-2xl border-t border-gray-100 text-gray-800"
        >
          <div className="max-w-7xl mx-auto px-6 lg:px-10 py-7 grid grid-cols-12 gap-8 items-start">
            {/* Left Rail: Featured & Shortcuts */}
            <div className="col-span-3 border-r border-gray-100 pr-6 flex flex-col gap-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
                Curated Edit
              </p>

              <Link
                to="/collection"
                onClick={() => setCollectionDropdown(false)}
                className="group flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gray-50 hover:bg-gray-900 hover:text-white transition-all"
              >
                <div>
                  <span className="text-sm font-semibold block">
                    All Collections
                  </span>
                  <span className="text-[11px] text-gray-500 group-hover:text-gray-300">
                    Explore every silhouette
                  </span>
                </div>
                <LuArrowRight className="w-4 h-4 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <Link
                to="/single-drops"
                onClick={() => setCollectionDropdown(false)}
                className="group flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-red-50 to-amber-50/70 border border-red-100 hover:border-red-300 transition-all"
              >
                <div>
                  <span className="text-sm font-semibold text-[#691110] flex items-center gap-1.5">
                    
                    Single Drops
                  </span>
                  <span className="text-[11px] text-gray-600">
                    Limited standalone releases
                  </span>
                </div>
                <LuArrowRight className="w-4 h-4 text-[#691110] group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>

            {/* Center: Parent Collections & Nested Subcollections */}
            <div className="col-span-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-3">
                Collections & Subcollections
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pr-1 items-start">
                {orderedTopLevel.map((col) => {
                  const subcols = childrenByParentId.get(String(col._id)) || [];
                  const hasSubcols = subcols.length > 0;
                  const isDropdownOpen = Boolean(
                    expandedDesktopIds[String(col._id)],
                  );
                  const isActivePreview =
                    String(activePreviewCollection?._id) === String(col._id);

                  if (!hasSubcols) {
                    return (
                      <Link
                        key={col._id || col.name}
                        to={getCollectionUrl(col, collection)}
                        onMouseEnter={() => setHoveredPreviewId(col._id)}
                        onClick={() => setCollectionDropdown(false)}
                        className={`flex flex-col items-start gap-1 px-3 py-2 rounded-xl transition-colors ${
                          isActivePreview
                            ? "bg-red-50/70 text-[#691110]"
                            : "hover:bg-gray-50 text-gray-900"
                        }`}
                      >
                        <span className="text-sm font-semibold tracking-wide">
                          {col.name}
                        </span>
                        {col.tagline && (
                          <p className="text-[11px] text-gray-400 line-clamp-2 leading-snug">
                            {col.tagline}
                          </p>
                        )}
                      </Link>
                    );
                  }

                  return (
                    <div
                      key={col._id || col.name}
                      onMouseEnter={() => setHoveredPreviewId(col._id)}
                      className={`rounded-xl border transition-colors ${
                        isDropdownOpen
                          ? "border-red-100 bg-red-50/30"
                          : "border-gray-100 bg-gray-50/60 hover:border-gray-200"
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isDropdownOpen}
                        onClick={() => toggleDesktopDropdown(col._id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left cursor-pointer rounded-xl transition-colors ${
                          isActivePreview || isDropdownOpen
                            ? "text-[#691110]"
                            : "text-gray-900 hover:text-[#691110]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold tracking-wide truncate">
                            {col.name}
                          </span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-white text-gray-500 border border-gray-200 shrink-0">
                            {subcols.length}
                          </span>
                        </div>
                        <LuChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                            isDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {isDropdownOpen && (
                        <div className="px-2 pb-2 pt-1 border-t border-gray-100 bg-white rounded-b-xl flex flex-col gap-0.5">
                          <Link
                            to={getCollectionUrl(col, collection)}
                            onMouseEnter={(e) => {
                              e.stopPropagation();
                              setHoveredPreviewId(col._id);
                            }}
                            onClick={() => setCollectionDropdown(false)}
                            className="px-2 py-1.5 rounded-lg text-xs font-semibold text-[#691110] hover:bg-red-50 flex items-center justify-between"
                          >
                            <span>All {col.name}</span>
                            <LuArrowRight className="w-3 h-3 opacity-70" />
                          </Link>
                          {subcols.map((sub) => {
                            const isSubHovered =
                              String(activePreviewCollection?._id) ===
                              String(sub._id);
                            return (
                              <Link
                                key={sub._id}
                                to={getCollectionUrl(sub, collection)}
                                onMouseEnter={(e) => {
                                  e.stopPropagation();
                                  setHoveredPreviewId(sub._id);
                                }}
                                onClick={() => setCollectionDropdown(false)}
                                className={`px-2 py-1.5 rounded-lg text-xs transition-colors ${
                                  isSubHovered
                                    ? "bg-red-50/70 text-[#691110] font-medium"
                                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                                }`}
                              >
                                {sub.name}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Live Collection Spotlight Card */}
            <div className="col-span-3">
              {activePreviewCollection && (
                <Link
                  to={getCollectionUrl(activePreviewCollection, collection)}
                  onClick={() => setCollectionDropdown(false)}
                  className="group block relative rounded-2xl overflow-hidden aspect-[4/3] bg-gray-100 shadow-md border border-gray-100"
                >
                  {activePreviewImage ? (
                    <img
                      src={activePreviewImage}
                      alt={activePreviewCollection.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    {activePreviewParent && (
                      <span className="inline-block text-[10px] font-semibold uppercase tracking-widest text-white/80 mb-0.5">
                        {activePreviewParent.name}
                      </span>
                    )}
                    <h3 className="text-base font-bold leading-tight">
                      {activePreviewCollection.name}
                    </h3>
                    {activePreviewCollection.tagline && (
                      <p className="text-[11px] text-white/80 line-clamp-1 mt-0.5">
                        {activePreviewCollection.tagline}
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold mt-2 text-white group-hover:underline">
                      Explore Collection <LuArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      </header>

      {/* Mobile Slide-Over Drawer (sibling of header so backdrop-blur on header never clips fixed inset-0) */}
      <div
        className={`fixed inset-0 z-50 md:hidden transition-opacity duration-300 ${
          isVisible
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-hidden={!isVisible}
      >
        {/* Backdrop */}
        <div
          onClick={() => setIsVisible(false)}
          className="absolute inset-0 bg-black/45 backdrop-blur-xs"
        />

        {/* Drawer Panel */}
        <aside
          className={`relative ml-auto w-[86%] max-w-sm h-full bg-white text-gray-800 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
            isVisible ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <Link to="/" onClick={() => setIsVisible(false)}>
              <img
                src={assets.aesthesia_logo_dark}
                alt="Aesthesia"
                className="w-28 h-auto"
              />
            </Link>
            <button
              type="button"
              onClick={() => setIsVisible(false)}
              aria-label="Close menu"
              className="p-2 rounded-full hover:bg-gray-100 text-gray-600 cursor-pointer"
            >
              <MdOutlineClose className="text-xl" />
            </button>
          </div>

          {/* Mobile Quick Search */}
          <form
            onSubmit={handleMobileSearchSubmit}
            className="px-5 pt-4 pb-2"
          >
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-100 border border-transparent focus-within:border-gray-300 focus-within:bg-white transition">
              <MdOutlineSearch className="text-gray-500 text-lg shrink-0" />
              <input
                type="text"
                value={mobileSearch}
                onChange={(e) => setMobileSearch(e.target.value)}
                placeholder="Search pieces & collections..."
                className="w-full bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400"
              />
            </div>
          </form>

          {/* Scrollable Links */}
          <div className="flex-1 overflow-y-auto px-5 py-3 flex flex-col gap-1">
            <Link
              to="/"
              onClick={() => setIsVisible(false)}
              className={`px-3 py-2.5 rounded-xl text-sm font-semibold tracking-wide transition ${
                location.pathname === "/"
                  ? "bg-red-50 text-[#691110]"
                  : "text-gray-800 hover:bg-gray-50"
              }`}
            >
              HOME
            </Link>

            {/* Collections Section */}
            <div className="mt-1">
              <div className="flex items-center justify-between px-3 py-2">
                <Link
                  to="/collection"
                  onClick={() => setIsVisible(false)}
                  className={`text-sm font-semibold tracking-wide ${
                    location.pathname === "/collection"
                      ? "text-[#691110]"
                      : "text-gray-800"
                  }`}
                >
                  COLLECTIONS
                </Link>
                <Link
                  to="/collection"
                  onClick={() => setIsVisible(false)}
                  className="text-xs font-medium text-[#691110] hover:underline"
                >
                  View all
                </Link>
              </div>

              <div className="pl-2 flex flex-col gap-1.5 mt-1">
                {/* Single Drops Featured Mobile Card */}
                <Link
                  to="/single-drops"
                  onClick={() => setIsVisible(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                    location.pathname === "/single-drops"
                      ? "bg-red-50 border-red-200 text-[#691110]"
                      : "bg-amber-50/60 border-amber-100 text-[#691110]"
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    {/* <LuSparkles className="w-3.5 h-3.5" /> */}
                    Single Drops
                  </span>
                  <LuChevronRight className="w-4 h-4 opacity-70" />
                </Link>

                {/* Top-Level Collections & Expandable Subcollections */}
                {orderedTopLevel.map((col, idx) => {
                  const subcols = childrenByParentId.get(String(col._id)) || [];
                  const hasSubcols = subcols.length > 0;
                  const isExpanded = Boolean(expandedMobileIds[String(col._id)]);
                  const thumbUrl = getCollectionBannerUrl(
                    col,
                    null,
                    products,
                    collection,
                  );

                  return (
                    <div
                      key={col._id || `${col.name}-${idx}`}
                      className="rounded-xl border border-gray-100 bg-gray-50/60 overflow-hidden"
                    >
                      {hasSubcols ? (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleMobileAccordion(col._id)}
                            aria-label={`Toggle ${col.name} subcollections`}
                            aria-expanded={isExpanded}
                            className="w-full flex items-center justify-between px-2.5 py-2 text-left cursor-pointer hover:bg-gray-100/70 transition"
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <div className="w-8 h-8 rounded-lg overflow-hidden bg-gray-200 shrink-0">
                                {thumbUrl && (
                                  <img
                                    src={thumbUrl}
                                    alt={col.name}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {col.name}
                                </p>
                                <p className="text-[11px] text-gray-500">
                                  {subcols.length} subcollection
                                  {subcols.length === 1 ? "" : "s"}
                                </p>
                              </div>
                            </div>
                            <LuChevronDown
                              className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-200 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="bg-white border-t border-gray-100 px-3 py-2 flex flex-col gap-1">
                              <Link
                                to={getCollectionUrl(col, collection)}
                                onClick={() => setIsVisible(false)}
                                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#691110] hover:bg-red-50"
                              >
                                <span>All {col.name}</span>
                                <LuChevronRight className="w-3.5 h-3.5 opacity-70" />
                              </Link>
                              {subcols.map((sub) => (
                                <Link
                                  key={sub._id}
                                  to={getCollectionUrl(sub, collection)}
                                  onClick={() => setIsVisible(false)}
                                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-[#691110]"
                                >
                                  <span>{sub.name}</span>
                                  <LuChevronRight className="w-3.5 h-3.5 opacity-50" />
                                </Link>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <Link
                          to={getCollectionUrl(col, collection)}
                          onClick={() => setIsVisible(false)}
                          className="flex items-center justify-between px-2.5 py-2 hover:bg-gray-100/70 transition"
                        >
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <div className="w-8 h-8 rounded-lg overflow-hidden bg-gray-200 shrink-0">
                              {thumbUrl && (
                                <img
                                  src={thumbUrl}
                                  alt={col.name}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {col.name}
                            </p>
                          </div>
                          <LuChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-gray-100 my-2 pt-2 flex flex-col gap-1">
              <Link
                to="/wishlist"
                onClick={() => setIsVisible(false)}
                className={`px-3 py-2.5 rounded-xl text-sm font-semibold tracking-wide transition ${
                  location.pathname === "/wishlist"
                    ? "bg-red-50 text-[#691110]"
                    : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                WISHLIST
              </Link>
              <Link
                to="/about"
                onClick={() => setIsVisible(false)}
                className={`px-3 py-2.5 rounded-xl text-sm font-semibold tracking-wide transition ${
                  location.pathname === "/about"
                    ? "bg-red-50 text-[#691110]"
                    : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                ABOUT
              </Link>
              <Link
                to="/contact"
                onClick={() => setIsVisible(false)}
                className={`px-3 py-2.5 rounded-xl text-sm font-semibold tracking-wide transition ${
                  location.pathname === "/contact"
                    ? "bg-red-50 text-[#691110]"
                    : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                CONTACT
              </Link>
            </div>
          </div>

          {/* Drawer Footer: Currency Switcher & Account CTA */}
          <div className="border-t border-gray-100 px-5 py-4 bg-gray-50/80 flex flex-col gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
                Currency
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {supportedCurrencies.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrencyCode(cur)}
                    className={`py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      currencyCode === cur
                        ? "bg-gray-900 text-white border-gray-900"
                        : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            {token ? (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <Link
                  to="/profile"
                  onClick={() => setIsVisible(false)}
                  className="py-2 text-center rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-800"
                >
                  Profile
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setIsVisible(false)}
                  className="py-2 text-center rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-800"
                >
                  Orders
                </Link>
                <div className="py-2 text-center rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-[#691110]">
                  <LogoutButton />
                </div>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setIsVisible(false)}
                className="w-full py-2.5 text-center rounded-xl bg-[#691110] hover:bg-red-800 text-white text-sm font-semibold shadow-sm transition"
              >
                Sign In / Create Account
              </Link>
            )}
          </div>
        </aside>
      </div>
    </>
  );
};

export default Navbar;
