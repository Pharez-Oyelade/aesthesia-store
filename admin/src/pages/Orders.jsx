import React from "react";
import { useEffect } from "react";
import { useState } from "react";
import axios from "axios";
import { backendUrl, currency } from "../App";
import { toast } from "react-toastify";
import { assets } from "../assets/assets";

function formatDate(date) {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

const CUSTOM_COLOR_NOTE_KEY = "customColorNote";
const SET_PIECE_KEY = "setPiece";
const ADDITIONAL_NOTES_KEY = "additionalNotes";

const KNOWN_MEASUREMENT_LABELS = {
  waist: "Waist",
  length: "Length",
  hips: "Hips",
  bust: "Bust",
  sleeveLength: "Sleeve Length",
  fitLength: "Fit Length",
};

const getCustomColorNote = (item) =>
  item.customColorNote || item.note || item.measurements?.[CUSTOM_COLOR_NOTE_KEY] || "";

const getAdditionalNotes = (item) =>
  String(
    item.additionalNotes || item.measurements?.[ADDITIONAL_NOTES_KEY] || "",
  ).trim();

const getOrderItemSetPiece = (item) =>
  String(item.setPiece || item.measurements?.[SET_PIECE_KEY] || "").trim();

const formatMeasurements = (measurements = {}) =>
  Object.entries(measurements)
    .filter(
      ([key, value]) =>
        key !== CUSTOM_COLOR_NOTE_KEY &&
        key !== "note" &&
        key !== SET_PIECE_KEY &&
        key !== ADDITIONAL_NOTES_KEY &&
        value,
    )
    .map(([k, v]) => `${KNOWN_MEASUREMENT_LABELS[k] || k}: ${v}`)
    .join(", ");

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([]);

  const fetchAllOrders = async () => {
    if (!token) {
      return null;
    }

    try {
      const response = await axios.post(
        backendUrl + "/api/order/list",
        {},
        { headers: { token } },
      );
      if (response.data.success) {
        setOrders(response.data.orders);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error(error.message);
    }
  };

  const statusHandler = async (event, orderId) => {
    try {
      const response = await axios.post(
        backendUrl + "/api/order/status",
        {
          orderId,
          status: event.target.value,
        },
        { headers: { token } },
      );
      if (response.data.success) {
        await fetchAllOrders();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || error.message);
    }
  };

  useEffect(() => {
    fetchAllOrders();
  }, [token]);

  return (
    <div className="w-full max-w-6xl mx-auto py-2 sm:py-4">
      <h3 className="text-2xl sm:text-3xl font-bold text-red-700 mb-6 sm:mb-8">Orders</h3>
      <div className="flex flex-col gap-4 sm:gap-6">
        {orders.map((order, index) => (
          <div
            className="bg-white shadow-lg rounded-2xl p-4 sm:p-8 border border-gray-100 flex flex-col md:grid md:grid-cols-[0.5fr_2fr_1fr_1fr_1fr] gap-4 sm:gap-6 items-start"
            key={index}
          >
            <img
              className="w-14 h-14 object-cover rounded-lg border"
              src={assets.parcel_icon}
              alt=""
            />
            <div>
              <div>
                {order.items.map((item, idx) => {
                  const setPiece = getOrderItemSetPiece(item);
                  const isFullSet = setPiece.toLowerCase() === "full set";
                  const itemLineAmount =
                    Number(item.lineTotal) ||
                    (Number(item.price) || 0) * (Number(item.quantity) || 1);

                  return (
                    <div
                      className="py-1.5 border-b border-gray-100 last:border-b-0"
                      key={idx}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">
                          {item.name} x {item.quantity}{" "}
                          {item.size && (
                            <span className="text-gray-500">({item.size})</span>
                          )}
                          {item.color && (
                            <span className="text-gray-500">
                              {" "}
                              - {item.color}
                            </span>
                          )}
                        </p>
                        {setPiece && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                              isFullSet
                                ? "bg-sky-100 text-sky-800 border border-sky-200"
                                : "bg-amber-100 text-amber-900 border border-amber-300"
                            }`}
                          >
                            {isFullSet ? "Full Set" : `Piece: ${setPiece}`}
                          </span>
                        )}
                        {itemLineAmount > 0 && (
                          <span className="text-xs font-semibold text-gray-600">
                            ({currency}
                            {itemLineAmount.toLocaleString()})
                          </span>
                        )}
                      </div>
                      {getCustomColorNote(item) && (
                        <p className="text-xs font-medium text-red-700 mt-0.5">
                          Custom color note: {getCustomColorNote(item)}
                        </p>
                      )}
                      {formatMeasurements(item.measurements) && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          Measurements: {formatMeasurements(item.measurements)}
                        </p>
                      )}
                      {getAdditionalNotes(item) && (
                        <p className="text-xs text-gray-700 bg-gray-100 rounded px-2 py-1 mt-1 whitespace-pre-wrap">
                          <span className="font-semibold">Additional notes:</span>{" "}
                          {getAdditionalNotes(item)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium text-lg text-gray-700">
                    {order.address.firstName + " " + order.address.lastName}
                  </p>
                  {order.isGuest && (
                    <span className="px-2 py-0.5 bg-green-100 text-green-800 text-xs font-semibold rounded-full border border-green-300">
                      GUEST
                    </span>
                  )}
                </div>
                <span className="mb-2 text-sm text-gray-500">
                  {order.address.email}
                </span>
                {order.isGuest && order.guestEmail && (
                  <p className="text-xs text-green-700 mt-1">
                    Guest Email: {order.guestEmail}
                  </p>
                )}
              </div>
              <div>
                <p className="text-gray-500">
                  {order.address.deliveryLocation}
                </p>
              </div>
              <div className="text-gray-500">
                <p>{order.address.street + ","}</p>
                <p>{order.address.city + ", " + order.address.state}</p>
                <p>{order.address.country}</p>
              </div>
              <p className="text-gray-500">{order.address.phone}</p>
            </div>
            <div>
              <p className="text-base font-semibold text-gray-700">
                Items: {order.items.length}
              </p>
              <p className="mt-3">
                Payment Method:{" "}
                <span className="font-medium">{order.paymentMethod}</span>
              </p>
              <p>
                Payment:{" "}
                <span
                  className={
                    order.payment || order.status === "Delivered"
                      ? "text-green-600"
                      : "text-yellow-600"
                  }
                >
                  {/* {order.payment ? "Done" : "Pending"} */}
                  {order.payment || order.status === "Delivered"
                    ? "Done"
                    : "Pending"}
                </span>
              </p>
              {/* <p>Date: {new Date(order.date).toLocaleDateString()}</p> */}
              <p>Date: {formatDate(order.date)}</p>
            </div>
            <p className="flex items-center gap-1 text-lg font-bold text-red-700">
              {currency} {order.amount}
            </p>
            <select
              onChange={(event) => statusHandler(event, order._id)}
              value={order.status}
              className="p-2 font-semibold rounded-lg border border-gray-300 bg-gray-50 focus:ring-2 focus:ring-red-200 transition"
              disabled={order.status === "Delivered"}
            >
              <option value="Order Received">Order Received</option>
              <option value="Processing">Processing</option>
              <option value="Processed">Processed</option>
              <option value="Shipped">Shipped</option>
              <option value="Delivered">Delivered</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Orders;
