import React, { useContext, useEffect, useRef, useState } from "react";
import { MdOutlineShoppingCart } from "react-icons/md";
import { MdOutlineSearch } from "react-icons/md";
import { CgProfile } from "react-icons/cg";
import { RiMenuFoldLine } from "react-icons/ri";
import { MdOutlineClose } from "react-icons/md";
import { FaRegHeart } from "react-icons/fa6";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { assets } from "../assets/assets";
import { shopContext } from "../context/ShopContext";
import LogoutButton from "./LogoutButton";

const Navbar = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [collectionDropdown, setCollectionDropdown] = useState(false);
  const location = useLocation();
  const isDark = !(isScrolled || isHovered);
  const textColor = isDark ? "text-white" : "text-black";
  const hoverColor = "hover:text-black";

  // const [collections, setCollections] = useState([]);

  const profileRef = useRef(null);

  const {
    collection,
    setShowSearch,
    navigate,
    getCartCount,
    token,
    setToken,
    setCartItems,
    setWishlist,
    currencyCode,
    setCurrencyCode,
    supportedCurrencies,
  } = useContext(shopContext);

  const logout = () => {
    navigate("/login");
    localStorage.removeItem("token");
    setToken("");
    setCartItems({});
    setWishlist([]);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowUserDropdown(false);
      }
    };
    if (showUserDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showUserDropdown]);

  useEffect(() => {
    if (location.pathname === "/") {
      const handleScroll = () => {
        setIsScrolled(window.scrollY > 20);
      };

      window.addEventListener("scroll", handleScroll);
      return () => window.removeEventListener("scroll", handleScroll);
    } else {
      setIsScrolled(true);
    }
  }, [location]);

  return (
    <div
      onMouseEnter={() => {
        setIsHovered(true);
        collectionDropdown && setCollectionDropdown(false);
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={`fixed top-8 left-0 z-50 w-full mt-0 py-5 font-medium px-4 sm:px-[5vw] md:px-[7vw] lg:px-[9vw] text-grey-700 transition-all  ${
        isScrolled ? "bg-white text-black shadow-md" : "bg-transparent"
      } ${isHovered ? "bg-white text-black shadow-md" : ""} `}
    >
      <div className="relative flex items-center justify-between">
        <Link to="/">
          <img
            src={
              isScrolled || isHovered
                ? assets.aesthesia_logo_dark
                : assets.aesthesia_logo_light
            }
            className="w-30 sm:w-60"
            alt="Aesthesia Logo"
            width={240}
            height={40}
          />
        </Link>

        <ul className="hidden sm:flex gap-5 text-sm">
          <NavLink
            onMouseEnter={() => setCollectionDropdown(false)}
            to="/"
            className={`${textColor} ${hoverColor} ${
              isHovered || isScrolled ? "filter nav-anchor" : ""
            }`}
          >
            <p>Home</p>
          </NavLink>
          <NavLink
            onMouseEnter={() => setCollectionDropdown(true)}
            to="/collection"
            className={`${textColor} ${hoverColor} ${
              isHovered || isScrolled ? "filter nav-anchor" : ""
            }`}
          >
            <p>Collections</p>
          </NavLink>
          <NavLink
            onMouseEnter={() => setCollectionDropdown(false)}
            to="/about"
            className={`${textColor} ${hoverColor} ${
              isHovered || isScrolled ? "filter nav-anchor" : ""
            }`}
          >
            <p>About</p>
          </NavLink>
          <NavLink
            onMouseEnter={() => setCollectionDropdown(false)}
            to="/contact"
            className={`${textColor} ${hoverColor} ${
              isHovered || isScrolled ? "filter nav-anchor" : ""
            }`}
          >
            <p>Contact</p>
          </NavLink>
        </ul>

        <div
          className={`flex items-center gap-4 sm:gap-6 text-md sm:text-[1.2rem] ${textColor}`}
        >
          {token && (
            <div
              onClick={() => {
                setShowSearch(true);
                navigate("/collection");
              }}
              className={`cursor-pointer ${hoverColor}`}
            >
              <MdOutlineSearch />
            </div>
          )}

          <div className="group relative" ref={profileRef}>
            <div
              onClick={() => {
                if (!token) {
                  navigate("/login");
                } else {
                  setShowUserDropdown((prev) => !prev);
                }
              }}
              tabIndex={0}
              className={`cursor-pointer ${hoverColor} relative outline-none`}
            >
              {/* <CgProfile /> */}
              {token ? (
                <CgProfile />
              ) : (
                <p className="text-md sm:text-base bg-red-800 px-2 py-1 text-white rounded cursor-pointer animate-pulse">
                  Sign Up
                </p>
              )}
              {token && showUserDropdown && (
                <div className="absolute dropdown-menu right-0 pt-4 z-50">
                  <div className="flex flex-col gap-2 w-36 py-3 px-2 md:px-5 bg-slate-100 rounded shadow">
                    <p
                      onClick={() => navigate("/profile")}
                      className="cursor-pointer hover:text-black"
                    >
                      My Profile
                    </p>
                    <p
                      onClick={() => {
                        navigate("/orders");
                        setShowUserDropdown(false);
                      }}
                      className="cursor-pointer hover:text-black"
                    >
                      Orders
                    </p>
                    {/* <p
                    onClick={() => {
                      logout();
                      setShowUserDropdown(false);
                    }}
                    className="cursor-pointer hover:text-black"
                  >
                    Logout
                  </p> */}
                    <LogoutButton />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="cursor-pointer hover:text-black hidden sm:block">
            <Link to="/wishlist">
              <FaRegHeart />
            </Link>
          </div>

          <div className="cursor-pointer hover:text-black relative">
            <Link to="/cart">
              <MdOutlineShoppingCart />

              <p className="absolute right-[-5px] bottom-[-5px] w-4 text-center leading-4 bg-red-500 text-white aspect-square rounded-full text-[8px] ">
                {getCartCount()}
              </p>
            </Link>
          </div>

          <div className="text-sm  sm:text-base">
            <label htmlFor="currency_select" />
            <select
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="border rounded px-1 sm:px-2 py-1 text-xs sm:text-base"
              name="currency_select"
            >
              {supportedCurrencies.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>

          <div
            onClick={() => setIsVisible(true)}
            className="cursor-pointer hover:text-black sm:hidden"
          >
            {isVisible ? (
              <div className="z-40">
                <MdOutlineClose />
              </div>
            ) : (
              <RiMenuFoldLine />
            )}
          </div>
        </div>

        <div
          className={`fixed inset-0 z-50 overflow-auto text-gray-700 bg-white transition-transform transform ${
            isVisible ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex flex-col">
            <div
              onClick={() => setIsVisible(false)}
              className="flex items-center gap-4 p-3 cursor-pointer"
            >
              <img
                src={assets.dropdown_icon}
                alt=""
                className="h-4 rotate-180"
                width={16}
                height={16}
              />
              <p>Back</p>
            </div>
            <NavLink
              onClick={() => setIsVisible(false)}
              className="py-2 pl-6"
              to="/"
            >
              HOME
            </NavLink>
            <div className="py-2">
              <NavLink
                onClick={() => setIsVisible(false)}
                className="py-2 pl-6 flex items-center justify-between"
                to="/collection"
              >
                <span>COLLECTION</span>
              </NavLink>

              {/* Mobile: show subsections under COLLECTION */}
              <div className="pl-4 pt-2 pb-2 flex flex-col gap-2 border-l border-gray-100">
                <Link
                  to="/single-drops"
                  onClick={() => setIsVisible(false)}
                  className="text-sm font-medium text-red-800 py-1 pl-1 hover:underline"
                >
                  Single Drops
                </Link>
                {collection &&
                  collection.length > 0 &&
                  collection
                    .map((col, idx) => {
                      const name =
                        typeof col === "string" ? col : col?.name || "";
                      if (!name) return null;
                      const key = col?._id || col?.id || `${name}-${idx}`;
                      return (
                        <Link
                          key={key}
                          to={`/collection/${encodeURIComponent(
                            name.toLowerCase()
                          )}`}
                          onClick={() => setIsVisible(false)}
                          className="text-sm text-gray-700 py-1 pl-1 hover:underline"
                        >
                          {name}
                        </Link>
                      );
                    })
                    .reverse()}
              </div>
            </div>
            <NavLink
              onClick={() => setIsVisible(false)}
              className="py-2 pl-6"
              to="/about"
            >
              ABOUT
            </NavLink>
            <NavLink
              onClick={() => setIsVisible(false)}
              className="py-2 pl-6"
              to="/contact"
            >
              CONTACT
            </NavLink>
            <NavLink
              onClick={() => setIsVisible(false)}
              className="py-2 pl-6"
              to="/wishlist"
            >
              WISHLIST
            </NavLink>
          </div>
        </div>
      </div>
      {collectionDropdown && (
        <div
          onMouseEnter={() => setCollectionDropdown(true)}
          onMouseLeave={() => setCollectionDropdown(false)}
          className="absolute top-full left-0 w-full bg-white m-0 p-0 shadow-md flex justify-center gap-10 py-5"
        >
          <div className="flex flex-col items-start gap-2">
            <Link
              to="/single-drops"
              onClick={() => setCollectionDropdown(false)}
              className="font-semibold text-red-800 hover:underline"
            >
              Single Drops
            </Link>
          </div>
          {collection
            .map((col) => (
              <div
                key={col._id || col.id}
                className="flex flex-col items-start gap-2"
              >
                {col.name && (
                  <Link
                    to={`/collection/${col.name.toLowerCase()}`}
                    onClick={() => setCollectionDropdown(false)}
                    className="font-semibold hover:underline"
                  >
                    {col.name}
                  </Link>
                )}
              </div>
            ))
            .reverse()}
        </div>
      )}
    </div>
  );
};

export default Navbar;
