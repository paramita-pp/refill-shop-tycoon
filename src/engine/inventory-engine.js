import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import { cloneState } from "../state/game-state.js";

const productsById = new Map(products.map((product) => [product.productId, product]));

export function getProduct(productId) {
  return productsById.get(productId) || null;
}

function getCurrentPurchaseCostMultiplier(state) {
  if (!state?.shop || !Array.isArray(state.days)) {
    return null;
  }
  const day = state.days.find((record) => record && record.day === state.shop.currentDay);
  const multiplier = day?.eventApplied?.purchaseCostMultiplier;
  return Number.isFinite(multiplier) && multiplier > 0 ? multiplier : null;
}

export function getSupplierUnitCost(state, productId) {
  const product = getProduct(productId);
  if (!product) {
    return null;
  }
  const multiplier = getCurrentPurchaseCostMultiplier(state);
  if (multiplier === null) {
    return null;
  }
  const unitCost = Math.floor(product.baseCost * multiplier + 0.5);
  return Number.isSafeInteger(unitCost) && unitCost > 0 ? unitCost : null;
}

export function getInventoryTotals(state) {
  if (!state?.inventory || typeof state.inventory !== "object") {
    return null;
  }
  const inventoryIds = Object.keys(state.inventory);
  if (inventoryIds.length !== products.length || inventoryIds.some((productId) => !productsById.has(productId))) {
    return null;
  }

  let quantity = 0;
  let inventoryValue = 0;
  for (const product of products) {
    const item = state.inventory[product.productId];
    if (
      !item ||
      !Number.isSafeInteger(item.quantityOnHand) ||
      item.quantityOnHand < 0 ||
      !Number.isSafeInteger(item.inventoryValue) ||
      item.inventoryValue < 0 ||
      ((item.quantityOnHand === 0) !== (item.inventoryValue === 0))
    ) {
      return null;
    }
    quantity += item.quantityOnHand;
    inventoryValue += item.inventoryValue;
    if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(inventoryValue)) {
      return null;
    }
  }
  return { quantity, inventoryValue };
}

export function getPriceBounds(productId) {
  const product = getProduct(productId);
  if (!product) {
    return null;
  }
  const marketPriceBaht = product.marketPrice / 100;
  return {
    minBaht: Math.ceil(marketPriceBaht * gameConfig.priceMinRatio),
    maxBaht: Math.floor(marketPriceBaht * gameConfig.priceMaxRatio)
  };
}

export function getUnitEconomics(state, productId) {
  const product = getProduct(productId);
  const item = state?.inventory?.[productId];
  if (!product || !item) {
    return null;
  }
  const supplierCost = getSupplierUnitCost(state, productId);
  if (supplierCost === null) {
    return null;
  }
  const averageUnitCost = item.quantityOnHand === 0
    ? null
    : item.inventoryValue / item.quantityOnHand;
  const costBasis = averageUnitCost ?? supplierCost;
  const unitGrossProfit = item.sellingPrice - costBasis;
  return {
    averageUnitCost,
    costBasis,
    unitGrossProfit,
    belowCost: unitGrossProfit < 0
  };
}

function invalid(error) {
  return { ok: false, error };
}

function validatePlanningState(state) {
  if (!state || !state.shop || !state.inventory) {
    return "Game state is malformed.";
  }
  if (typeof state.sessionId !== "string" || state.sessionId.length === 0) {
    return "Game session ID is invalid.";
  }
  if (state.shop.phase !== "planning") {
    return "Inventory and price changes are only allowed during planning.";
  }
  if (!Number.isInteger(state.shop.currentDay) || state.shop.currentDay < 1 || state.shop.currentDay > gameConfig.durationDays) {
    return "Current game day is invalid.";
  }
  if (!Number.isSafeInteger(state.shop.cash) || state.shop.cash < 0) {
    return "Available cash is invalid.";
  }
  if (!Number.isSafeInteger(state.shop.outstandingExpenses) || state.shop.outstandingExpenses < 0) {
    return "Outstanding expenses are invalid.";
  }
  if (!Number.isSafeInteger(state.shop.storageCapacity) || state.shop.storageCapacity < 0) {
    return "Storage capacity is invalid.";
  }
  if (!Number.isSafeInteger(state.shop.revision) || state.shop.revision < 0 || state.shop.revision === Number.MAX_SAFE_INTEGER) {
    return "Game state revision is invalid.";
  }
  return null;
}

export function purchaseInventory(state, productId, quantity) {
  const stateError = validatePlanningState(state);
  if (stateError) {
    return invalid(stateError);
  }
  const product = getProduct(productId);
  if (!product) {
    return invalid("Select a valid product.");
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return invalid("Purchase quantity must be a positive whole number.");
  }
  if (state.shop.outstandingExpenses > 0) {
    return invalid("Purchases are unavailable while outstanding expenses remain.");
  }
  const totals = getInventoryTotals(state);
  if (!totals) {
    return invalid("Inventory balances are invalid.");
  }
  const resultingQuantity = totals.quantity + quantity;
  if (!Number.isSafeInteger(resultingQuantity) || resultingQuantity > state.shop.storageCapacity) {
    return invalid("Purchase exceeds available storage capacity.");
  }

  const unitCost = getSupplierUnitCost(state, productId);
  if (unitCost === null) {
    return invalid("Supplier cost is invalid for the current day.");
  }
  const purchaseCost = quantity * unitCost;
  if (!Number.isSafeInteger(purchaseCost)) {
    return invalid("Purchase total exceeds the supported money range.");
  }
  if (purchaseCost > state.shop.cash) {
    return invalid("Insufficient cash for this purchase.");
  }
  const item = state.inventory[productId];
  if (!item || !Number.isSafeInteger(item.inventoryValue + purchaseCost)) {
    return invalid("Inventory value exceeds the supported money range.");
  }
  if (!Array.isArray(state.purchases)) {
    return invalid("Purchase history is invalid.");
  }
  if (state.purchases.some((transaction) => !transaction || typeof transaction.purchaseId !== "string")) {
    return invalid("Purchase history contains an invalid transaction.");
  }

  const purchaseId = `${state.sessionId}-purchase-${state.purchases.length + 1}`;
  if (state.purchases.some((transaction) => transaction.purchaseId === purchaseId)) {
    return invalid("Purchase history contains a duplicate transaction ID.");
  }

  const next = cloneState(state);
  const nextItem = next.inventory[productId];
  nextItem.quantityOnHand += quantity;
  nextItem.inventoryValue += purchaseCost;
  next.shop.cash -= purchaseCost;
  next.shop.revision += 1;
  next.updatedAt = new Date().toISOString();
  const transaction = {
    purchaseId,
    sessionId: state.sessionId,
    day: state.shop.currentDay,
    productId,
    quantity,
    unitCost,
    purchaseCost
  };
  next.purchases.push(transaction);
  return { ok: true, state: next, transaction };
}

export function consumeInventory(state, productId, quantity) {
  if (!state?.shop || state.shop.phase !== "simulating") {
    return invalid("Inventory can only be consumed during simulation.");
  }
  if (!Number.isSafeInteger(state.shop.revision) || state.shop.revision < 0 || state.shop.revision === Number.MAX_SAFE_INTEGER) {
    return invalid("Game state revision is invalid.");
  }
  const product = getProduct(productId);
  if (!product) {
    return invalid("Select a valid product.");
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return invalid("Sale quantity must be a positive whole number.");
  }
  const totals = getInventoryTotals(state);
  if (!totals) {
    return invalid("Inventory balances are invalid.");
  }
  const item = state.inventory[productId];
  if (quantity > item.quantityOnHand) {
    return invalid("Sale quantity exceeds available stock.");
  }

  const unitCost = item.inventoryValue / item.quantityOnHand;
  const cogs = quantity === item.quantityOnHand
    ? item.inventoryValue
    : Number(
      (BigInt(item.inventoryValue) * BigInt(quantity) + BigInt(item.quantityOnHand) / 2n) /
      BigInt(item.quantityOnHand)
    );
  const next = cloneState(state);
  next.inventory[productId].quantityOnHand -= quantity;
  next.inventory[productId].inventoryValue -= cogs;
  next.shop.revision += 1;
  next.updatedAt = new Date().toISOString();
  return {
    ok: true,
    state: next,
    quantity,
    unitCost,
    cogs
  };
}

export function setSellingPrice(state, productId, priceBaht) {
  const stateError = validatePlanningState(state);
  if (stateError) {
    return invalid(stateError);
  }
  const product = getProduct(productId);
  if (!product || !state.inventory[productId]) {
    return invalid("Select a valid product.");
  }
  if (!getInventoryTotals(state)) {
    return invalid("Inventory balances are invalid.");
  }
  const bounds = getPriceBounds(productId);
  if (!Number.isSafeInteger(priceBaht)) {
    return invalid("Selling price must be a whole number of baht.");
  }
  if (priceBaht < bounds.minBaht || priceBaht > bounds.maxBaht) {
    return invalid(`Selling price must be between ฿${bounds.minBaht} and ฿${bounds.maxBaht}.`);
  }

  const next = cloneState(state);
  next.inventory[productId].sellingPrice = priceBaht * 100;
  next.shop.revision += 1;
  next.updatedAt = new Date().toISOString();
  return { ok: true, state: next };
}
