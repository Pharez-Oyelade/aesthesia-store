import React, { useContext, useState, useEffect, useMemo } from "react";
import Title from "../components/Title";
import CartTotal from "../components/CartTotal";
import { assets } from "../assets/assets";
import { shopContext } from "../context/ShopContext";
import axios from "axios";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { trackOrderPlaced, updateMetaAdvancedMatching } from "../utils/metaPixel";
import { trackOrderPlaced as trackOrderPlacedTT } from "../utils/tiktokPixel";
import {
  resolveProductOptionImages,
  resolveProductOptionPricing,
  SET_PIECE_KEY,
} from "../utils/setPieceHelpers";
import { ADDITIONAL_NOTES_KEY } from "../utils/measurementHelpers";

const parseCartMeasurements = (mKey) => {
  try {
    return JSON.parse(mKey);
  } catch {
    return {};
  }
};

const PlaceOrder = () => {
  const [method, setMethod] = useState("paystack");
  // "full_delivery" | "part_pickup" | "full_pickup"
  const [checkoutOption, setCheckoutOption] = useState("full_delivery");
  const [filteredLocations, setFilteredLocations] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [pickupConfirmation, setPickupConfirmation] = useState(null);

  // Discount code state
  const [discountCode, setDiscountCode] = useState("");
  const [discountData, setDiscountData] = useState(null);
  const [discountLoading, setDiscountLoading] = useState(false);
  const [discountError, setDiscountError] = useState("");

  const {
    navigate,
    currency,
    token,
    backendUrl,
    cartItems,
    setCartItems,
    getCartAmount,
    products,
    setSelectedLocation,
    selectedLocation,
    localDelivery,
    locationToState,
    getShippingCost,
    selectedCountry,
    setSelectedCountry,
    getPlusSizeFee,
    getCustomColorFee,
    PLUS_SIZE_FEE,
    CUSTOM_COLOR_FEE,
    CUSTOM_COLOR_NOTE_KEY,
    isPlusSize,
    isCustomColor,
    convertPrice,
    isDiscountWaitlistEnabled,
    isInternational,
    paymentConfig,
  } = useContext(shopContext);

  const paymentPlan = checkoutOption === "part_pickup" ? "part" : "full";
  const fulfillmentMethod =
    checkoutOption === "part_pickup" || checkoutOption === "full_pickup"
      ? "pickup"
      : "delivery";
  const isPickup = fulfillmentMethod === "pickup";
  const depositPercent = paymentConfig?.depositPercent || 50;
  const pickupLabel = paymentConfig?.pickupLabel || "Exhibition Pickup";

  // Check authentication on component mount - show modal but don't block
  useEffect(() => {
    if (!token && !isGuestMode && !pickupConfirmation) {
      setShowAuthModal(true);
    }
  }, [token, isGuestMode, pickupConfirmation]);

  // Dynamically load Paystack Inline v2 only on this page
  useEffect(() => {
    if (document.getElementById("paystack-v2-script")) return;
    const script = document.createElement("script");
    script.id = "paystack-v2-script";
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onerror = () => {
      script.remove();
    };
    document.body.appendChild(script);
  }, []);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    street: "",
    city: "",
    state: "",
    phone: "",
    country: "",
    deliveryLocation: "",
  });

  // Compute exhibition pickup / part-payment eligibility across all cart items
  const cartEligibility = useMemo(() => {
    const ineligibleNames = [];
    let itemCount = 0;

    for (const itemId in cartItems) {
      const product = products.find((p) => p._id === itemId);
      if (!product) continue;

      let productQty = 0;
      for (const size in cartItems[itemId]) {
        for (const colorKey in cartItems[itemId][size]) {
          for (const mKey in cartItems[itemId][size][colorKey]) {
            const qty = cartItems[itemId][size][colorKey][mKey];
            if (qty > 0) productQty += qty;
          }
        }
      }

      if (productQty > 0) {
        itemCount += productQty;
        if (!product.partPaymentEnabled) {
          ineligibleNames.push(product.name);
        }
      }
    }

    const enabled = Boolean(paymentConfig?.enabled);
    return {
      featureEnabled: enabled,
      itemCount,
      ineligibleNames,
      canUseExhibitionPickup:
        enabled && itemCount > 0 && ineligibleNames.length === 0,
    };
  }, [cartItems, products, paymentConfig?.enabled]);

  // Reset checkout option back to standard delivery if eligibility is lost
  useEffect(() => {
    if (!cartEligibility.canUseExhibitionPickup && checkoutOption !== "full_delivery") {
      setCheckoutOption("full_delivery");
    }
  }, [cartEligibility.canUseExhibitionPickup, checkoutOption]);

  // Filter locations whenever state changes
  useEffect(() => {
    if (formData.state) {
      const filtered = localDelivery.filter((loc) => {
        const locState = locationToState[loc.location];
        return locState === formData.state;
      });
      setFilteredLocations(filtered);

      if (selectedLocation) {
        const isValidLocation = filtered.some(
          (loc) =>
            (Array.isArray(loc.areas) &&
              loc.areas.includes(selectedLocation)) ||
            loc.location === selectedLocation,
        );
        if (!isValidLocation) {
          setSelectedLocation("");
        }
      }
    } else {
      setFilteredLocations([]);
      setSelectedLocation("");
    }
  }, [formData.state, localDelivery, locationToState]);

  useEffect(() => {
    if (!isPickup && selectedCountry === "United States") {
      setShowModal(true);
    }
  }, [selectedCountry, isPickup]);

  const onCountryChange = (e) => {
    const country = e.target.value;
    setSelectedCountry(country);

    if (country !== "Nigeria") {
      setSelectedLocation("");
      setFormData((data) => ({
        ...data,
        country,
        state: "",
        deliveryLocation: "",
      }));
    } else {
      setFormData((data) => ({
        ...data,
        country,
      }));
    }
  };

  const handleStateChange = (e) => {
    const state = e.target.value;
    setFormData((data) => ({
      ...data,
      state,
      deliveryLocation: "",
    }));

    const manualStateToGroup = {
      North: "Northern States",
      East: "Eastern States",
    };

    if (manualStateToGroup[state]) {
      setSelectedLocation(manualStateToGroup[state]);
    } else {
      setSelectedLocation("");
    }
  };

  const onLocationChange = (e) => {
    const area = e.target.value;
    setSelectedLocation(area);

    const locationGroup = localDelivery.find((loc) => loc.areas.includes(area));
    if (locationGroup) {
      const state = locationToState[locationGroup.location];
      setFormData((data) => ({
        ...data,
        state: state || data.state,
        deliveryLocation: area,
      }));
    }
  };

  const onChangeHandler = (event) => {
    const name = event.target.name;
    const value = event.target.value;
    setFormData((data) => ({ ...data, [name]: value }));
  };

  const buildOrderItems = () => {
    let orderItems = [];
    for (const itemId in cartItems) {
      for (const size in cartItems[itemId]) {
        for (const colorKey in cartItems[itemId][size]) {
          for (const mKey in cartItems[itemId][size][colorKey]) {
            if (cartItems[itemId][size][colorKey][mKey] > 0) {
              const product = products.find((p) => p._id === itemId);
              if (product) {
                const cartMeasurements = parseCartMeasurements(mKey);
                const {
                  [CUSTOM_COLOR_NOTE_KEY]: customColorNote,
                  [SET_PIECE_KEY]: setPiece,
                  [ADDITIONAL_NOTES_KEY]: additionalNotes,
                  note,
                  ...measurements
                } = cartMeasurements;
                const color = colorKey === "no-color" ? "" : colorKey;
                const quantity = cartItems[itemId][size][colorKey][mKey];
                const plusSizeFee = isPlusSize(size) ? PLUS_SIZE_FEE : 0;
                const customColorFee = isCustomColor(color)
                  ? CUSTOM_COLOR_FEE
                  : 0;
                const { unitPrice } = resolveProductOptionPricing(
                  product,
                  setPiece,
                );

                orderItems.push({
                  _id: itemId,
                  name: product.name,
                  price: unitPrice,
                  image: resolveProductOptionImages(product, setPiece).slice(
                    0,
                    1,
                  ),
                  size,
                  color,
                  setPiece: setPiece || "",
                  additionalNotes: additionalNotes || "",
                  measurements,
                  note: customColorNote || note || "",
                  customColorNote: customColorNote || note || "",
                  plusSizeFee,
                  customColorFee,
                  lineTotal:
                    (unitPrice + plusSizeFee + customColorFee) * quantity,
                  quantity,
                });
              }
            }
          }
        }
      }
    }
    return orderItems;
  };

  useEffect(() => {
    setDiscountData((currentDiscount) => {
      if (!currentDiscount) return currentDiscount;
      setDiscountError("Your cart changed. Please reapply your discount code.");
      return null;
    });
  }, [cartItems]);

  // Validate required contact & (if delivery) shipping fields
  const validateForm = () => {
    const contactFields = ["firstName", "lastName", "email", "phone"];
    for (const key of contactFields) {
      if (!formData[key] || formData[key].toString().trim() === "") {
        return false;
      }
    }

    // Exhibition pickup bypasses all delivery address fields
    if (isPickup) {
      return true;
    }

    const countryValue = selectedCountry || formData.country;
    if (!countryValue || countryValue.toString().trim() === "") {
      return false;
    }

    if (!formData.street?.trim() || !formData.city?.trim()) {
      return false;
    }

    if (countryValue === "Nigeria") {
      if (!formData.state?.trim()) return false;
      const hasTyped = Boolean(formData.deliveryLocation?.trim());
      const hasSelected = Boolean(selectedLocation?.trim());
      if (!hasTyped && !hasSelected) {
        return false;
      }
    }

    return true;
  };

  const validateDiscount = async () => {
    if (!isDiscountWaitlistEnabled) {
      setDiscountData(null);
      setDiscountError("Discount codes are not available right now.");
      return;
    }

    if (!discountCode.trim()) {
      setDiscountError("Please enter a discount code.");
      return;
    }

    setDiscountLoading(true);
    setDiscountError("");

    try {
      const response = await axios.post(
        backendUrl + "/api/discounts/validate",
        {
          code: discountCode.trim(),
          items: buildOrderItems(),
        },
      );

      if (response.data.success) {
        setDiscountData(response.data);
        setDiscountError("");
        toast.success(
          response.data.message || "Discount code applied successfully!",
        );
      } else {
        setDiscountData(null);
        setDiscountError(response.data.message || "Invalid discount code.");
        if (response.data.validCode) {
          toast.info(response.data.message);
        }
      }
    } catch (error) {
      setDiscountData(null);
      setDiscountError(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Failed to validate discount code.",
      );
    } finally {
      setDiscountLoading(false);
    }
  };

  const clearDiscount = () => {
    setDiscountCode("");
    setDiscountData(null);
    setDiscountError("");
  };

  const getEffectiveShippingCost = () => {
    if (isPickup) return 0;
    if (discountData?.isDeliveryFree && !isInternational) {
      return 0;
    }
    return getShippingCost();
  };

  const getOrderSubtotal = () =>
    getCartAmount() +
    getEffectiveShippingCost() +
    getPlusSizeFee() +
    getCustomColorFee();

  const getDiscountBaseAmount = () =>
    discountData?.eligibleSubtotal ?? getCartAmount();

  const getDiscountAmount = () =>
    isDiscountWaitlistEnabled
      ? Math.min(discountData?.discountAmount || 0, getDiscountBaseAmount())
      : 0;

  const getOrderTotal = () =>
    Math.max(getOrderSubtotal() - getDiscountAmount(), 0);

  const getAmountDueNow = () => {
    const total = getOrderTotal();
    if (paymentPlan === "part") {
      return Math.ceil((total * depositPercent) / 100);
    }
    return total;
  };

  const getBalanceDueAtPickup = () =>
    Math.max(getOrderTotal() - getAmountDueNow(), 0);

  const verifyInitializedOrder = async (reference, orderItems, wasGuestSnapshot) => {
    toast.info("Confirming your payment... Please wait.");

    try {
      const headers = token ? { token } : {};
      const res = await axios.post(
        backendUrl + "/api/order/paystack/verify",
        { reference },
        { headers, timeout: 30000 },
      );

      if (res.data.success) {
        const paidNow = Number(res.data.amountPaid) || getAmountDueNow();

        if (!res.data.isDuplicate) {
          trackOrderPlaced(orderItems, paidNow, {
            orderId: res.data.orderId,
            reference,
            paymentMethod: "paystack",
          });
          trackOrderPlacedTT(orderItems, paidNow);
        }

        if (discountData && discountData.code) {
          localStorage.removeItem("aest_waitlist_code");
          localStorage.setItem("aest_waitlist_dismissed", "true");
        }

        if (wasGuestSnapshot && res.data.orderId) {
          try {
            const guestOrder = {
              orderId: res.data.orderId,
              email: formData.email,
              date: Date.now(),
              reference,
              pickupCode: res.data.pickupCode || null,
              pickupLabel: res.data.pickupLabel || pickupLabel,
              fulfillmentMethod: res.data.fulfillmentMethod || fulfillmentMethod,
              paymentPlan: res.data.paymentPlan || paymentPlan,
              totalAmount: res.data.totalAmount,
              amountPaid: res.data.amountPaid,
              balanceDue: res.data.balanceDue,
            };
            const existingOrders = JSON.parse(
              localStorage.getItem("guestOrders") || "[]",
            );
            existingOrders.push(guestOrder);
            localStorage.setItem("guestOrders", JSON.stringify(existingOrders));
          } catch (e) {
            console.error("Error saving guest order:", e);
          }
        }

        setCartItems({});
        try {
          localStorage.removeItem("pendingCart");
        } catch (e) {
          console.error("Error clearing pendingCart:", e);
        }
        setSelectedCountry("");
        setSelectedLocation("");
        setShowAuthModal(false);

        if (res.data.isDuplicate) {
          toast.info("Order already processed successfully");
        } else {
          toast.success("Order placed successfully!");
        }

        if (res.data.fulfillmentMethod === "pickup") {
          setPickupConfirmation({
            orderId: res.data.orderId,
            pickupCode: res.data.pickupCode,
            pickupLabel: res.data.pickupLabel || pickupLabel,
            paymentPlan: res.data.paymentPlan,
            totalAmount: res.data.totalAmount,
            amountPaid: res.data.amountPaid,
            balanceDue: res.data.balanceDue,
            email: formData.email,
            wasGuest: wasGuestSnapshot,
          });
          return;
        }

        if (wasGuestSnapshot) {
          toast.info(
            `Order placed! Check your email (${formData.email}) for confirmation. Order ID: ${res.data.orderId}`,
            { autoClose: 10000 },
          );
          navigate("/");
        } else {
          navigate("/orders");
        }
      } else {
        const errorMsg = res.data.message || "Order processing failed";
        if (res.data.reference) {
          toast.error(
            `${errorMsg}. Your payment reference: ${res.data.reference}. Please contact support.`,
            { autoClose: false },
          );
        } else {
          toast.error(errorMsg);
        }
      }
    } catch (error) {
      console.error("Order verification error:", error);
      if (error.code === "ECONNABORTED" || !error.response) {
        toast.error(
          `Network error. Your payment was successful (Ref: ${reference}). Please contact support to confirm your order.`,
          { autoClose: false },
        );
      } else {
        toast.error(
          error.response?.data?.message ||
            "An error occurred. Please contact support if payment was deducted.",
        );
      }
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const payWithPaystack = async () => {
    if (isProcessingPayment) return;

    if (!validateForm()) {
      toast.error(
        isPickup
          ? "Please fill in your name, email, and phone number for pickup."
          : "Please fill in all delivery information fields.",
      );
      return;
    }

    const orderItems = buildOrderItems();
    if (orderItems.length === 0) {
      toast.error("Your cart is empty.");
      return;
    }

    if (!window.PaystackPop) {
      toast.error("Paystack is still loading, please try again in a moment.");
      return;
    }

    updateMetaAdvancedMatching(formData);
    setIsProcessingPayment(true);
    const wasGuestSnapshot = isGuestMode || !token;

    try {
      const normalizedAddress = {
        ...formData,
        country: isPickup ? "Nigeria" : selectedCountry || formData.country,
        deliveryLocation: isPickup
          ? pickupLabel
          : formData.deliveryLocation || selectedLocation,
      };

      const initPayload = {
        address: normalizedAddress,
        items: orderItems,
        paymentPlan,
        fulfillmentMethod,
        ...(isDiscountWaitlistEnabled && discountData?.code
          ? { discountCode: discountData.code }
          : {}),
      };

      const headers = token ? { token } : {};
      const initRes = await axios.post(
        backendUrl + "/api/order/paystack/initialize",
        initPayload,
        { headers, timeout: 20000 },
      );

      if (!initRes.data?.success || !initRes.data?.accessCode) {
        toast.error(
          initRes.data?.message || "Unable to start payment. Please try again.",
        );
        setIsProcessingPayment(false);
        return;
      }

      const { accessCode, reference } = initRes.data;
      const paystack = new window.PaystackPop();
      paystack.resumeTransaction(accessCode, {
        onSuccess: (transaction) => {
          verifyInitializedOrder(
            transaction?.reference || reference,
            orderItems,
            wasGuestSnapshot,
          );
        },
        onCancel: () => {
          setIsProcessingPayment(false);
          toast.info("Payment cancelled");
        },
        onError: (err) => {
          console.error("Paystack inline error:", err);
          setIsProcessingPayment(false);
          toast.error("Unable to open Paystack checkout. Please try again.");
        },
      });
    } catch (error) {
      console.error("Payment initialization error:", error);
      setIsProcessingPayment(false);
      toast.error(
        error.response?.data?.message ||
          "Unable to initialize payment. Please check your details and try again.",
      );
    }
  };

  const onSubmitHandler = async (e) => {
    e.preventDefault();
    if (method === "paystack") {
      await payWithPaystack();
    }
  };

  return (
    <div className="">
      <form
        onSubmit={onSubmitHandler}
        className="flex flex-col sm:flex-row justify-between gap-4 pt-5 sm:pt-14 min-h-[80vh] border-t"
      >
        {/* LEFT SIDE */}
        <div className="flex flex-col gap-4 w-full sm:max-w-[480px]">
          {/* Exhibition Pickup & Part Payment Selector — shown FIRST so customers choose before filling address fields */}
          {cartEligibility.featureEnabled && (
            <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 p-5">
              <div className="text-lg sm:text-xl mb-3">
                <Title text1={"CHECKOUT"} text2={"OPTION"} />
              </div>

              <div className="space-y-2.5">
                {/* Option 1: Pay 50% Deposit (Exhibition Pickup) */}
                <button
                  type="button"
                  disabled={!cartEligibility.canUseExhibitionPickup}
                  onClick={() => setCheckoutOption("part_pickup")}
                  className={`w-full text-left rounded-lg border-2 p-3.5 transition ${
                    checkoutOption === "part_pickup"
                      ? "border-[#691110] bg-red-50/40"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  } ${
                    !cartEligibility.canUseExhibitionPickup
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-1 w-4 h-4 rounded-full border flex-shrink-0 ${
                        checkoutOption === "part_pickup"
                          ? "border-[#691110] bg-[#691110]"
                          : "border-gray-400"
                      }`}
                    />
                    <div className="flex-1">
                      <span className="font-semibold text-sm text-gray-900">
                        Pay {depositPercent}% Deposit — {pickupLabel}
                      </span>
                      <p className="text-xs text-gray-600 mt-1">
                        Pay {depositPercent}% now to reserve your order and settle the remaining{" "}
                        {100 - depositPercent}% in person at pickup.
                      </p>
                    </div>
                  </div>
                </button>

                {/* Option 2: Pay 100% Full — Exhibition Pickup (Pre-order Pickup) */}
                {paymentConfig?.allowFullPaymentPickup !== false && (
                  <button
                    type="button"
                    disabled={!cartEligibility.canUseExhibitionPickup}
                    onClick={() => setCheckoutOption("full_pickup")}
                    className={`w-full text-left rounded-lg border-2 p-3.5 transition ${
                      checkoutOption === "full_pickup"
                        ? "border-[#691110] bg-red-50/40"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    } ${
                      !cartEligibility.canUseExhibitionPickup
                        ? "opacity-60 cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1 w-4 h-4 rounded-full border flex-shrink-0 ${
                          checkoutOption === "full_pickup"
                            ? "border-[#691110] bg-[#691110]"
                            : "border-gray-400"
                        }`}
                      />
                      <div className="flex-1">
                        <span className="font-semibold text-sm text-gray-900">
                          Pay 100% Now — {pickupLabel}
                        </span>
                        <p className="text-xs text-gray-600 mt-1">
                          Pay in full now and collect your order directly at the exhibition with zero balance due.
                        </p>
                      </div>
                    </div>
                  </button>
                )}

                {/* Option 3: Standard Full Payment + Delivery */}
                <button
                  type="button"
                  onClick={() => setCheckoutOption("full_delivery")}
                  className={`w-full text-left rounded-lg border-2 p-3.5 transition cursor-pointer ${
                    checkoutOption === "full_delivery"
                      ? "border-[#691110] bg-red-50/40"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-1 w-4 h-4 rounded-full border flex-shrink-0 ${
                        checkoutOption === "full_delivery"
                          ? "border-[#691110] bg-[#691110]"
                          : "border-gray-400"
                      }`}
                    />
                    <div className="flex-1">
                      <span className="font-semibold text-sm text-gray-900">
                        Pay in Full — Standard Delivery
                      </span>
                      <p className="text-xs text-gray-600 mt-1">
                        Deliver to your Nigerian or international address.
                      </p>
                    </div>
                  </div>
                </button>
              </div>

              {cartEligibility.ineligibleNames.length > 0 && (
                <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>{pickupLabel} unavailable for this cart:</strong>{" "}
                  {cartEligibility.ineligibleNames.join(", ")}{" "}
                  {cartEligibility.ineligibleNames.length === 1 ? "is" : "are"} not
                  eligible for exhibition pickup. Remove{" "}
                  {cartEligibility.ineligibleNames.length === 1 ? "it" : "them"} to
                  check out for exhibition pickup, or continue with standard delivery.
                </div>
              )}
            </div>
          )}

          <div className="text-xl sm:text-2xl my-3">
            <Title
              text1={isPickup ? "PICKUP" : "DELIVERY"}
              text2={"INFORMATION"}
            />
          </div>

          {isPickup && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold text-amber-900">
                {pickupLabel} — No Delivery Needed
              </p>
              <p className="mt-1 text-amber-800">
                {paymentPlan === "part"
                  ? `You're paying ${depositPercent}% now to reserve your piece(s). Pay the remaining ${100 - depositPercent}% in person when you pick up at the exhibition.`
                  : "You're paying 100% upfront for exhibition pickup with zero delivery fee. Bring your pickup code to collect your order."}
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <input
              onChange={onChangeHandler}
              name="firstName"
              value={formData.firstName}
              className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
              type="text"
              placeholder="First name"
              required
            />
            <input
              onChange={onChangeHandler}
              name="lastName"
              value={formData.lastName}
              className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
              type="text"
              placeholder="Last name"
              required
            />
          </div>

          <input
            onChange={onChangeHandler}
            name="email"
            value={formData.email}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="email"
            placeholder="Email Address"
            required
          />

          {/* Delivery fields are bypassed completely for Exhibition Pickup */}
          {!isPickup && (
            <>
              <select
                name="country"
                value={selectedCountry}
                onChange={onCountryChange}
                className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                required
              >
                <option value="">Select Country</option>
                <option value="Nigeria">Nigeria</option>
                <optgroup label="International">
                  <option value="Canada">Canada</option>
                  <option value="France">France</option>
                  <option value="Ghana">Ghana</option>
                  <option value="Italy">Italy</option>
                  <option value="Qatar">Qatar</option>
                  <option value="South Africa">South Africa</option>
                  <option value="United Arab Emirates">UAE</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="United States">United States</option>
                </optgroup>
              </select>

              {selectedCountry === "Nigeria" && (
                <select
                  name="state"
                  value={formData.state}
                  onChange={handleStateChange}
                  className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                  required
                >
                  <option value="">Select State</option>
                  <option value="Lagos">Lagos</option>
                  <option value="Oyo">Oyo</option>
                  <option value="North">Northern States</option>
                  <option value="East">Eastern States</option>
                </select>
              )}

              {selectedCountry === "Nigeria" &&
                formData.state &&
                formData.state !== "North" &&
                formData.state !== "East" && (
                  <>
                    <select
                      name="location"
                      value={selectedLocation}
                      onChange={onLocationChange}
                      className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                      required
                    >
                      <option value="">Select Delivery Area</option>
                      {filteredLocations.map((loc) => (
                        <optgroup
                          key={loc.location}
                          label={`${loc.location} (${currency}${loc.price.toLocaleString()})`}
                        >
                          {loc.areas.map((area) => (
                            <option key={area} value={area}>
                              {area}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className="m-0 p-0 text-xs text-gray-500">
                      *Shipping fees based on delivery location
                    </p>
                  </>
                )}

              {selectedCountry === "Nigeria" &&
                formData.state &&
                (formData.state === "North" || formData.state === "East") && (
                  <>
                    <input
                      type="text"
                      value={formData.deliveryLocation}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((d) => ({ ...d, deliveryLocation: val }));
                        const matchingGroup = filteredLocations.find(
                          (loc) =>
                            !Array.isArray(loc.areas) ||
                            loc.areas.length === 0 ||
                            loc.areas.every(
                              (a) => !a || a.toString().trim() === "",
                            ) ||
                            loc.areas.some((a) =>
                              a.toLowerCase().includes("other"),
                            ),
                        );
                        if (matchingGroup)
                          setSelectedLocation(matchingGroup.location);
                      }}
                      name="deliveryLocation"
                      className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                      placeholder="Enter state / area"
                      required
                    />
                    <p className="m-0 p-0 text-xs text-gray-500">
                      *Shipping fees based on delivery location
                    </p>
                  </>
                )}

              <input
                onChange={onChangeHandler}
                name="street"
                value={formData.street}
                className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                type="text"
                placeholder="Street"
                required
              />

              <div className="flex gap-3">
                <input
                  onChange={onChangeHandler}
                  name="city"
                  value={formData.city}
                  className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
                  type="text"
                  placeholder="City"
                  required
                />
              </div>
            </>
          )}

          <input
            onChange={onChangeHandler}
            name="phone"
            value={formData.phone}
            className="border border-gray-300 rounded py-1.5 px-3.5 w-full"
            type="tel"
            placeholder="Phone"
            required
          />

          <p className="text-sm text-gray-700">
            *Enter a valid email address to receive your payment receipt
            {isPickup ? " and pickup code" : ""}
          </p>
          {!isPickup && (
            <p className="text-md font-bold">
              NOTE: Please allow us up to 7-10 working days to process your order
            </p>
          )}
        </div>

        {/* RIGHT SIDE */}
        <div className="mt-8 w-full sm:max-w-[460px]">
          {/* Discount Code Section */}
          {isDiscountWaitlistEnabled && (
            <div className="mt-4 min-w-80 bg-gray-50 p-5 rounded-lg border border-gray-200 mb-8">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Apply Discount Code
              </h3>

              {discountData ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <p className="text-sm text-gray-600">Applied Code</p>
                      <p className="text-lg font-bold text-green-700">
                        {discountData.code || discountCode.toUpperCase()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">Discount</p>
                      <p className="text-xl font-bold text-green-700">
                        -{currency}
                        {convertPrice(discountData.discountAmount)}
                      </p>
                    </div>
                  </div>

                  {discountData.discountScope === "collection" && (
                    <div className="mb-3 rounded border border-green-200 bg-white p-3 text-sm text-gray-700">
                      <p>
                        Applies only to:{" "}
                        <span className="font-medium">
                          {discountData.eligibleCollections?.join(", ")}
                        </span>
                      </p>
                      <p className="mt-1">
                        Eligible subtotal: {currency}
                        {convertPrice(discountData.eligibleSubtotal || 0)}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={clearDiscount}
                    className="w-full text-sm text-red-600 hover:text-red-700 font-medium py-2"
                  >
                    Remove Discount
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-2 flex-wrap">
                    <input
                      type="text"
                      value={discountCode}
                      onChange={(e) => setDiscountCode(e.target.value)}
                      placeholder="Enter discount code"
                      className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
                      disabled={discountLoading}
                    />
                    <button
                      type="button"
                      onClick={validateDiscount}
                      disabled={discountLoading || !discountCode.trim()}
                      className="bg-gray-800 text-white px-4 py-2 rounded text-sm font-medium hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {discountLoading ? (
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                          Validating...
                        </span>
                      ) : (
                        "Apply"
                      )}
                    </button>
                  </div>

                  {discountError && (
                    <p className="text-sm text-red-700 bg-red-50 p-3 rounded border border-red-200">
                      {discountError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-8 min-w-80">
            <CartTotal
              discountAmount={getDiscountAmount()}
              isDeliveryFree={!!(discountData?.isDeliveryFree && !isInternational)}
              paymentPlan={paymentPlan}
              fulfillmentMethod={fulfillmentMethod}
              depositPercent={depositPercent}
              pickupLabel={pickupLabel}
            />
          </div>

          <div className="mt-12">
            <Title text1={"PAYMENT"} text2={"METHOD"} />

            <div className="flex gap-3 flex-col lg:flex-row">
              <div
                onClick={() => setMethod("paystack")}
                className={`flex items-center gap-3 border p-2 px-3 cursor-pointer ${
                  method === "paystack" ? "border-green-400" : ""
                }`}
              >
                <p
                  className={`min-w-3.5 h-3.5 border rounded-full ${
                    method === "paystack" ? "bg-green-400" : ""
                  }`}
                ></p>
                <img src={assets.paystack_logo} className="h-5 ms-4" alt="" />
                <span className="text-gray-700 text-sm font-medium mx-4">
                  PAYSTACK
                </span>
              </div>
            </div>

            <div className="w-full text-end mt-8">
              {method === "paystack" ? (
                <button
                  type="button"
                  disabled={isProcessingPayment}
                  onClick={payWithPaystack}
                  className="bg-green-600 hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed text-white px-12 py-3 text-sm font-semibold rounded transition cursor-pointer"
                >
                  {isProcessingPayment
                    ? "Initializing Payment..."
                    : paymentPlan === "part"
                      ? `Pay ${depositPercent}% Deposit (${currency}${convertPrice(getAmountDueNow())})`
                      : isPickup
                        ? `Pay Full for Pickup (${currency}${convertPrice(getAmountDueNow())})`
                        : "Pay with Paystack"}
                </button>
              ) : (
                <p className="text-sm text-right text-gray-700 pt-3">
                  *select paystack for online payment
                </p>
              )}
              {paymentPlan === "part" && getBalanceDueAtPickup() > 0 && (
                <p className="text-xs text-amber-800 mt-2">
                  Remaining {currency}
                  {convertPrice(getBalanceDueAtPickup())} payable in person at{" "}
                  {pickupLabel}.
                </p>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Exhibition Pickup Confirmation Modal */}
      {pickupConfirmation && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 sm:p-8 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-100 text-green-700 text-2xl font-bold mb-3">
              ✓
            </div>
            <h2 className="text-2xl font-bold text-gray-900">
              {pickupConfirmation.paymentPlan === "part"
                ? "Order Reserved!"
                : "Pickup Order Confirmed!"}
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              We&apos;ve sent your confirmation receipt to{" "}
              <span className="font-medium text-gray-900">
                {pickupConfirmation.email}
              </span>
            </p>

            {pickupConfirmation.pickupCode && (
              <div className="mt-5 rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                  {pickupConfirmation.pickupLabel} Code
                </p>
                <p className="text-2xl font-extrabold tracking-widest text-gray-900 mt-1">
                  {pickupConfirmation.pickupCode}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(pickupConfirmation.pickupCode);
                    toast.success("Pickup code copied!");
                  }}
                  className="mt-2 text-xs font-semibold text-amber-900 underline cursor-pointer"
                >
                  Copy Pickup Code
                </button>
              </div>
            )}

            <div className="mt-5 bg-gray-50 rounded-xl p-4 text-sm space-y-1.5 text-left border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-600">Order ID</span>
                <span className="font-mono text-xs font-semibold text-gray-900">
                  {pickupConfirmation.orderId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Order Total</span>
                <span className="font-semibold text-gray-900">
                  ₦{Number(pickupConfirmation.totalAmount || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-green-700 font-semibold">
                <span>Paid Now</span>
                <span>
                  ₦{Number(pickupConfirmation.amountPaid || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-gray-200 font-bold text-amber-900">
                <span>Balance Due at Pickup</span>
                <span>
                  {Number(pickupConfirmation.balanceDue || 0) > 0
                    ? `₦${Number(pickupConfirmation.balanceDue).toLocaleString()}`
                    : "₦0 (Paid in Full)"}
                </span>
              </div>
            </div>

            <p className="text-xs text-gray-500 mt-4">
              Please screenshot or save your pickup code and present it at the
              Aesthesia Haven booth.
            </p>

            <button
              type="button"
              onClick={() => {
                const goHome = pickupConfirmation.wasGuest;
                setPickupConfirmation(null);
                navigate(goHome ? "/" : "/orders");
              }}
              className="mt-5 w-full bg-[#691110] hover:bg-red-900 text-white py-3 rounded-lg font-semibold transition cursor-pointer"
            >
              {pickupConfirmation.wasGuest ? "Continue Shopping" : "View My Orders"}
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
          <div className="bg-white p-10 rounded relative max-w-md mx-4">
            <div className="flex items-center">
              <p>
                PS: Shipping to the US? Check our{" "}
                <Link to="/shipping-policy" className="text-blue-700 underline">
                  shipping policy
                </Link>{" "}
                for customs and import tax details
              </p>
            </div>
            <button
              className="absolute top-2 right-2 bg-red-700 hover:bg-red-800 transition text-white px-4 py-2 rounded-full text-base font-semibold shadow cursor-pointer"
              onClick={() => setShowModal(false)}
              title="Close"
            >
              X
            </button>
          </div>
        </div>
      )}

      {/* Authentication Required Modal */}
      {showAuthModal && !token && !isGuestMode && !pickupConfirmation && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-2xl max-w-sm w-full mx-4 p-8 text-center">
            <div className="mb-6">
              <h2 className="text-3xl font-bold text-gray-900 mb-2">
                Ready to Checkout?
              </h2>
              <p className="text-gray-600">
                Sign in, create an account, or proceed as guest
              </p>
            </div>

            <div className="space-y-3 mb-8">
              <p className="text-sm text-gray-600 bg-blue-50 p-4 rounded">
                ✓ Save your cart for later <br />
                ✓ Track your orders <br />✓ Faster checkout next time
              </p>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => {
                  setShowAuthModal(false);
                  navigate("/login?mode=signup");
                }}
                className="w-full bg-red-800 text-white py-3 rounded font-semibold hover:bg-red-700 transition duration-200"
              >
                Create New Account
              </button>

              <button
                onClick={() => {
                  setShowAuthModal(false);
                  navigate("/login?mode=login");
                }}
                className="w-full bg-gray-200 text-gray-900 py-3 rounded font-semibold hover:bg-gray-300 transition duration-200"
              >
                Sign In
              </button>

              <button
                onClick={() => {
                  setIsGuestMode(true);
                  setShowAuthModal(false);
                  toast.info(
                    "Proceeding as guest. Please fill in your details.",
                  );
                }}
                className="w-full bg-green-600 text-white py-3 rounded font-semibold hover:bg-green-700 transition duration-200"
              >
                Proceed as Guest
              </button>

              <button
                onClick={() => setShowAuthModal(false)}
                className="w-full text-gray-600 py-3 rounded font-semibold hover:bg-gray-100 transition duration-200"
              >
                Continue Shopping
              </button>
            </div>

            <p className="text-xs text-gray-500 mt-6">
              {isGuestMode
                ? "You're checking out as a guest. Sign in to track your orders."
                : "Your cart items are saved locally and will sync when you log in"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlaceOrder;
