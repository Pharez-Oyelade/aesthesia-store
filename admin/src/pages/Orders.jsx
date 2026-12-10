import React, { useEffect, useMemo, useState } from "react";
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
  item.customColorNote ||
  item.note ||
  item.measurements?.[CUSTOM_COLOR_NOTE_KEY] ||
  "";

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

const getOrderFinancials = (order) => {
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

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  // Balance settlement modal state
  const [balanceOrder, setBalanceOrder] = useState(null);
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceMethod, setBalanceMethod] = useState("pos");
  const [balanceNote, setBalanceNote] = useState("");
  const [markPickedUp, setMarkPickedUp] = useState(true);
  const [recordingBalance, setRecordingBalance] = useState(false);

  const fetchAllOrders = async () => {
    if (!token) return null;

    try {
      const response = await axios.post(
        backendUrl + "/api/order/list",
        {},
        { headers: { token } },
      );
      if (response.data.success) {
        setOrders(response.data.orders || []);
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
        toast.success("Order status updated");
        await fetchAllOrders();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || error.message);
    }
  };

  const openBalanceModal = (order) => {
    const { balanceDue } = getOrderFinancials(order);
    setBalanceOrder(order);
    setBalanceAmount(String(balanceDue));
    setBalanceMethod("pos");
    setBalanceNote("");
    setMarkPickedUp(order.fulfillmentMethod === "pickup");
  };

  const handleRecordBalance = async (e) => {
    e.preventDefault();
    if (!balanceOrder || recordingBalance) return;

    const numericAmount = Number(balanceAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Please enter a valid payment amount");
      return;
    }

    setRecordingBalance(true);
    try {
      const response = await axios.post(
        backendUrl + "/api/order/record-balance",
        {
          orderId: balanceOrder._id,
          amount: numericAmount,
          method: balanceMethod,
          note: balanceNote.trim(),
          markPickedUp,
        },
        { headers: { token } },
      );

      if (response.data.success) {
        toast.success(response.data.message || "Balance payment recorded");
        setBalanceOrder(null);
        await fetchAllOrders();
      } else {
        toast.error(response.data.message || "Failed to record balance");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setRecordingBalance(false);
    }
  };

  useEffect(() => {
    fetchAllOrders();
  }, [token]);

  const filterCounts = useMemo(() => {
    let pickup = 0;
    let balanceDue = 0;
    let paid = 0;
    let recovery = 0;

    for (const order of orders) {
      const fin = getOrderFinancials(order);
      if (order.fulfillmentMethod === "pickup") pickup++;
      if (fin.balanceDue > 0) balanceDue++;
      if (fin.paymentStatus === "paid") paid++;
      if (order.status === "NEEDS_RECOVERY") recovery++;
    }

    return {
      all: orders.length,
      pickup,
      balanceDue,
      paid,
      recovery,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const fin = getOrderFinancials(order);

      if (activeFilter === "pickup" && order.fulfillmentMethod !== "pickup") {
        return false;
      }
      if (activeFilter === "balanceDue" && fin.balanceDue <= 0) {
        return false;
      }
      if (activeFilter === "paid" && fin.paymentStatus !== "paid") {
        return false;
      }
      if (activeFilter === "recovery" && order.status !== "NEEDS_RECOVERY") {
        return false;
      }

      if (!q) return true;

      const fullName = `${order.address?.firstName || ""} ${order.address?.lastName || ""}`.toLowerCase();
      const email = String(order.address?.email || order.guestEmail || "").toLowerCase();
      const phone = String(order.address?.phone || "").toLowerCase();
      const pickupCode = String(order.pickupDetails?.pickupCode || "").toLowerCase();
      const orderId = String(order._id || "").toLowerCase();
      const ref = String(order.paymentReference || "").toLowerCase();

      return (
        fullName.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        pickupCode.includes(q) ||
        orderId.includes(q) ||
        ref.includes(q)
      );
    });
  }, [orders, activeFilter, searchQuery]);

  return (
    <div className="w-full max-w-6xl mx-auto py-2 sm:py-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h3 className="text-2xl sm:text-3xl font-bold text-red-700">Orders</h3>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search pickup code, name, email, phone, or order ID..."
          className="w-full sm:w-80 px-4 py-2 text-sm border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-red-200 outline-none"
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "all", label: `All (${filterCounts.all})` },
          { id: "pickup", label: `Exhibition Pickup (${filterCounts.pickup})` },
          { id: "balanceDue", label: `Balance Due (${filterCounts.balanceDue})` },
          { id: "paid", label: `Fully Paid (${filterCounts.paid})` },
          ...(filterCounts.recovery > 0
            ? [
                {
                  id: "recovery",
                  label: `Needs Recovery (${filterCounts.recovery})`,
                },
              ]
            : []),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeFilter === tab.id
                ? "bg-red-700 text-white shadow-sm"
                : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center text-gray-500 border border-gray-100">
          No orders match your current filter.
        </div>
      ) : (
        <div className="flex flex-col gap-4 sm:gap-6">
          {filteredOrders.map((order) => {
            const { totalAmount, amountPaid, balanceDue, paymentStatus } =
              getOrderFinancials(order);
            const isPickup = order.fulfillmentMethod === "pickup";
            const isPartPayment = order.paymentPlan === "part" || balanceDue > 0;
            const pickupCode = order.pickupDetails?.pickupCode || "";
            const isFinalized =
              order.status === "Delivered" || order.status === "Picked Up";

            return (
              <div
                className="bg-white shadow-lg rounded-2xl p-4 sm:p-6 border border-gray-100 flex flex-col md:grid md:grid-cols-[0.45fr_2fr_1.15fr_1.1fr_1fr] gap-4 sm:gap-5 items-start"
                key={order._id}
              >
                <img
                  className="w-12 h-12 object-cover rounded-lg border"
                  src={assets.parcel_icon}
                  alt=""
                />

                {/* Items & Customer */}
                <div>
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {isPickup && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        {order.pickupDetails?.eventLabel || "EXHIBITION PICKUP"}
                      </span>
                    )}
                    {pickupCode && (
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-extrabold tracking-wider bg-gray-900 text-white">
                        {pickupCode}
                      </span>
                    )}
                    {order.paymentPlan === "part" && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                        {order.depositPercentage || 50}% Part Pay
                      </span>
                    )}
                    {order.status === "NEEDS_RECOVERY" && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
                        NEEDS RECOVERY
                      </span>
                    )}
                  </div>

                  <div>
                    {(order.items || []).map((item, idx) => {
                      const setPiece = getOrderItemSetPiece(item);
                      const isFullSet = setPiece.toLowerCase() === "full set";
                      const itemLineAmount =
                        Number(item.lineTotal) ||
                        (Number(item.price) || 0) *
                          (Number(item.quantity) || 1);

                      return (
                        <div
                          className="py-1.5 border-b border-gray-100 last:border-b-0"
                          key={idx}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-gray-900">
                              {item.name} x {item.quantity}{" "}
                              {item.size && (
                                <span className="text-gray-500">
                                  ({item.size})
                                </span>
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
                              Measurements:{" "}
                              {formatMeasurements(item.measurements)}
                            </p>
                          )}
                          {getAdditionalNotes(item) && (
                            <p className="text-xs text-gray-700 bg-gray-100 rounded px-2 py-1 mt-1 whitespace-pre-wrap">
                              <span className="font-semibold">
                                Additional notes:
                              </span>{" "}
                              {getAdditionalNotes(item)}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-base text-gray-800">
                        {order.address?.firstName} {order.address?.lastName}
                      </p>
                      {order.isGuest && (
                        <span className="px-2 py-0.5 bg-green-100 text-green-800 text-xs font-semibold rounded-full border border-green-300">
                          GUEST
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">
                      {order.address?.email || order.guestEmail}
                    </p>
                    <p className="text-sm text-gray-500">
                      {order.address?.phone}
                    </p>
                  </div>

                  {!isPickup && (
                    <div className="text-xs text-gray-500 mt-2 space-y-0.5">
                      {order.address?.deliveryLocation && (
                        <p className="font-medium text-gray-600">
                          {order.address.deliveryLocation}
                        </p>
                      )}
                      {order.address?.street && <p>{order.address.street}</p>}
                      {(order.address?.city || order.address?.state) && (
                        <p>
                          {[order.address?.city, order.address?.state]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                      {order.address?.country && <p>{order.address.country}</p>}
                    </div>
                  )}
                </div>

                {/* Payment Metadata & Ledger */}
                <div className="text-sm space-y-1.5">
                  <p className="font-semibold text-gray-700">
                    Items: {order.items?.length || 0}
                  </p>
                  <p>
                    Method:{" "}
                    <span className="font-medium uppercase">
                      {order.paymentMethod}
                    </span>
                  </p>
                  <p>
                    Payment:{" "}
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${
                        paymentStatus === "paid"
                          ? "bg-green-100 text-green-800"
                          : paymentStatus === "partially_paid"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {paymentStatus === "paid"
                        ? "Paid in Full"
                        : paymentStatus === "partially_paid"
                          ? "Partially Paid"
                          : "Unpaid"}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500">
                    Date: {formatDate(order.date)}
                  </p>

                  {Array.isArray(order.payments) &&
                    order.payments.filter((p) => p.status === "success").length >
                      0 && (
                      <div className="pt-2 border-t border-gray-100 space-y-1">
                        <p className="text-[11px] font-semibold uppercase text-gray-400">
                          Payments Logged
                        </p>
                        {order.payments
                          .filter((p) => p.status === "success")
                          .map((p, pIdx) => (
                            <div
                              key={p._id || pIdx}
                              className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1"
                            >
                              <span className="font-semibold capitalize">
                                {p.type}
                              </span>
                              : ₦{Number(p.amount).toLocaleString()} (
                              {String(p.method || "").toUpperCase()})
                              {p.note ? ` · ${p.note}` : ""}
                            </div>
                          ))}
                      </div>
                    )}
                </div>

                {/* Financial Summary & Balance CTA */}
                <div className="space-y-1.5 w-full">
                  <p className="flex items-center gap-0.5 text-lg font-bold text-red-700">
                    {currency}
                    {totalAmount.toLocaleString()}
                  </p>
                  {isPartPayment && (
                    <div className="text-xs space-y-0.5">
                      <p className="text-green-700 font-semibold">
                        Paid: ₦{amountPaid.toLocaleString()}
                      </p>
                      <p
                        className={`font-bold ${
                          balanceDue > 0 ? "text-amber-800" : "text-green-700"
                        }`}
                      >
                        Balance: ₦{balanceDue.toLocaleString()}
                      </p>
                    </div>
                  )}

                  {balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => openBalanceModal(order)}
                      className="mt-2 w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-2 rounded-lg shadow-sm transition cursor-pointer"
                    >
                      Record Balance Payment
                    </button>
                  )}
                </div>

                {/* Status Dropdown */}
                <div className="w-full">
                  <select
                    onChange={(event) => statusHandler(event, order._id)}
                    value={order.status}
                    className="w-full p-2 text-sm font-semibold rounded-lg border border-gray-300 bg-gray-50 focus:ring-2 focus:ring-red-200 transition"
                    disabled={isFinalized}
                  >
                    <option value="Order Placed">Order Placed</option>
                    <option value="Order Received">Order Received</option>
                    <option value="Processing">Processing</option>
                    <option value="Processed">Processed</option>
                    <option value="Ready for Pickup">Ready for Pickup</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Picked Up">Picked Up</option>
                    <option value="Cancelled">Cancelled</option>
                    {order.status === "NEEDS_RECOVERY" && (
                      <option value="NEEDS_RECOVERY">NEEDS_RECOVERY</option>
                    )}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Record Balance Payment Modal */}
      {balanceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-bold text-gray-900">
                Record Balance Payment
              </h4>
              <button
                type="button"
                onClick={() => setBalanceOrder(null)}
                className="text-gray-400 hover:text-gray-700 text-2xl font-bold leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-sm mb-4 space-y-1">
              <p className="font-semibold text-gray-900">
                {balanceOrder.address?.firstName}{" "}
                {balanceOrder.address?.lastName}
              </p>
              {balanceOrder.pickupDetails?.pickupCode && (
                <p className="text-xs font-bold text-amber-900">
                  Pickup Code: {balanceOrder.pickupDetails.pickupCode}
                </p>
              )}
              <p className="text-xs text-gray-700">
                Remaining Balance Due:{" "}
                <strong className="text-amber-900">
                  ₦{getOrderFinancials(balanceOrder).balanceDue.toLocaleString()}
                </strong>
              </p>
            </div>

            <form onSubmit={handleRecordBalance} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount Collected (NGN)
                </label>
                <input
                  type="number"
                  min="1"
                  max={getOrderFinancials(balanceOrder).balanceDue}
                  step="1"
                  required
                  value={balanceAmount}
                  onChange={(e) => setBalanceAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-200 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={balanceMethod}
                  onChange={(e) => setBalanceMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                >
                  <option value="pos">POS Terminal</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="paystack">Paystack</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Receipt / Reference Note (Optional)
                </label>
                <input
                  type="text"
                  value={balanceNote}
                  onChange={(e) => setBalanceNote(e.target.value)}
                  placeholder="e.g., Exhibition booth POS receipt #104"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPickedUp}
                  onChange={(e) => setMarkPickedUp(e.target.checked)}
                  className="accent-amber-600 w-4 h-4"
                />
                <span>
                  Also mark order as{" "}
                  {balanceOrder.fulfillmentMethod === "pickup"
                    ? '"Picked Up"'
                    : '"Delivered"'}{" "}
                  when fully paid
                </span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={recordingBalance}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-lg transition cursor-pointer"
                >
                  {recordingBalance ? "Recording..." : "Confirm Payment"}
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceOrder(null)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2.5 rounded-lg transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Orders;
