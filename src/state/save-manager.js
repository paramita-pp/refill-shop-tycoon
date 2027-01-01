import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import { VALID_PHASES } from "./game-state.js";

export const SAVE_KEY = "refill-shop-tycoon.save";
export const SAVE_FORMAT = "refill-shop-tycoon";

export function serializeSnapshot(state) {
  return JSON.stringify({
    format: SAVE_FORMAT,
    configVersion: state.configVersion,
    schemaVersion: state.schemaVersion,
    savedAt: new Date().toISOString(),
    state
  });
}

export function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    return { ok: false, error: "Malformed save snapshot." };
  }
  if (snapshot.format !== SAVE_FORMAT) {
    return { ok: false, error: "Unsupported save format." };
  }
  if (snapshot.schemaVersion !== gameConfig.schemaVersion) {
    return { ok: false, error: "Unsupported save schema version." };
  }
  if (snapshot.configVersion !== gameConfig.configVersion) {
    return { ok: false, error: "The game configuration for this save is not supported." };
  }
  if (!snapshot.state || typeof snapshot.state !== "object") {
    return { ok: false, error: "Malformed game state." };
  }
  if (typeof snapshot.state.sessionId !== "string" || snapshot.state.sessionId.length === 0) {
    return { ok: false, error: "Save contains an invalid session ID." };
  }
  if (
    snapshot.state.schemaVersion !== snapshot.schemaVersion ||
    snapshot.state.configVersion !== snapshot.configVersion
  ) {
    return { ok: false, error: "Save metadata does not match its game state." };
  }

  const shop = snapshot.state.shop;
  if (!shop || !VALID_PHASES.includes(shop.phase)) {
    return { ok: false, error: "Malformed game phase." };
  }
  if (!Number.isInteger(shop.currentDay) || shop.currentDay < 1 || shop.currentDay > gameConfig.durationDays) {
    return { ok: false, error: "Save contains an invalid day." };
  }
  if (!Number.isSafeInteger(shop.cash) || shop.cash < 0) {
    return { ok: false, error: "Save contains invalid cash." };
  }
  if (!Number.isSafeInteger(shop.outstandingExpenses) || shop.outstandingExpenses < 0) {
    return { ok: false, error: "Save contains invalid outstanding expenses." };
  }
  if (!Number.isSafeInteger(shop.storageCapacity) || shop.storageCapacity < 0) {
    return { ok: false, error: "Save contains invalid storage capacity." };
  }
  if (
    !shop.randomState ||
    shop.randomState.algorithm !== gameConfig.rngAlgorithm ||
    shop.randomState.algorithmVersion !== gameConfig.rngAlgorithmVersion ||
    !Number.isInteger(shop.randomState.state) ||
    shop.randomState.state < 0 ||
    shop.randomState.state > 0xFFFFFFFF
  ) {
    return { ok: false, error: "Save contains an unsupported random generator state." };
  }
  const days = snapshot.state.days;
  if (
    !Array.isArray(days) ||
    days.length !== shop.currentDay ||
    days.some((day, index) => !day || day.day !== index + 1 || day.sessionId !== snapshot.state.sessionId)
  ) {
    return { ok: false, error: "Save contains incomplete or invalid day records." };
  }
  const currentDay = days[shop.currentDay - 1];
  if (
    !currentDay.eventApplied ||
    !Number.isFinite(currentDay.eventApplied.purchaseCostMultiplier) ||
    currentDay.eventApplied.purchaseCostMultiplier <= 0
  ) {
    return { ok: false, error: "Save contains an invalid active supplier cost multiplier." };
  }
  const inventory = snapshot.state.inventory;
  const productIds = products.map((product) => product.productId);
  if (
    !inventory ||
    typeof inventory !== "object" ||
    Object.keys(inventory).length !== productIds.length ||
    Object.keys(inventory).some((productId) => !productIds.includes(productId))
  ) {
    return { ok: false, error: "Malformed inventory state." };
  }
  let totalQuantity = 0;
  let totalInventoryValue = 0;
  for (const product of products) {
    const item = inventory[product.productId];
    const minimumPrice = Math.ceil((product.marketPrice / 100) * gameConfig.priceMinRatio) * 100;
    const maximumPrice = Math.floor((product.marketPrice / 100) * gameConfig.priceMaxRatio) * 100;
    if (
      !item ||
      !Number.isSafeInteger(item.quantityOnHand) ||
      item.quantityOnHand < 0 ||
      !Number.isSafeInteger(item.inventoryValue) ||
      item.inventoryValue < 0 ||
      ((item.quantityOnHand === 0) !== (item.inventoryValue === 0)) ||
      !Number.isSafeInteger(item.sellingPrice) ||
      item.sellingPrice < minimumPrice ||
      item.sellingPrice > maximumPrice
    ) {
      return { ok: false, error: `Save contains invalid inventory for ${product.productId}.` };
    }
    totalQuantity += item.quantityOnHand;
    totalInventoryValue += item.inventoryValue;
    if (
      !Number.isSafeInteger(totalQuantity) ||
      totalQuantity > shop.storageCapacity ||
      !Number.isSafeInteger(totalInventoryValue)
    ) {
      return { ok: false, error: "Save inventory totals exceed supported values or storage capacity." };
    }
  }
  if (!Array.isArray(snapshot.state.purchases)) {
    return { ok: false, error: "Save contains invalid purchase history." };
  }
  const purchaseIds = new Set();
  for (const transaction of snapshot.state.purchases) {
    if (
      !transaction ||
      typeof transaction.purchaseId !== "string" ||
      transaction.purchaseId.length === 0 ||
      purchaseIds.has(transaction.purchaseId) ||
      transaction.sessionId !== snapshot.state.sessionId ||
      !Number.isInteger(transaction.day) ||
      transaction.day < 1 ||
      transaction.day > shop.currentDay ||
      !productIds.includes(transaction.productId) ||
      !Number.isSafeInteger(transaction.quantity) ||
      transaction.quantity <= 0 ||
      !Number.isSafeInteger(transaction.unitCost) ||
      transaction.unitCost <= 0 ||
      !Number.isSafeInteger(transaction.purchaseCost) ||
      transaction.purchaseCost !== transaction.quantity * transaction.unitCost
    ) {
      return { ok: false, error: "Save contains invalid purchase history." };
    }
    purchaseIds.add(transaction.purchaseId);
  }
  return { ok: true, state: snapshot.state };
}

export function saveSnapshot(storage, state) {
  try {
    const serialized = serializeSnapshot(state);
    const validation = validateSnapshot(JSON.parse(serialized));
    if (!validation.ok) {
      return { ok: false, error: `Save failed validation: ${validation.error}` };
    }
    storage.setItem(SAVE_KEY, serialized);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Save failed: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
}

export function loadSnapshot(storage) {
  let raw;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch (error) {
    return { ok: false, error: `Save could not be read: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
  if (raw === null) {
    return { ok: false, error: "No save found." };
  }

  try {
    const snapshot = JSON.parse(raw);
    const validation = validateSnapshot(snapshot);
    if (!validation.ok) {
      return validation;
    }
    return {
      ok: true,
      snapshot,
      state: validation.state
    };
  } catch {
    return { ok: false, error: "Malformed JSON save. Restart or recover the save manually." };
  }
}

export function clearSnapshot(storage) {
  try {
    storage.removeItem(SAVE_KEY);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Reset failed: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
}

export function resetGame(storage, { confirmed = false } = {}) {
  if (!confirmed) {
    return { ok: true, cancelled: true };
  }
  const result = clearSnapshot(storage);
  return result.ok ? { ok: true, cancelled: false } : result;
}
