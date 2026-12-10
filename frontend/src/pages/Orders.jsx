import React, { useEffect, useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { shopContext } from "../context/ShopContext";
import axios from "axios";
import {
  extractDisplayMeasurements,
  getOrderItemAdditionalNotes,
  getOrderItemCustomColorNote,
} from "../utils/measurementHelpers";

const statusColors = {
  "order placed": "bg-blue-100 text-blue-800",
  "order received": "bg-blue-100 text-blue-800",
  pending: "bg-yellow-100 text-yellow-800",
  processing: "bg-blue-100 text-blue-800",
  processed: "bg-indigo-100 text-indigo-800",
  "ready for pickup": "bg-amber-100 text-amber-900",
  shipped: "bg-purple-100 text-purple-800",
  delivered: "bg-green-100 text-green-800",
  "picked up": "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

function formatDate(date) {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

const SET_PIECE_KEY = "setPiece";

const getOrderItemSetPiece = (item) =>
  String(item.setPiece || item.measurements?.[SET_PIECE_KEY] || "").trim();

const formatMeasurements = (measurements = {}) =>
  extractDisplayMeasurements(measurements)
    .map(({ label, value }) => `${label}: ${value}`)
    .join(", ");

const getOrderPaymentSummary = (order) => {
  const totalAmount = Number(order.totalAmount) || Number(order.amount) || 0;
  const isLegacyPaid = Boolean(
    order.payment && (!order.paymentStatus || order.paymentStatus === "unpaid"),
  );
  const amountPaid = isLegacyPaid
    ? totalAmount
    : typeof order.amountPaid === "number"
      ? order.amountPaid
      : order.payment
        ? totalAmount
        : 0;
  const balanceDue = isLegacyPaid
    ? 0
    : typeof order.balanceDue === "number"
      ? order.balanceDue
      : Math.max(totalAmount - amountPaid, 0);
  const paymentStatus = isLegacyPaid
    ? "paid"
    : order.paymentStatus || (order.payment ? "paid" : "unpaid");

  return { totalAmount, amountPaid, balanceDue, paymentStatus };
};

const Orders = () => {
  const { backendUrl, token, formatPrice } = useContext(shopContext);
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [guestOrders, setGuestOrders] = useState([]);

  const loadOrderData = async () => {
    try {
      if (!token) {
        const savedGuestOrders = localStorage.getItem("guestOrders");
        if (savedGuestOrders) {
          try {
            setGuestOrders(JSON.parse(savedGuestOrders));
          } catch (e) {
            console.error("Error parsing guest orders:", e);
          }
        }
        return;
      }
      const response = await axios.post(
        backendUrl + "/api/order/userorders",
        {},
        { headers: { token } },
      );
      if (response.data.success) {
        setOrders(response.data.orders || []);
      }
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    loadOrderData();
    // eslint-disable-next-line
  }, [token]);

  // Guest orders view
  if (!token) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center text-gray-600 px-4">
        <h2 className="text-2xl font-bold mb-4">My Orders</h2>
        {guestOrders.length > 0 ? (
          <div className="mt-8 space-y-4">
            <p className="text-gray-700 mb-4">
              You placed {guestOrders.length} order(s) as a guest:
            </p>
            {guestOrders.map((order, idx) => (
              <div
                key={idx}
                className="bg-white rounded-lg shadow p-4 border border-gray-200 text-left space-y-1.5"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="font-semibold text-gray-900">
                    Order ID: {order.orderId}
                  </p>
                  {order.fulfillmentMethod === "pickup" && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                      {order.pickupLabel || "Exhibition Pickup"}
                    </span>
                  )}
                </div>
                {order.pickupCode && (
                  <p className="text-sm font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded px-3 py-1.5 inline-block">
                    Pickup Code: {order.pickupCode}
                  </p>
                )}
                <p className="text-sm text-gray-600">Email: {order.email}</p>
                <p className="text-sm text-gray-600">
                  Date: {order.date ? formatDate(order.date) : "Unknown"}
                </p>
                {typeof order.totalAmount === "number" && (
                  <div className="text-sm pt-1 border-t border-gray-100 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Total: {formatPrice(order.totalAmount)}</span>
                    <span className="text-green-700 font-medium">
                      Paid: {formatPrice(order.amountPaid || 0)}
                    </span>
                    {Number(order.balanceDue) > 0 && (
                      <span className="text-amber-800 font-semibold">
                        Balance Due at Pickup: {formatPrice(order.balanceDue)}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-xs text-gray-500 mt-2">
                  Check your email ({order.email}) for order confirmation and
                  details.
                </p>
              </div>
            ))}
            <div className="mt-8 p-4 bg-blue-50 rounded-lg">
              <p className="text-sm text-gray-700 mb-3">
                Sign in to track all your orders in one place and get faster
                checkout next time.
              </p>
              <button
                onClick={() => navigate("/login?mode=login")}
                className="bg-red-800 text-white px-6 py-2 rounded font-semibold hover:bg-red-700 transition"
              >
                Sign In
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-6">Sign in to view your orders.</p>
            <div className="space-x-4">
              <button
                onClick={() => navigate("/login?mode=login")}
                className="bg-red-800 text-white px-6 py-2 rounded font-semibold hover:bg-red-700 transition"
              >
                Sign In
              </button>
              <button
                onClick={() => navigate("/login?mode=signup")}
                className="bg-gray-200 text-gray-900 px-6 py-2 rounded font-semibold hover:bg-gray-300 transition"
              >
                Create Account
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center text-gray-600">
        <h2 className="text-2xl font-bold mb-4">No Orders Yet</h2>
        <p>Place an order to see it here.</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto mt-2 sm:mt-8 px-4 pb-12">
      <h2 className="text-2xl font-bold mb-8 text-center">My Orders</h2>
      <div className="space-y-6">
        {orders.map((order) => {
          const { totalAmount, amountPaid, balanceDue, paymentStatus } =
            getOrderPaymentSummary(order);
          const statusText = order.status || "Pending";
          const statusBadgeClass =
            statusColors[statusText.toLowerCase()] ||
            "bg-gray-100 text-gray-700";
          const isPickup = order.fulfillmentMethod === "pickup";
          const isPartPayment = order.paymentPlan === "part" || balanceDue > 0;

          return (
            <div
              key={order._id}
              className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden"
            >
              {/* Order Header */}
              <div className="bg-gray-50 px-5 py-3.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center flex-wrap gap-2">
                  <span className="text-xs font-mono text-gray-500">
                    #{String(order._id).slice(-8).toUpperCase()}
                  </span>
                  <span className="text-xs text-gray-400">·</span>
                  <span className="text-xs text-gray-500">
                    {order.date ? formatDate(order.date) : "Unknown"}
                  </span>
                </div>
                <div className="flex items-center flex-wrap gap-2">
                  {isPickup && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                      {order.pickupDetails?.eventLabel || "Exhibition Pickup"}
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeClass}`}
                  >
                    {statusText}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      paymentStatus === "paid"
                        ? "bg-green-100 text-green-800"
                        : paymentStatus === "partially_paid"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {paymentStatus === "paid"
                      ? "Paid in Full"
                      : paymentStatus === "partially_paid"
                        ? `${order.depositPercentage || 50}% Deposit Paid`
                        : "Unpaid"}
                  </span>
                </div>
              </div>

              {/* Pickup Code & Financial Summary for Pickup / Part-Payment Orders */}
              {(isPickup || isPartPayment) && (
                <div className="px-5 py-3 bg-amber-50/60 border-b border-amber-100 flex flex-wrap items-center justify-between gap-3 text-sm">
                  {order.pickupDetails?.pickupCode && (
                    <div>
                      <span className="text-xs text-amber-800 block">
                        Exhibition Pickup Code
                      </span>
                      <span className="font-bold tracking-wider text-gray-900 text-base">
                        {order.pickupDetails.pickupCode}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-4 text-xs sm:text-sm">
                    <div>
                      <span className="text-gray-500 block text-xs">Total</span>
                      <span className="font-semibold text-gray-900">
                        {formatPrice(totalAmount)}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-xs">Paid</span>
                      <span className="font-semibold text-green-700">
                        {formatPrice(amountPaid)}
                      </span>
                    </div>
                    {balanceDue > 0 && (
                      <div>
                        <span className="text-amber-800 block text-xs">
                          Balance Due at Pickup
                        </span>
                        <span className="font-bold text-amber-900">
                          {formatPrice(balanceDue)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Order Items */}
              <div className="divide-y divide-gray-100">
                {(order.items || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row gap-4 p-5"
                  >
                    <div className="flex-shrink-0 flex items-center justify-center sm:justify-start">
                      <img
                        src={
                          Array.isArray(item.image)
                            ? item.image[0]?.url
                            : item.image
                        }
                        alt={item.name}
                        className="w-24 h-24 object-cover rounded-lg border"
                      />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span className="text-base font-semibold text-gray-900">
                          {item.name}
                        </span>
                        {getOrderItemSetPiece(item) && (
                          <span className="px-2 py-0.5 bg-red-50 text-[#691110] border border-red-200 text-xs font-semibold rounded">
                            {getOrderItemSetPiece(item)}
                          </span>
                        )}
                        {item.size && (
                          <span className="px-2 py-0.5 bg-gray-100 text-xs rounded">
                            Size: {item.size}
                          </span>
                        )}
                      </div>
                      <div className="text-gray-500 text-sm mb-1.5">
                        Quantity:{" "}
                        <span className="font-medium">{item.quantity}</span>
                      </div>
                      {item.color && (
                        <div className="text-xs text-gray-500 mb-1.5">
                          Color: {item.color}
                        </div>
                      )}
                      {getOrderItemCustomColorNote(item) && (
                        <div className="text-xs text-red-700 mb-1.5">
                          Custom color note: {getOrderItemCustomColorNote(item)}
                        </div>
                      )}
                      {formatMeasurements(item.measurements) && (
                        <div className="text-xs text-gray-400 mb-1.5">
                          Measurements: {formatMeasurements(item.measurements)}
                        </div>
                      )}
                      {getOrderItemAdditionalNotes(item) && (
                        <div className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded px-2.5 py-1.5 mb-1.5 whitespace-pre-wrap">
                          <span className="font-medium text-gray-800">
                            Notes:
                          </span>{" "}
                          {getOrderItemAdditionalNotes(item)}
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <span className="font-semibold text-red-700 text-sm sm:text-base">
                          {formatPrice(
                            Number(item.lineTotal) ||
                              (Number(item.price) || 0) *
                                (Number(item.quantity) || 1),
                          )}
                        </span>
                        <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700">
                          {order.paymentMethod
                            ? order.paymentMethod.toUpperCase()
                            : "PAYSTACK"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Orders;
