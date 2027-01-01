import products from "../config/products.json" with { type: "json" };
import { getInventoryTotals, getSupplierUnitCost, purchaseInventory } from "../engine/inventory-engine.js";

function invalidPreview(errors, details = {}) {
  return {
    ok: false,
    errors,
    lines: details.lines || [],
    totalCost: details.totalCost ?? 0,
    proposedUnits: details.proposedUnits ?? 0,
    remainingCash: details.remainingCash ?? null,
    remainingCapacity: details.remainingCapacity ?? null
  };
}

export function previewRestock(state, quantities) {
  if (!state?.shop || !state.inventory || !quantities || typeof quantities !== "object") {
    return invalidPreview(["Game state or proposed quantities are invalid."]);
  }
  const totals = getInventoryTotals(state);
  if (!totals) {
    return invalidPreview(["Current inventory balances are invalid."]);
  }

  const lines = [];
  const knownProducts = new Set(products.map((product) => product.productId));
  const errors = Object.keys(quantities)
    .filter((productId) => !knownProducts.has(productId))
    .map((productId) => `Unknown product: ${productId}.`);
  let totalCost = 0;
  let proposedUnits = 0;
  for (const product of products) {
    const quantity = quantities[product.productId] ?? 0;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      errors.push(`${product.name}: enter a nonnegative whole quantity.`);
      continue;
    }
    if (quantity === 0) {
      continue;
    }
    const unitCost = getSupplierUnitCost(state, product.productId);
    const lineCost = unitCost === null ? null : unitCost * quantity;
    if (!Number.isSafeInteger(lineCost) || !Number.isSafeInteger(totalCost + lineCost)) {
      errors.push(`${product.name}: purchase total exceeds the supported range.`);
      continue;
    }
    if (!Number.isSafeInteger(proposedUnits + quantity)) {
      errors.push(`${product.name}: proposed quantity exceeds the supported range.`);
      continue;
    }
    lines.push({ productId: product.productId, name: product.name, quantity, unitCost, lineCost });
    totalCost += lineCost;
    proposedUnits += quantity;
  }

  const remainingCash = Number.isSafeInteger(state.shop.cash)
    ? state.shop.cash - totalCost
    : null;
  const remainingCapacity = Number.isSafeInteger(state.shop.storageCapacity)
    ? state.shop.storageCapacity - totals.quantity - proposedUnits
    : null;
  if (state.shop.phase !== "planning") {
    errors.push("Quick Restock is only available during planning.");
  }
  if (state.shop.outstandingExpenses > 0) {
    errors.push("Purchases are unavailable while outstanding expenses remain.");
  }
  if (remainingCash !== null && remainingCash < 0) {
    errors.push("The proposed restock exceeds available cash.");
  }
  if (remainingCapacity !== null && remainingCapacity < 0) {
    errors.push("The proposed restock exceeds available storage capacity.");
  }
  if (lines.length === 0) {
    errors.push("Choose at least one product to restock.");
  }
  return {
    ok: errors.length === 0,
    errors,
    lines,
    totalCost,
    proposedUnits,
    remainingCash,
    remainingCapacity
  };
}

export function applyRestock(state, quantities) {
  const preview = previewRestock(state, quantities);
  if (!preview.ok) {
    return { ok: false, error: preview.errors.join(" ") };
  }

  let candidate = state;
  const transactions = [];
  for (const line of preview.lines) {
    const result = purchaseInventory(candidate, line.productId, line.quantity);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    candidate = result.state;
    transactions.push(result.transaction);
  }
  return { ok: true, state: candidate, transactions, preview };
}
