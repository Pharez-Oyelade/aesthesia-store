import React, { useContext } from "react";
import { shopContext } from "../context/ShopContext";
import Title from "./Title";

const CartTotal = ({
  discountAmount = 0,
  isDeliveryFree = false,
  paymentPlan = "full",
  fulfillmentMethod = "delivery",
  depositPercent = 50,
  pickupLabel = "Exhibition Pickup",
}) => {
  const {
    currency,
    currencyCode,
    getCartAmount,
    convertPrice,
    getShippingCost,
    isInternational,
    getPlusSizeFee,
    getCustomColorFee,
    PLUS_SIZE_FEE,
    CUSTOM_COLOR_FEE,
  } = useContext(shopContext);

  const isPickup = fulfillmentMethod === "pickup";
  const isPartPayment = paymentPlan === "part";
  const plusSizeFee = getPlusSizeFee();
  const customColorFee = getCustomColorFee();
  const effectiveShipping = isPickup || isDeliveryFree ? 0 : getShippingCost();
  const subtotal =
    getCartAmount() + effectiveShipping + plusSizeFee + customColorFee;
  const finalTotal = getCartAmount() === 0 ? 0 : Math.max(subtotal - discountAmount, 0);
  const depositAmount = isPartPayment
    ? Math.ceil((finalTotal * depositPercent) / 100)
    : finalTotal;
  const balanceDue = Math.max(finalTotal - depositAmount, 0);

  return (
    <div className="w-full">
      <div className="text-2xl">
        <Title text1={"CART"} text2={"TOTALS"} />
      </div>

      <div className="flex flex-col gap-2 mt-2 text-sm">
        <div className="flex justify-between">
          <p>Subtotal</p>
          <p>
            {currency}
            {convertPrice(getCartAmount())}
          </p>
        </div>
        <hr />
        <div className="flex justify-between">
          <p>
            Shipping Fee{" "}
            {isPickup
              ? `(${pickupLabel})`
              : isInternational
                ? "(international)"
                : "(local)"}
          </p>
          {isPickup ? (
            <p className="text-green-600 font-medium">Free (Pickup)</p>
          ) : isDeliveryFree ? (
            <p className="text-green-600 font-medium">Free</p>
          ) : (
            <p>
              {currency}
              {convertPrice(getShippingCost())}
            </p>
          )}
        </div>
        <hr />

        {/* Plus Size Fee - Only show if applicable */}
        {plusSizeFee > 0 && (
          <>
            <div className="flex justify-between">
              <p className="flex items-center gap-1">
                Plus Size Fee (Size 18+)
                <span className="text-xs text-gray-500">
                  ({currency}
                  {convertPrice(PLUS_SIZE_FEE)} per item)
                </span>
              </p>
              <p>
                {currency}
                {convertPrice(plusSizeFee)}
              </p>
            </div>
            <hr />
          </>
        )}

        {/* Custom Color Fee - Only show if applicable */}
        {customColorFee > 0 && (
          <>
            <div className="flex justify-between">
              <p className="flex items-center gap-1">
                Custom Color Fee
                <span className="text-xs text-gray-500">
                  ({currency}
                  {convertPrice(CUSTOM_COLOR_FEE)} per item)
                </span>
              </p>
              <p>
                {currency}
                {convertPrice(customColorFee)}
              </p>
            </div>
            <hr />
          </>
        )}

        {/* Discount - Show if applied */}
        {discountAmount > 0 && (
          <>
            <div className="flex justify-between text-green-600">
              <p className="font-medium">Discount</p>
              <p className="font-medium">
                -{currency}
                {convertPrice(discountAmount)}
              </p>
            </div>
            <hr />
          </>
        )}

        <div className="flex justify-between">
          <b>{isPartPayment ? "Order Total" : "Total"}</b>
          <b>
            {currency}
            {convertPrice(finalTotal)}
          </b>
        </div>

        {isPartPayment && finalTotal > 0 && (
          <>
            <hr />
            <div className="flex justify-between text-green-700 font-semibold text-base">
              <p>Pay Now ({depositPercent}% Deposit)</p>
              <p>
                {currency}
                {convertPrice(depositAmount)}
              </p>
            </div>
            <div className="flex justify-between text-amber-800 font-semibold">
              <p>Balance Due at {pickupLabel} ({100 - depositPercent}%)</p>
              <p>
                {currency}
                {convertPrice(balanceDue)}
              </p>
            </div>
          </>
        )}

        {currencyCode !== "NGN" && depositAmount > 0 && (
          <p className="text-xs text-gray-500 pt-1">
            Paystack charges in NGN: ₦{depositAmount.toLocaleString("en-NG")}
          </p>
        )}
      </div>
    </div>
  );
};

export default CartTotal;
