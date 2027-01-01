import customers from "../config/customers.json" with { type: "json" };
import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import { consumeInventory, getInventoryTotals, getPriceBounds } from "./inventory-engine.js";
import { restoreSeededRng } from "./seeded-rng.js";
import { beginShopSimulation, cloneState, commitSimulation } from "../state/game-state.js";

function invalid(error) {
  return { ok: false, error };
}

function isDistribution(entries, getWeight) {
  if (entries.length === 0 || entries.some((entry) => {
    const weight = getWeight(entry);
    return !Number.isFinite(weight) || weight < 0;
  })) {
    return false;
  }
  const total = entries.reduce((sum, entry) => sum + getWeight(entry), 0);
  return Math.abs(total - 1) <= 1e-12;
}

function weightedChoice(entries, getWeight, rng) {
  const draw = rng.next().value;
  let cumulativeWeight = 0;
  for (const entry of entries) {
    cumulativeWeight += getWeight(entry);
    if (draw < cumulativeWeight) {
      return entry;
    }
  }
  return entries[entries.length - 1];
}

function getCustomerMix(day) {
  const override = day.eventApplied.customerMixOverride;
  if (!override) {
    return customers.segments.map((segment) => ({ ...segment, weight: segment.mix }));
  }
  if (
    typeof override !== "object" ||
    Object.keys(override).length !== customers.segments.length ||
    customers.segments.some((segment) => !Number.isFinite(override[segment.segmentId]))
  ) {
    return null;
  }
  const mix = customers.segments.map((segment) => ({
    ...segment,
    weight: override[segment.segmentId]
  }));
  return isDistribution(mix, (segment) => segment.weight) ? mix : null;
}

export function calculatePurchaseDecision(segment, sellingPrice, marketPrice, activeUpgradeIds = []) {
  if (
    !segment ||
    !Number.isSafeInteger(sellingPrice) ||
    sellingPrice <= 0 ||
    !Number.isSafeInteger(marketPrice) ||
    marketPrice <= 0
  ) {
    return null;
  }
  const priceRatio = sellingPrice / marketPrice;
  if (priceRatio > segment.maxPriceRatio) {
    return { priceRatio, purchaseProbability: 0, priceAccepted: false };
  }
  const baseProbability = Math.min(
    1,
    Math.max(0, segment.basePurchaseProbability + (activeUpgradeIds.includes("U03") ? 0.05 : 0))
  );
  const purchaseProbability = Math.min(
    1,
    Math.max(0, baseProbability * (1 - segment.priceSensitivity * (priceRatio - 1)))
  );
  return { priceRatio, purchaseProbability, priceAccepted: true };
}

export function calculateVisitorCount(baseVisitors, reputation, visitorMultiplier, activeUpgradeIds = []) {
  const reputationFactor = 0.5 + reputation / 100;
  const visitorUpgradeMultiplier = activeUpgradeIds.includes("U02") ? 1.15 : 1;
  return Math.min(
    gameConfig.visitorCap,
    Math.max(0, Math.round(baseVisitors * reputationFactor * visitorUpgradeMultiplier * visitorMultiplier))
  );
}

export function calculateClosingReputation(openingReputation, buyingCustomers, stockoutVisits, visitorCount) {
  if (visitorCount === 0) {
    return openingReputation;
  }
  const conversionRate = buyingCustomers / visitorCount;
  const stockoutRate = stockoutVisits / visitorCount;
  const conversionChange = conversionRate >= 0.7 ? 2 : conversionRate >= 0.4 ? 1 : -2;
  const stockoutPenalty = stockoutRate > 0.3 ? 2 : 0;
  return Math.min(100, Math.max(0, openingReputation + conversionChange - stockoutPenalty));
}

function addSaleReceipt(state, visitId, revenue) {
  const cashAfterReceipt = state.shop.cash + revenue;
  if (!Number.isSafeInteger(cashAfterReceipt)) {
    return invalid("Cash balance exceeds the supported money range.");
  }
  state.shop.cash = cashAfterReceipt;

  if (state.shop.outstandingExpenses === 0) {
    return { ok: true };
  }
  const amount = Math.min(state.shop.cash, state.shop.outstandingExpenses);
  if (amount === 0) {
    return { ok: true };
  }
  if (!Array.isArray(state.expensePayments)) {
    return invalid("Expense payment history is invalid.");
  }
  const paymentId = `${state.sessionId}-payment-${state.expensePayments.length + 1}`;
  if (state.expensePayments.some((payment) => payment?.paymentId === paymentId)) {
    return invalid("Expense payment history contains a duplicate transaction ID.");
  }
  state.shop.cash -= amount;
  state.shop.outstandingExpenses -= amount;
  state.expensePayments.push({
    paymentId,
    sessionId: state.sessionId,
    day: state.shop.currentDay,
    source: "sale_receipt",
    visitId,
    amount
  });
  return { ok: true };
}

export function simulateDailySales(state) {
  if (!state?.shop || state.shop.phase !== "planning") {
    return invalid("The shop can only be opened once during planning.");
  }
  const day = state.days?.[state.shop.currentDay - 1];
  if (
    !day ||
    day.day !== state.shop.currentDay ||
    day.status !== "planning" ||
    day.eventId !== state.shop.activeEventId
  ) {
    return invalid("The current day is not ready for sales simulation.");
  }
  if (
    !Number.isSafeInteger(state.shop.cash) ||
    state.shop.cash < 0 ||
    !Number.isSafeInteger(state.shop.outstandingExpenses) ||
    state.shop.outstandingExpenses < 0 ||
    !Number.isSafeInteger(state.shop.reputation) ||
    state.shop.reputation < 0 ||
    state.shop.reputation > 100 ||
    !Number.isSafeInteger(state.shop.revision) ||
    state.shop.revision < 0 ||
    state.shop.revision === Number.MAX_SAFE_INTEGER ||
    !Number.isSafeInteger(state.shop.storageCapacity) ||
    state.shop.storageCapacity < 0
  ) {
    return invalid("Shop balances or reputation are invalid.");
  }
  if (
    !Array.isArray(state.visits) ||
    !Array.isArray(state.sales) ||
    !Array.isArray(state.expensePayments) ||
    state.visits.some((visit) => visit?.day === state.shop.currentDay) ||
    state.sales.some((sale) => sale?.day === state.shop.currentDay)
  ) {
    return invalid("The current day already has sales records or invalid history.");
  }
  if (
    !Number.isFinite(day.eventApplied?.visitorMultiplier) ||
    day.eventApplied.visitorMultiplier <= 0 ||
    !Number.isFinite(day.eventApplied.purchaseCostMultiplier) ||
    day.eventApplied.purchaseCostMultiplier <= 0 ||
    !Number.isSafeInteger(day.openingReputation) ||
    day.openingReputation < 0 ||
    day.openingReputation > 100 ||
    !Array.isArray(day.activeUpgradeIds)
  ) {
    return invalid("The current day has an invalid visitor multiplier.");
  }
  const inventoryTotals = getInventoryTotals(state);
  const inventoryValid = inventoryTotals && state.inventory && products.every((product) => {
    const item = state.inventory[product.productId];
    const bounds = getPriceBounds(product.productId);
    return item &&
      Number.isSafeInteger(item.quantityOnHand) &&
      item.quantityOnHand >= 0 &&
      Number.isSafeInteger(item.inventoryValue) &&
      item.inventoryValue >= 0 &&
      Number.isSafeInteger(item.sellingPrice) &&
      item.sellingPrice >= bounds.minBaht * 100 &&
      item.sellingPrice <= bounds.maxBaht * 100 &&
      ((item.quantityOnHand === 0) === (item.inventoryValue === 0));
  });
  if (!inventoryValid) {
    return invalid("Inventory balances or selling prices are invalid.");
  }
  const totalInventory = inventoryTotals.quantity;
  if (
    !Number.isSafeInteger(totalInventory) ||
    totalInventory > state.shop.storageCapacity ||
    !isDistribution(customers.segments, (segment) => segment.mix) ||
    products.some((product) => !Number.isSafeInteger(product.marketPrice) || product.marketPrice <= 0)
  ) {
    return invalid("Sales configuration or inventory totals are invalid.");
  }
  for (const segment of customers.segments) {
    const preferences = products.map((product) => ({
      productId: product.productId,
      weight: customers.preferences[segment.segmentId]?.[product.productId]
    }));
    if (!isDistribution(preferences, (preference) => preference.weight)) {
      return invalid(`Product preferences are invalid for ${segment.segmentId}.`);
    }
  }
  const customerMix = getCustomerMix(day);
  if (!customerMix) {
    return invalid("The current day's customer mix is invalid.");
  }

  let rng;
  try {
    rng = restoreSeededRng(state.shop.randomState);
  } catch (error) {
    return invalid(`Cannot simulate with invalid random state: ${error.message}`);
  }

  const opened = beginShopSimulation(state);
  if (!opened.ok) {
    return opened;
  }
  let next = opened.state;
  const currentDay = next.days[next.shop.currentDay - 1];
  const activeUpgrades = currentDay.activeUpgradeIds || [];
  const baseVisitors = gameConfig.minVisitors +
    Math.floor(rng.next().value * (gameConfig.maxVisitors - gameConfig.minVisitors + 1));
  const visitorCount = calculateVisitorCount(
    baseVisitors,
    currentDay.openingReputation,
    currentDay.eventApplied.visitorMultiplier,
    activeUpgrades
  );
  currentDay.baseVisitors = baseVisitors;
  currentDay.visitorCount = visitorCount;

  let buyingCustomers = 0;
  let stockoutVisits = 0;
  let unitsSold = 0;
  let unmetRequestedUnits = 0;
  let wasteSavedGrams = 0;

  for (let sequence = 1; sequence <= visitorCount; sequence += 1) {
    const segment = weightedChoice(customerMix, (entry) => entry.weight, rng);
    const preferenceEntries = products.map((product) => ({
      product,
      weight: customers.preferences[segment.segmentId][product.productId]
    }));
    const selectedProduct = weightedChoice(preferenceEntries, (entry) => entry.weight, rng).product;
    const item = next.inventory[selectedProduct.productId];
    const visit = {
      visitId: `${next.sessionId}-visit-${next.shop.currentDay}-${sequence}`,
      sessionId: next.sessionId,
      day: next.shop.currentDay,
      segmentId: segment.segmentId,
      productId: selectedProduct.productId,
      sequence,
      outcome: "probability_rejected",
      priceRatio: null,
      purchaseProbability: null,
      requestedQuantity: null,
      soldQuantity: 0,
      unmetRequestedUnits: 0
    };

    if (item.quantityOnHand === 0) {
      visit.outcome = "stockout";
      stockoutVisits += 1;
    } else {
      const decision = calculatePurchaseDecision(
        segment,
        item.sellingPrice,
        selectedProduct.marketPrice,
        activeUpgrades
      );
      if (!decision) {
        return invalid("Could not calculate the customer's price decision.");
      }
      visit.priceRatio = decision.priceRatio;
      visit.purchaseProbability = decision.purchaseProbability;
      if (!decision.priceAccepted) {
        visit.outcome = "price_rejected";
      } else if (rng.next().value >= decision.purchaseProbability) {
        visit.outcome = "probability_rejected";
      } else {
        const requestedQuantity = 1 + Math.floor(rng.next().value * segment.maxUnitsPerVisit);
        const soldQuantity = Math.min(requestedQuantity, item.quantityOnHand);
        const revenue = soldQuantity * item.sellingPrice;
        const cashAfterReceipt = next.shop.cash + revenue;
        const saleId = `${next.sessionId}-sale-${next.shop.currentDay}-${sequence}`;
        if (
          !Number.isSafeInteger(revenue) ||
          !Number.isSafeInteger(cashAfterReceipt) ||
          next.sales.some((sale) => sale?.saleId === saleId)
        ) {
          return invalid("Sale exceeds supported ledger values or has a duplicate ID.");
        }
        const consumed = consumeInventory(next, selectedProduct.productId, soldQuantity);
        if (!consumed.ok) {
          return consumed;
        }
        next = consumed.state;
        const paymentResult = addSaleReceipt(next, visit.visitId, revenue);
        if (!paymentResult.ok) {
          return paymentResult;
        }
        const packagingSaved = soldQuantity * selectedProduct.wasteSavedGrams;
        if (!Number.isSafeInteger(packagingSaved)) {
          return invalid("Packaging estimate exceeds the supported range.");
        }
        visit.outcome = "purchased";
        visit.requestedQuantity = requestedQuantity;
        visit.soldQuantity = soldQuantity;
        visit.unmetRequestedUnits = requestedQuantity - soldQuantity;
        next.sales.push({
          saleId,
          sessionId: next.sessionId,
          day: next.shop.currentDay,
          visitId: visit.visitId,
          productId: selectedProduct.productId,
          quantity: soldQuantity,
          unitPrice: item.sellingPrice,
          unitCost: consumed.unitCost,
          revenue,
          cogs: consumed.cogs,
          wasteSavedGrams: packagingSaved
        });
        buyingCustomers += 1;
        unitsSold += soldQuantity;
        unmetRequestedUnits += visit.unmetRequestedUnits;
        wasteSavedGrams += packagingSaved;
      }
    }
    next.visits.push(visit);
  }

  next.shop.randomState.state = rng.state;
  next.shop.reputation = calculateClosingReputation(
    currentDay.openingReputation,
    buyingCustomers,
    stockoutVisits,
    visitorCount
  );

  const committed = commitSimulation(next);
  if (!committed.ok) {
    return committed;
  }
  return {
    ok: true,
    state: committed.state,
    metrics: {
      visitors: visitorCount,
      buyingCustomers,
      nonBuyingCustomers: visitorCount - buyingCustomers,
      conversionRate: visitorCount === 0 ? null : buyingCustomers / visitorCount,
      stockoutVisits,
      stockoutRate: visitorCount === 0 ? null : stockoutVisits / visitorCount,
      unitsSold,
      unmetRequestedUnits,
      revenue: committed.state.sales
        .filter((sale) => sale.day === state.shop.currentDay)
        .reduce((sum, sale) => sum + sale.revenue, 0),
      cogs: committed.state.sales
        .filter((sale) => sale.day === state.shop.currentDay)
        .reduce((sum, sale) => sum + sale.cogs, 0),
      wasteSavedGrams
    }
  };
}
