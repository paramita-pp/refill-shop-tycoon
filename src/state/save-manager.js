import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import customers from "../config/customers.json" with { type: "json" };
import events from "../config/events.json" with { type: "json" };
import upgrades from "../config/upgrades.json" with { type: "json" };
import { VALID_PHASES } from "./game-state.js";
import { getDailyOperatingExpense } from "../engine/finance-engine.js";
import {
  getActiveUpgradeIds,
  getOperatingCost,
  getStorageCapacity
} from "../engine/upgrade-engine.js";

export const SAVE_KEY = "refill-shop-tycoon.save";
export const SAVE_FORMAT = "refill-shop-tycoon";
const LEGACY_SCHEMA_VERSION = 1;

function isSafeNonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function sumSafe(entries, selectValue) {
  let total = 0;
  for (const entry of entries) {
    const value = selectValue(entry);
    if (!isSafeNonnegativeInteger(value) || !Number.isSafeInteger(total + value)) {
      return null;
    }
    total += value;
  }
  return total;
}

function validateFinanceHistory(state, shop, days) {
  const { financeStartDay, dailySummaries, initialCapital } = state;
  if (
    !Number.isInteger(financeStartDay) ||
    financeStartDay < 1 ||
    financeStartDay > gameConfig.durationDays + 1 ||
    financeStartDay > shop.currentDay + 1 ||
    !Number.isSafeInteger(initialCapital) ||
    initialCapital <= 0 ||
    !Array.isArray(dailySummaries)
  ) {
    return { ok: false, error: "Save contains invalid finance history metadata." };
  }

  const expectedDays = days
    .filter((day) => day.day >= financeStartDay && ["closed", "finalized"].includes(day.status))
    .map((day) => day.day);
  const summariesByDay = new Map();
  for (const summary of dailySummaries) {
    if (
      !summary ||
      summary.sessionId !== state.sessionId ||
      !Number.isInteger(summary.day) ||
      summary.day < financeStartDay ||
      summary.day > shop.currentDay ||
      summariesByDay.has(summary.day)
    ) {
      return { ok: false, error: "Save contains an invalid daily financial summary." };
    }
    const day = days[summary.day - 1];
    if (!day || !["closed", "finalized"].includes(day.status)) {
      return { ok: false, error: "Save contains a financial summary for an unclosed day." };
    }
    const nonnegativeFields = [
      "openingCash", "closingCash", "openingOutstanding", "outstandingExpenses",
      "purchaseCost", "revenue", "cogs", "operatingExpenses", "expensesPaid",
      "cashInflow", "cashOutflow", "upgradeCost", "openingInventoryValue",
      "inventoryValue", "upgradeBookValue", "visitors", "buyingCustomers",
      "stockoutVisits", "unitsSold", "unmetRequestedUnits", "wasteSavedGrams"
    ];
    if (nonnegativeFields.some((field) => !isSafeNonnegativeInteger(summary[field])) ||
      !Number.isSafeInteger(summary.grossProfit) ||
      !Number.isSafeInteger(summary.operatingProfit) ||
      !Number.isSafeInteger(summary.netAssets) ||
      !Number.isInteger(summary.closingReputation) ||
      summary.closingReputation < 0 ||
      summary.closingReputation > 100 ||
      !(summary.grossMargin === null || Number.isFinite(summary.grossMargin)) ||
      !(summary.conversionRate === null || Number.isFinite(summary.conversionRate)) ||
      !(summary.stockoutRate === null || Number.isFinite(summary.stockoutRate)) ||
      !(summary.roi === null || Number.isFinite(summary.roi))
    ) {
      return { ok: false, error: "Save contains invalid financial summary values." };
    }
    const daySales = state.sales.filter((sale) => sale.day === summary.day);
    const dayPurchases = state.purchases.filter((purchase) => purchase.day === summary.day);
    const dayUpgrades = state.ownedUpgrades.filter((purchase) => purchase.purchasedDay === summary.day);
    const dayPayments = state.expensePayments.filter((payment) => payment.day === summary.day);
    const dayVisits = state.visits.filter((visit) => visit.day === summary.day);
    const revenue = sumSafe(daySales, (sale) => sale.revenue);
    const cogs = sumSafe(daySales, (sale) => sale.cogs);
    const purchaseCost = sumSafe(dayPurchases, (purchase) => purchase.purchaseCost);
    const upgradeCost = sumSafe(dayUpgrades, (purchase) => purchase.purchaseCost);
    const expensesPaid = sumSafe(dayPayments, (payment) => payment.amount);
    const openingInventoryValue = sumSafe(
      products.map((product) => day.openingInventory?.[product.productId]),
      (item) => item?.inventoryValue
    );
    const nextDay = days[summary.day];
    const closingBalances = products.map((product) => {
      const item = nextDay
        ? nextDay.openingInventory?.[product.productId]
        : state.inventory[product.productId];
      return {
        quantity: nextDay
          ? item?.quantity
          : item?.quantityOnHand,
        inventoryValue: item?.inventoryValue
      };
    });
    const inventoryValue = sumSafe(closingBalances, (item) => item?.inventoryValue);
    const unmetRequestedUnits = sumSafe(dayVisits, (visit) => visit.unmetRequestedUnits);
    const stockoutVisits = dayVisits.filter((visit) => visit.outcome === "stockout").length;
    const operatingExpenses = getDailyOperatingExpense(day);
    let productInventoryReconciles = true;
    for (const product of products) {
      const opening = day.openingInventory?.[product.productId];
      const closing = closingBalances[products.indexOf(product)];
      const productPurchases = dayPurchases.filter((entry) => entry.productId === product.productId);
      const productSales = daySales.filter((entry) => entry.productId === product.productId);
      const quantityPurchased = sumSafe(productPurchases, (entry) => entry.quantity);
      const valuePurchased = sumSafe(productPurchases, (entry) => entry.purchaseCost);
      const quantitySold = sumSafe(productSales, (entry) => entry.quantity);
      const costSold = sumSafe(productSales, (entry) => entry.cogs);
      if (
        quantityPurchased === null ||
        valuePurchased === null ||
        quantitySold === null ||
        costSold === null ||
        !opening ||
        opening.quantity + quantityPurchased - quantitySold !== closing.quantity ||
        opening.inventoryValue + valuePurchased - costSold !== closing.inventoryValue
      ) {
        productInventoryReconciles = false;
        break;
      }
    }
    if (
      revenue === null ||
      cogs === null ||
      purchaseCost === null ||
      upgradeCost === null ||
      expensesPaid === null ||
      openingInventoryValue === null ||
      summary.revenue !== revenue ||
      summary.cogs !== cogs ||
      summary.purchaseCost !== purchaseCost ||
      summary.upgradeCost !== upgradeCost ||
      summary.expensesPaid !== expensesPaid ||
      summary.openingCash !== day.openingCash ||
      summary.openingOutstanding !== day.openingOutstanding ||
      summary.openingInventoryValue !== openingInventoryValue ||
      summary.operatingExpenses !== operatingExpenses ||
      summary.operatingExpenses === null ||
      summary.inventoryValue !== inventoryValue ||
      !productInventoryReconciles ||
      summary.grossProfit !== revenue - cogs ||
      summary.operatingProfit !== summary.grossProfit - summary.operatingExpenses ||
      summary.cashInflow !== revenue ||
      summary.cashOutflow !== purchaseCost + expensesPaid + summary.upgradeCost ||
      summary.openingInventoryValue + purchaseCost - cogs !== summary.inventoryValue ||
      summary.openingCash + summary.cashInflow - summary.cashOutflow !== summary.closingCash ||
      summary.openingOutstanding + summary.operatingExpenses - expensesPaid !== summary.outstandingExpenses ||
      summary.netAssets !== summary.closingCash + summary.inventoryValue +
        summary.upgradeBookValue - summary.outstandingExpenses ||
      (summary.grossMargin === null) !== (revenue === 0) ||
      (summary.grossMargin !== null && Math.abs(summary.grossMargin - (revenue === 0 ? 0 : (revenue - cogs) / revenue)) > 1e-12) ||
      summary.visitors !== (day.visitorCount ?? 0) ||
      summary.buyingCustomers !== daySales.length ||
      summary.stockoutVisits !== stockoutVisits ||
      summary.unitsSold !== sumSafe(daySales, (sale) => sale.quantity) ||
      summary.wasteSavedGrams !== sumSafe(daySales, (sale) => sale.wasteSavedGrams) ||
      summary.unmetRequestedUnits !== unmetRequestedUnits ||
      summary.conversionRate !== (summary.visitors === 0 ? null : summary.buyingCustomers / summary.visitors) ||
      summary.stockoutRate !== (summary.visitors === 0 ? null : stockoutVisits / summary.visitors)
    ) {
      return { ok: false, error: "Save financial summary does not reconcile with its ledger." };
    }
    const expectedRoi = financeStartDay === 1
      ? (summary.netAssets - initialCapital) / initialCapital
      : null;
    if (
      (expectedRoi === null && summary.roi !== null) ||
      (expectedRoi !== null && (summary.roi === null || Math.abs(summary.roi - expectedRoi) > 1e-12))
    ) {
      return { ok: false, error: "Save contains an inconsistent financial ROI." };
    }
    summariesByDay.set(summary.day, summary);
  }
  if (
    expectedDays.length !== summariesByDay.size ||
    expectedDays.some((day) => !summariesByDay.has(day))
  ) {
    return { ok: false, error: "Save is missing a completed day's financial summary." };
  }
  if (financeStartDay === 1) {
    let cumulativeOperatingProfit = 0;
    for (const dayNumber of expectedDays) {
      const summary = summariesByDay.get(dayNumber);
      cumulativeOperatingProfit += summary.operatingProfit;
      if (
        !Number.isSafeInteger(cumulativeOperatingProfit) ||
        !Number.isSafeInteger(initialCapital + cumulativeOperatingProfit) ||
        summary.netAssets !== initialCapital + cumulativeOperatingProfit
      ) {
        return { ok: false, error: "Save net assets do not reconcile with cumulative operating profit." };
      }
    }
  }

  const currentDaySummary = summariesByDay.get(shop.currentDay);
  const currentInventoryValue = sumSafe(
    products.map((product) => state.inventory[product.productId]),
    (item) => item?.inventoryValue
  );
  if (
    currentDaySummary &&
    (shop.phase === "closing" || shop.phase === "finished") &&
    (currentDaySummary.closingCash !== shop.cash ||
      currentDaySummary.outstandingExpenses !== shop.outstandingExpenses ||
      currentDaySummary.closingReputation !== shop.reputation ||
      currentDaySummary.inventoryValue !== currentInventoryValue)
  ) {
    return { ok: false, error: "Current balances do not match the latest financial summary." };
  }
  return { ok: true };
}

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
  const isLegacySchema = snapshot.schemaVersion === LEGACY_SCHEMA_VERSION;
  if (!isLegacySchema && snapshot.schemaVersion !== gameConfig.schemaVersion) {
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
  if (!Number.isSafeInteger(shop.operatingCost) || shop.operatingCost < 0) {
    return { ok: false, error: "Save contains invalid operating cost." };
  }
  if (!Array.isArray(snapshot.state.ownedUpgrades)) {
    return { ok: false, error: "Save contains invalid upgrade history." };
  }
  const upgradesById = new Map(upgrades.map((upgrade) => [upgrade.upgradeId, upgrade]));
  const upgradeIds = new Set();
  for (const purchase of snapshot.state.ownedUpgrades) {
    const upgrade = purchase && upgradesById.get(purchase.upgradeId);
    if (
      !purchase ||
      !upgrade ||
      upgradeIds.has(purchase.upgradeId) ||
      purchase.sessionId !== snapshot.state.sessionId ||
      !Number.isInteger(purchase.purchasedDay) ||
      purchase.purchasedDay < 1 ||
      purchase.purchasedDay >= gameConfig.durationDays ||
      purchase.purchasedDay > shop.currentDay ||
      purchase.effectiveDay !== purchase.purchasedDay + 1 ||
      purchase.purchaseCost !== upgrade.cost
    ) {
      return { ok: false, error: "Save contains an invalid upgrade purchase." };
    }
    upgradeIds.add(purchase.upgradeId);
  }
  const upgradeBookValue = sumSafe(snapshot.state.ownedUpgrades, (purchase) => purchase.purchaseCost);
  if (upgradeBookValue === null || shop.upgradeBookValue !== upgradeBookValue) {
    return { ok: false, error: "Upgrade history does not reconcile with upgrade book value." };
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
        !day.eventApplied ||
        !Array.isArray(day.activeUpgradeIds) ||
        JSON.stringify(day.activeUpgradeIds) !== JSON.stringify(getActiveUpgradeIds(snapshot.state.ownedUpgrades, day.day)) ||
        !day.openingInventory ||
        typeof day.openingInventory !== "object" ||
        Object.keys(day.openingInventory).length !== products.length ||
        products.some((product) => {
          const item = day.openingInventory[product.productId];
          return !item ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 0 ||
            !Number.isSafeInteger(item.inventoryValue) ||
            item.inventoryValue < 0 ||
            ((item.quantity === 0) !== (item.inventoryValue === 0));
        }) ||
        !isSafeNonnegativeInteger(day.openingInventoryValue) ||
        day.openingInventoryValue !== products.reduce(
          (sum, product) => sum + day.openingInventory[product.productId].inventoryValue,
          0
        )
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
  if (
    snapshot.state.ownedUpgrades.some((purchase) =>
      !["closed", "finalized"].includes(days[purchase.purchasedDay - 1]?.status)
    )
  ) {
    return { ok: false, error: "Upgrade purchases must be recorded after a completed day." };
  }
  if (
    shop.storageCapacity !== getStorageCapacity(snapshot.state.ownedUpgrades, shop.currentDay) ||
    shop.operatingCost !== getOperatingCost(snapshot.state.ownedUpgrades, shop.currentDay)
  ) {
    return { ok: false, error: "Active upgrade effects do not match current shop state." };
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
  if (isLegacySchema) {
    if (snapshot.state.dailySummaries.length !== 0) {
      return { ok: false, error: "Legacy finance summaries cannot be safely migrated." };
    }
    return { ok: true, state: snapshot.state };
  }
  const financeValidation = validateFinanceHistory(snapshot.state, shop, days);
  if (!financeValidation.ok) {
    return financeValidation;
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
    if (snapshot.schemaVersion === LEGACY_SCHEMA_VERSION) {
      if (snapshot.state.shop.phase === "simulating") {
        return { ok: false, error: "An interrupted legacy simulation cannot be migrated safely. Restart or recover the save manually." };
      }
      const state = JSON.parse(JSON.stringify(snapshot.state));
      state.schemaVersion = gameConfig.schemaVersion;
      state.financeStartDay = state.shop.phase === "planning"
        ? state.shop.currentDay
        : state.shop.currentDay + 1;
      state.dailySummaries = [];
      const migratedValidation = validateSnapshot({
        ...snapshot,
        schemaVersion: gameConfig.schemaVersion,
        state
      });
      if (!migratedValidation.ok) {
        return migratedValidation;
      }
      const saved = saveSnapshot(storage, state);
      if (!saved.ok) {
        return { ok: false, error: `Legacy save migration could not be saved: ${saved.error}` };
      }
      return {
        ok: true,
        snapshot: JSON.parse(serializeSnapshot(state)),
        state,
        migrated: true
      };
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
