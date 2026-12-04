import React, { useEffect } from "react";
import { NavLink } from "react-router-dom";
import { assets } from "../assets/assets";
import { BsCollection } from "react-icons/bs";
import { GoTasklist } from "react-icons/go";
import { IoClose } from "react-icons/io5";
import { useScrollLock } from "../hooks/useScrollLock";

const NAV_ITEMS = [
  {
    to: "/add",
    label: "Add Items",
    renderIcon: () => (
      <img className="w-5 h-5 shrink-0" src={assets.add_icon} alt="" />
    ),
  },
  {
    to: "/list",
    label: "List Items",
    renderIcon: () => <GoTasklist className="w-5 h-5 shrink-0" />,
  },
  {
    to: "/orders",
    label: "Orders",
    renderIcon: () => (
      <img className="w-5 h-5 shrink-0" src={assets.order_icon} alt="" />
    ),
  },
  {
    to: "/collections",
    label: "Collections",
    renderIcon: () => <BsCollection className="w-5 h-5 shrink-0" />,
  },
];

const Sidebar = ({ isOpen, onClose }) => {
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const handleViewportChange = (event) => {
      if (event.matches) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    mediaQuery.addEventListener("change", handleViewportChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      mediaQuery.removeEventListener("change", handleViewportChange);
    };
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          style={{ backdropFilter: "blur(2px)" }}
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Admin navigation"
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-gradient-to-b from-white to-gray-100 border-r-2 border-gray-200 shadow-2xl md:shadow-lg rounded-tr-2xl transform transition-transform duration-300 ease-in-out md:sticky md:top-20 md:z-10 md:self-start md:w-56 lg:w-64 md:shrink-0 md:min-h-[calc(100vh-5rem)] md:translate-x-0 ${
          isOpen
            ? "translate-x-0"
            : "-translate-x-full pointer-events-none md:pointer-events-auto"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 md:hidden">
          <img
            className="w-28"
            src={assets.logo_dark}
            alt="Aesthesia Haven"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-gray-500 hover:text-red-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <IoClose className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex flex-col gap-2 sm:gap-3 p-4 md:pt-8 text-base sm:text-lg font-medium">
          {NAV_ITEMS.map(({ to, label, renderIcon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3.5 px-4 py-3 rounded-xl transition-all duration-200 ${
                  isActive
                    ? "bg-red-100 text-red-700 shadow"
                    : "hover:bg-gray-100 text-gray-700"
                }`
              }
            >
              {renderIcon()}
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  );
};

export default Sidebar;
