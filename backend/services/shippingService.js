import axios from "axios";
import {
  getOrderItemSetPiece,
  parseMeasurementsSafe,
  resolveProductOptionPricing,
  SET_PIECE_KEY,
} from "../utils/setPieceHelpers.js";

// International shipping rates by weight tiers (in NGN) — synced with storefront
export const INTERNATIONAL_RATES = {
  UK: [
    { min: 0, max: 0.9, price: 65000 },
    { min: 1, max: 1.4, price: 68000 },
    { min: 1.5, max: 1.9, price: 70000 },
    { min: 2.0, max: 2.4, price: 73000 },
    { min: 2.5, max: 2.9, price: 88000 },
    { min: 3.0, max: 3.4, price: 108000 },
    { min: 3.5, max: 3.9, price: 125000 },
    { min: 4.0, max: 4.4, price: 145000 },
    { min: 4.5, max: 4.9, price: 160000 },
    { min: 5.0, max: Infinity, price: 180000 },
  ],
  US: [
    { min: 0, max: 0.9, price: 79000 },
    { min: 1, max: 1.4, price: 81000 },
    { min: 1.5, max: 1.9, price: 83000 },
    { min: 2.0, max: 2.4, price: 85000 },
    { min: 2.5, max: 2.9, price: 110000 },
    { min: 3.0, max: 3.4, price: 135000 },
    { min: 3.5, max: 3.9, price: 160000 },
    { min: 4.0, max: 4.4, price: 185000 },
    { min: 4.5, max: 4.9, price: 213000 },
    { min: 5.0, max: Infinity, price: 238000 },
  ],
  CA: [
    { min: 0, max: 0.9, price: 79000 },
    { min: 1, max: 1.4, price: 81000 },
    { min: 1.5, max: 1.9, price: 83000 },
    { min: 2.0, max: 2.4, price: 85000 },
    { min: 2.5, max: 2.9, price: 110000 },
    { min: 3.0, max: 3.4, price: 135000 },
    { min: 3.5, max: 3.9, price: 160000 },
    { min: 4.0, max: 4.4, price: 185000 },
    { min: 4.5, max: 4.9, price: 213000 },
    { min: 5.0, max: Infinity, price: 238000 },
  ],
  UAE: [
    { min: 0, max: 0.9, price: 100000 },
    { min: 1, max: 1.4, price: 104000 },
    { min: 1.5, max: 1.9, price: 106500 },
    { min: 2.0, max: 2.4, price: 108000 },
    { min: 2.5, max: 2.9, price: 134000 },
    { min: 3.0, max: 3.4, price: 163000 },
    { min: 3.5, max: 3.9, price: 192000 },
    { min: 4.0, max: 4.4, price: 221000 },
    { min: 4.5, max: 4.9, price: 252000 },
    { min: 5.0, max: Infinity, price: 279500 },
  ],
  QA: [
    { min: 0, max: 0.9, price: 100000 },
    { min: 1, max: 1.4, price: 104000 },
    { min: 1.5, max: 1.9, price: 106500 },
    { min: 2.0, max: 2.4, price: 108000 },
    { min: 2.5, max: 2.9, price: 134000 },
    { min: 3.0, max: 3.4, price: 163000 },
    { min: 3.5, max: 3.9, price: 192000 },
    { min: 4.0, max: 4.4, price: 221000 },
    { min: 4.5, max: 4.9, price: 252000 },
    { min: 5.0, max: Infinity, price: 279500 },
  ],
  FR: [
    { min: 0, max: 0.9, price: 90000 },
    { min: 1, max: 1.4, price: 93000 },
    { min: 1.5, max: 1.9, price: 95000 },
    { min: 2.0, max: 2.4, price: 96000 },
    { min: 2.5, max: 2.9, price: 122000 },
    { min: 3.0, max: 3.4, price: 148000 },
    { min: 3.5, max: 3.9, price: 173000 },
    { min: 4.0, max: 4.4, price: 198000 },
    { min: 4.5, max: 4.9, price: 223000 },
    { min: 5.0, max: Infinity, price: 250000 },
  ],
  IT: [
    { min: 0, max: 0.9, price: 90000 },
    { min: 1, max: 1.4, price: 93000 },
    { min: 1.5, max: 1.9, price: 95000 },
    { min: 2.0, max: 2.4, price: 96000 },
    { min: 2.5, max: 2.9, price: 122000 },
    { min: 3.0, max: 3.4, price: 148000 },
    { min: 3.5, max: 3.9, price: 173000 },
    { min: 4.0, max: 4.4, price: 198000 },
    { min: 4.5, max: 4.9, price: 223000 },
    { min: 5.0, max: Infinity, price: 250000 },
  ],
  GH: [
    { min: 0, max: 0.9, price: 70000 },
    { min: 1, max: 1.4, price: 72000 },
    { min: 1.5, max: 1.9, price: 73500 },
    { min: 2.0, max: 2.4, price: 75000 },
    { min: 2.5, max: 2.9, price: 95000 },
    { min: 3.0, max: 3.4, price: 115000 },
    { min: 3.5, max: 3.9, price: 131000 },
    { min: 4.0, max: 4.4, price: 149500 },
    { min: 4.5, max: 4.9, price: 168000 },
    { min: 5.0, max: Infinity, price: 185000 },
  ],
  ZA: [
    { min: 0, max: 0.9, price: 77000 },
    { min: 1, max: 1.4, price: 79500 },
    { min: 1.5, max: 1.9, price: 81500 },
    { min: 2.0, max: 2.4, price: 83000 },
    { min: 2.5, max: 2.9, price: 109000 },
    { min: 3.0, max: 3.4, price: 132500 },
    { min: 3.5, max: 3.9, price: 156500 },
    { min: 4.0, max: 4.4, price: 180000 },
    { min: 4.5, max: 4.9, price: 204000 },
    { min: 5.0, max: Infinity, price: 227000 },
  ],
};

// Country code mapping
export const COUNTRY_CODES = {
  "United States": "US",
  "United Kingdom": "UK",
  Canada: "CA",
  Australia: "AU",
  Germany: "DE",
  France: "FR",
  Italy: "IT",
  Spain: "ES",
  Netherlands: "NL",
  Belgium: "BE",
  "United Arab Emirates": "UAE",
  UAE: "UAE",
  Qatar: "QA",
  Ghana: "GH",
  "South Africa": "ZA",
};

// Local Nigerian delivery zones (in NGN) — synced with ShopContext.jsx
export const LOCAL_DELIVERY_ZONES = [
  {
    location: "Oyo",
    state: "Oyo",
    price: 15000,
    areas: ["Ibadan"],
  },
  {
    location: "Northern States",
    state: "North",
    price: 20000,
    areas: ["Others(Enter state manually)"],
  },
  {
    location: "Eastern States",
    state: "East",
    price: 22000,
    areas: ["Others(Enter state manually)"],
  },
  {
    location: "Lagos Island 1",
    state: "Lagos",
    price: 5000,
    areas: [
      "Oniru",
      "Oriental",
      "Freedom Way",
      "Lekki Phase 1",
      "Banana Island",
      "VI",
      "Ikoyi",
      "Obalende",
      "Lagos Island",
    ],
  },
  {
    location: "Lagos Island 2",
    state: "Lagos",
    price: 7000,
    areas: [
      "Chevron",
      "Agungi",
      "Jakande",
      "Ikate",
      "Elegushi",
      "Osapa London",
      "Ogombo",
      "Abraham Adesanya",
      "LBS",
      "Sangotedo",
      "Ajah",
      "VGC",
    ],
  },
  {
    location: "Lagos Mainland 1",
    state: "Lagos",
    price: 4000,
    areas: [
      "Gbagada",
      "Palmgroove",
      "Onipan",
      "Anthony",
      "Maryland",
      "Ikeja",
      "Oshodi",
      "Ojota",
      "Alapere",
      "Ketu",
      "Bariga",
      "Magodo",
      "Ogudu",
    ],
  },
  {
    location: "Lagos Mainland 2",
    state: "Lagos",
    price: 5000,
    areas: [
      "Yaba",
      "Surulere",
      "Costain",
      "Mushin",
      "Ilupeju",
      "Omole Phase 1",
      "Omole Phase 2",
      "Ebute meta",
      "Shomolu",
      "Isolo",
      "Ajao Estate",
    ],
  },
  {
    location: "Lagos Island 3",
    state: "Lagos",
    price: 8000,
    areas: ["Epe", "Lakowe", "Awoyaya & closest axis"],
  },
  {
    location: "Lagos Mainland 3",
    state: "Lagos",
    price: 5000,
    areas: [
      "Berger",
      "Iju",
      "Ishaga",
      "Ikorodu",
      "Ojo",
      "Ayobo",
      "Alaba",
      "Agbado",
      "satellite",
      "trade fair",
      "UBA",
      "Ogba",
      "Festac",
      "Ejigbo",
      "Igando",
      "Ikotun",
      "Ipaja",
      "Agbulegba",
      "Iju Ishaga & surrounding",
      "Egbeda",
    ],
  },
];

const normalizeText = (value = "") => String(value || "").trim().toLowerCase();

const normalizeWeightToGrams = (rawWeight) => {
  const numeric = Number(rawWeight) || 0;
  if (numeric <= 0) return 0;
  return numeric < 10 ? numeric * 1000 : numeric;
};

export function calculateCartWeight(cartItems, products) {
  let totalWeight = 0; // in grams

  for (const itemId in cartItems) {
    const product = products.find((p) => String(p._id) === String(itemId));
    if (!product) continue;

    for (const size in cartItems[itemId]) {
      for (const colorKey in cartItems[itemId][size]) {
        for (const mKey in cartItems[itemId][size][colorKey]) {
          const quantity = cartItems[itemId][size][colorKey][mKey];
          if (quantity > 0) {
            const parsedMeasurements = parseMeasurementsSafe(mKey);
            const setPiece = parsedMeasurements[SET_PIECE_KEY] || "";
            const resolvedWeight = resolveProductOptionPricing(
              product,
              setPiece,
            ).weight;
            if (resolvedWeight > 0) {
              totalWeight += normalizeWeightToGrams(resolvedWeight) * quantity;
            }
          }
        }
      }
    }
  }

  return totalWeight; // Returns weight in grams
}

export function calculateOrderWeightFromItems(items = [], productsById = new Map()) {
  let totalWeight = 0;

  for (const item of items) {
    const productId = String(item?._id || item?.productId || "");
    const product = productsById.get(productId);
    const quantity = Number(item?.quantity) || 0;
    if (!product || quantity <= 0) continue;

    const setPiece = getOrderItemSetPiece(item);
    const resolvedWeight = resolveProductOptionPricing(product, setPiece).weight;
    totalWeight += normalizeWeightToGrams(resolvedWeight) * quantity;
  }

  return totalWeight;
}

export function calculateInternationalShipping(country, weightInGrams) {
  const countryCode = COUNTRY_CODES[country] || "DEFAULT";
  const weightTiers = INTERNATIONAL_RATES[countryCode];

  const weightInKg = (Number(weightInGrams) || 0) / 1000;
  const weightRounded = Math.ceil(weightInKg * 10) / 10;

  if (!weightTiers) {
    return Math.ceil(13000 + 8000 * weightRounded);
  }

  for (const tier of weightTiers) {
    if (weightRounded >= tier.min && weightRounded <= tier.max) {
      return tier.price;
    }
  }

  return weightTiers[weightTiers.length - 1].price;
}

export function calculateLocalShipping({ state = "", deliveryLocation = "" } = {}) {
  const normalizedLocation = normalizeText(deliveryLocation);
  const normalizedState = normalizeText(state);

  // Check manual-entry regions first so free-text input can never collide with Lagos area names
  if (normalizedState === "north" || normalizedState === "northern states") {
    return 20000;
  }
  if (normalizedState === "east" || normalizedState === "eastern states") {
    return 22000;
  }

  if (normalizedLocation) {
    const matchByArea = LOCAL_DELIVERY_ZONES.find((zone) =>
      zone.areas.some((area) => normalizeText(area) === normalizedLocation),
    );
    if (matchByArea) return matchByArea.price;

    const matchByGroup = LOCAL_DELIVERY_ZONES.find(
      (zone) => normalizeText(zone.location) === normalizedLocation,
    );
    if (matchByGroup) return matchByGroup.price;
  }

  if (normalizedState === "oyo") {
    return 15000;
  }

  return null;
}

export function isInternationalOrder(country) {
  return Boolean(
    country &&
      country !== "Nigeria" &&
      !["Lagos Mainland", "Lagos Island", "Abuja", "Other"].includes(country),
  );
}

export function calculateOrderShipping({
  address = {},
  items = [],
  productsById = new Map(),
  fulfillmentMethod = "delivery",
  isDeliveryFree = false,
} = {}) {
  if (fulfillmentMethod === "pickup") {
    return { valid: true, shippingFee: 0, isInternational: false };
  }

  const country = String(address?.country || "").trim();
  if (!country) {
    return {
      valid: false,
      shippingFee: 0,
      isInternational: false,
      message: "Delivery country is required",
    };
  }

  if (isInternationalOrder(country)) {
    const weightInGrams = calculateOrderWeightFromItems(items, productsById);
    const shippingFee = calculateInternationalShipping(country, weightInGrams);
    return { valid: true, shippingFee, isInternational: true };
  }

  if (isDeliveryFree) {
    return { valid: true, shippingFee: 0, isInternational: false };
  }

  const localFee = calculateLocalShipping({
    state: address?.state,
    deliveryLocation: address?.deliveryLocation,
  });

  if (localFee === null) {
    return {
      valid: false,
      shippingFee: 0,
      isInternational: false,
      message: "Please select a valid Nigerian delivery area",
    };
  }

  return { valid: true, shippingFee: localFee, isInternational: false };
}

export async function getShippingRatesFromAPI(country, weightInGrams) {
  try {
    const response = await axios.post(
      "https://api.shipping-service.com/rates",
      {
        origin: "NG",
        destination: country,
        weight: weightInGrams,
        currency: "NGN",
      },
    );

    return response.data.rates;
  } catch (error) {
    console.log("Shipping API error:", error);
    return calculateInternationalShipping(country, weightInGrams);
  }
}
