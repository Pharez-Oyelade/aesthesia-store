import React from "react";
import { IoClose, IoMenu } from "react-icons/io5";
import { assets } from "../assets/assets";

const Navbar = ({ setToken, isSidebarOpen, onToggleSidebar }) => {
  return (
    <header className="sticky top-0 z-30 bg-white shadow-md rounded-b-2xl border-b border-gray-100">
      <div className="flex items-center justify-between px-4 sm:px-8 py-3 sm:py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={
              isSidebarOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={isSidebarOpen}
            className="md:hidden inline-flex items-center justify-center p-2 -ml-1 rounded-xl text-gray-700 hover:bg-gray-100 active:bg-gray-200 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            {isSidebarOpen ? (
              <IoClose className="w-6 h-6" />
            ) : (
              <IoMenu className="w-6 h-6" />
            )}
          </button>
          <div className="flex flex-col items-start sm:items-center">
            <img
              src={assets.logo_dark}
              className="w-24 sm:w-32 md:w-40"
              alt="Aesthesia Haven"
            />
            <p className="text-[11px] sm:text-sm font-bold text-gray-700 tracking-wide">
              ADMIN <span className="text-red-700 font-semibold">PANEL</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setToken("")}
          className="bg-red-700 hover:bg-red-800 transition text-white px-4 sm:px-6 py-1.5 sm:py-2 rounded-full text-sm sm:text-base font-semibold shadow cursor-pointer"
        >
          Logout
        </button>
      </div>
    </header>
  );
};

export default Navbar;
