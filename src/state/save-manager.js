import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import customers from "../config/customers.json" with { type: "json" };
import events from "../config/events.json" with { type: "json" };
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
  const eventsById = new Map(events.map((event) => [event.eventId, event]));
  if (
    !Array.isArray(days) ||
    days.length !== shop.currentDay ||
    days.some((day, index) => {
      const event = day && eventsById.get(day.eventId);
      if (
        !day ||
        day.day !== index + 1 ||
        day.sessionId !== snapshot.state.sessionId ||
        !["planning", "closed", "finalized"].includes(day.status) ||
        !event ||
        !day.eventApplied
      ) {
        return true;
      }
      const visitorResultPresent = day.baseVisitors !== null || day.visitorCount !== null;
      return day.eventApplied.visitorMultiplier !== event.visitorMultiplier ||
        day.eventApplied.purchaseCostMultiplier !== event.purchaseCostMultiplier ||
        day.eventApplied.extraOperatingExpense !== event.extraOperatingExpense ||
        JSON.stringify(day.eventApplied.customerMixOverride ?? null) !==
          JSON.stringify(event.customerMixOverride ?? null) ||
        (visitorResultPresent &&
          (!Number.isSafeInteger(day.baseVisitors) ||
            day.baseVisitors < gameConfig.minVisitors ||
            day.baseVisitors > gameConfig.maxVisitors ||
            !Number.isSafeInteger(day.visitorCount) ||
            day.visitorCount < 0 ||
            day.visitorCount > gameConfig.visitorCap));
    })
  ) {
    return { ok: false, error: "Save contains incomplete or invalid day records." };
  }
  const currentDay = days[shop.currentDay - 1];
  if (currentDay.eventId !== shop.activeEventId) {
    return { ok: false, error: "Save contains an invalid active event." };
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

  const visits = snapshot.state.visits;
  const sales = snapshot.state.sales;
  const payments = snapshot.state.expensePayments;
  if (
    !Array.isArray(visits) ||
    !Array.isArray(sales) ||
    !Array.isArray(payments) ||
    !Array.isArray(snapshot.state.dailySummaries)
  ) {
    return { ok: false, error: "Save contains invalid sales or finance history." };
  }
  const segmentsById = new Map(customers.segments.map((segment) => [segment.segmentId, segment]));
  const visitsById = new Map();
  const visitSequenceKeys = new Set();
  for (const visit of visits) {
    const segment = visit && segmentsById.get(visit.segmentId);
    const sequenceKey = visit && `${visit.day}:${visit.sequence}`;
    if (
      !visit ||
      typeof visit.visitId !== "string" ||
      visit.visitId.length === 0 ||
      visitsById.has(visit.visitId) ||
      visit.sessionId !== snapshot.state.sessionId ||
      !Number.isInteger(visit.day) ||
      visit.day < 1 ||
      visit.day > shop.currentDay ||
      !["closed", "finalized"].includes(days[visit.day - 1]?.status) ||
      !Number.isSafeInteger(visit.sequence) ||
      visit.sequence < 1 ||
      (days[visit.day - 1].visitorCount !== null && visit.sequence > days[visit.day - 1].visitorCount) ||
      visitSequenceKeys.has(sequenceKey) ||
      !segment ||
      !productIds.includes(visit.productId) ||
      !["stockout", "price_rejected", "probability_rejected", "purchased"].includes(visit.outcome) ||
      !(visit.priceRatio === null || (Number.isFinite(visit.priceRatio) && visit.priceRatio > 0)) ||
      !(visit.purchaseProbability === null ||
        (Number.isFinite(visit.purchaseProbability) && visit.purchaseProbability >= 0 && visit.purchaseProbability <= 1)) ||
      !(visit.requestedQuantity === null ||
        (Number.isSafeInteger(visit.requestedQuantity) && visit.requestedQuantity > 0)) ||
      !Number.isSafeInteger(visit.soldQuantity) ||
      visit.soldQuantity < 0 ||
      !Number.isSafeInteger(visit.unmetRequestedUnits) ||
      visit.unmetRequestedUnits < 0
    ) {
      return { ok: false, error: "Save contains an invalid customer visit." };
    }

    if (
      (visit.outcome === "stockout" &&
        (visit.priceRatio !== null || visit.purchaseProbability !== null || visit.requestedQuantity !== null ||
          visit.soldQuantity !== 0 || visit.unmetRequestedUnits !== 0)) ||
      (visit.outcome === "price_rejected" &&
        (visit.priceRatio === null || visit.priceRatio <= segment.maxPriceRatio ||
          visit.purchaseProbability !== 0 || visit.requestedQuantity !== null ||
          visit.soldQuantity !== 0 || visit.unmetRequestedUnits !== 0)) ||
      (visit.outcome === "probability_rejected" &&
        (visit.priceRatio === null || visit.priceRatio > segment.maxPriceRatio ||
          visit.purchaseProbability === null || visit.requestedQuantity !== null ||
          visit.soldQuantity !== 0 || visit.unmetRequestedUnits !== 0)) ||
      (visit.outcome === "purchased" &&
        (visit.priceRatio === null || visit.priceRatio > segment.maxPriceRatio ||
          visit.purchaseProbability === null || visit.requestedQuantity === null ||
          visit.requestedQuantity > segment.maxUnitsPerVisit || visit.soldQuantity <= 0 ||
          visit.soldQuantity > visit.requestedQuantity ||
          visit.unmetRequestedUnits !== visit.requestedQuantity - visit.soldQuantity))
    ) {
      return { ok: false, error: "Save contains inconsistent customer visit outcome data." };
    }
    visitsById.set(visit.visitId, visit);
    visitSequenceKeys.add(sequenceKey);
  }
  if (days.some((day) => {
    const visitCount = visits.filter((visit) => visit.day === day.day).length;
    return (day.visitorCount === null && visitCount > 0) ||
      (day.visitorCount !== null && visitCount !== day.visitorCount);
  })) {
    return { ok: false, error: "Save visitor totals do not match the recorded visits." };
  }

  const salesIds = new Set();
  const soldVisitIds = new Set();
  for (const sale of sales) {
    const visit = sale && visitsById.get(sale.visitId);
    const product = sale && products.find((entry) => entry.productId === sale.productId);
    if (
      !sale ||
      typeof sale.saleId !== "string" ||
      sale.saleId.length === 0 ||
      salesIds.has(sale.saleId) ||
      !visit ||
      soldVisitIds.has(sale.visitId) ||
      visit.outcome !== "purchased" ||
      sale.sessionId !== snapshot.state.sessionId ||
      sale.day !== visit.day ||
      sale.productId !== visit.productId ||
      sale.quantity !== visit.soldQuantity ||
      !Number.isSafeInteger(sale.quantity) ||
      sale.quantity <= 0 ||
      !Number.isSafeInteger(sale.unitPrice) ||
      sale.unitPrice <= 0 ||
      !Number.isFinite(sale.unitCost) ||
      sale.unitCost < 0 ||
      !Number.isSafeInteger(sale.revenue) ||
      sale.revenue !== sale.quantity * sale.unitPrice ||
      !Number.isSafeInteger(sale.cogs) ||
      sale.cogs < 0 ||
      !Number.isSafeInteger(sale.wasteSavedGrams) ||
      sale.wasteSavedGrams !== sale.quantity * product.wasteSavedGrams
    ) {
      return { ok: false, error: "Save contains an invalid sales transaction." };
    }
    salesIds.add(sale.saleId);
    soldVisitIds.add(sale.visitId);
  }
  if (
    visits.some((visit) => visit.outcome === "purchased" && !soldVisitIds.has(visit.visitId)) ||
    visits.some((visit) => visit.outcome !== "purchased" && soldVisitIds.has(visit.visitId))
  ) {
    return { ok: false, error: "Save contains mismatched customer visits and sales." };
  }

  const paymentIds = new Set();
  for (const payment of payments) {
    if (
      !payment ||
      typeof payment.paymentId !== "string" ||
      payment.paymentId.length === 0 ||
      paymentIds.has(payment.paymentId) ||
      payment.sessionId !== snapshot.state.sessionId ||
      !Number.isInteger(payment.day) ||
      payment.day < 1 ||
      payment.day > shop.currentDay ||
      !["sale_receipt", "day_close"].includes(payment.source) ||
      !Number.isSafeInteger(payment.amount) ||
      payment.amount <= 0 ||
      (payment.source === "sale_receipt" &&
        (!visitsById.has(payment.visitId) || visitsById.get(payment.visitId).outcome !== "purchased")) ||
      (payment.source === "day_close" && payment.visitId !== null)
    ) {
      return { ok: false, error: "Save contains an invalid expense payment." };
    }
    paymentIds.add(payment.paymentId);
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
