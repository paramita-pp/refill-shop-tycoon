import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };

function invalid(error) {
  return { ok: false, error };
}

function safeTotal(entries, selectValue) {
  let total = 0;
  for (const entry of entries) {
    const value = selectValue(entry);
    if (!Number.isSafeInteger(value) || value < 0 || !Number.isSafeInteger(total + value)) {
      return null;
    }
    total += value;
  }
  return total;
}

function safeSignedTotal(entries, selectValue) {
  let total = 0;
  for (const entry of entries) {
    const value = selectValue(entry);
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(total + value)) {
      return null;
    }
    total += value;
  }
  return total;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function getDailyOperatingExpense(day) {
  if (
    !day ||
    !Array.isArray(day.activeUpgradeIds) ||
    !Number.isSafeInteger(day.eventApplied?.extraOperatingExpense) ||
    day.eventApplied.extraOperatingExpense < 0
  ) {
    return null;
  }
  const energyReduction = day.activeUpgradeIds.includes("U04")
    ? gameConfig.energyUpgradeDailyReduction
    : 0;
  const baseExpense = gameConfig.baseOperatingCost - energyReduction;
  const expense = baseExpense + day.eventApplied.extraOperatingExpense;
  return Number.isSafeInteger(expense) && expense >= 0 ? expense : null;
}

function getDayTotals(state, day) {
  if (
    !Array.isArray(state.purchases) ||
    !Array.isArray(state.sales) ||
    !Array.isArray(state.expensePayments) ||
    !state.inventory
  ) {
    return null;
  }
  const purchases = state.purchases.filter((entry) => entry.day === day.day);
  const sales = state.sales.filter((entry) => entry.day === day.day);
  const payments = state.expensePayments.filter((entry) => entry.day === day.day);
  const purchaseCost = safeTotal(purchases, (entry) => entry.purchaseCost);
  const revenue = safeTotal(sales, (entry) => entry.revenue);
  const cogs = safeTotal(sales, (entry) => entry.cogs);
  const saleReceiptPayments = safeTotal(
    payments.filter((payment) => payment.source === "sale_receipt"),
    (payment) => payment.amount
  );
  const priorPayments = safeTotal(payments, (payment) => payment.amount);
  const unitsSold = safeTotal(sales, (entry) => entry.quantity);
  const wasteSavedGrams = safeTotal(sales, (entry) => entry.wasteSavedGrams);
  const openingInventoryValue = safeTotal(
    products.map((product) => day.openingInventory?.[product.productId]),
    (entry) => entry?.inventoryValue
  );
  const closingInventoryValue = safeTotal(
    products.map((product) => state.inventory[product.productId]),
    (entry) => entry?.inventoryValue
  );
  if (
    purchaseCost === null ||
    revenue === null ||
    cogs === null ||
    saleReceiptPayments === null ||
    priorPayments === null ||
    unitsSold === null ||
    wasteSavedGrams === null ||
    openingInventoryValue === null ||
    closingInventoryValue === null
  ) {
    return null;
  }
  return {
    purchases,
    sales,
    payments,
    purchaseCost,
    revenue,
    cogs,
    saleReceiptPayments,
    priorPayments,
    unitsSold,
    wasteSavedGrams,
    openingInventoryValue,
    closingInventoryValue
  };
}

function reconcileInventory(state, day, totals) {
  for (const product of products) {
    const opening = day.openingInventory?.[product.productId];
    const closing = state.inventory[product.productId];
    if (
      !opening ||
      !Number.isSafeInteger(opening.quantity) ||
      opening.quantity < 0 ||
      !Number.isSafeInteger(opening.inventoryValue) ||
      opening.inventoryValue < 0 ||
      !closing ||
      !Number.isSafeInteger(closing.quantityOnHand) ||
      !Number.isSafeInteger(closing.inventoryValue)
    ) {
      return false;
    }
    const purchasedQuantity = safeTotal(
      totals.purchases.filter((entry) => entry.productId === product.productId),
      (entry) => entry.quantity
    );
    const sold = totals.sales.filter((entry) => entry.productId === product.productId);
    const soldQuantity = safeTotal(sold, (entry) => entry.quantity);
    const soldCogs = safeTotal(sold, (entry) => entry.cogs);
    if (
      purchasedQuantity === null ||
      soldQuantity === null ||
      soldCogs === null ||
      opening.quantity + purchasedQuantity - soldQuantity !== closing.quantityOnHand ||
      opening.inventoryValue +
        safeTotal(
          totals.purchases.filter((entry) => entry.productId === product.productId),
          (entry) => entry.purchaseCost
        ) -
        soldCogs !== closing.inventoryValue
    ) {
      return false;
    }
  }
  return true;
}

function createPaymentId(state) {
  const paymentIds = new Set(state.expensePayments.map((payment) => payment?.paymentId));
  let sequence = state.expensePayments.length + 1;
  let paymentId = `${state.sessionId}-payment-${sequence}`;
  while (paymentIds.has(paymentId)) {
    sequence += 1;
    paymentId = `${state.sessionId}-payment-${sequence}`;
  }
  return paymentId;
}

export function closeDailyFinance(state) {
  if (!state?.shop || state.shop.phase !== "simulating") {
    return invalid("Financial close is only allowed while committing a shop simulation.");
  }
  const day = state.days?.[state.shop.currentDay - 1];
  if (
    !day ||
    day.day !== state.shop.currentDay ||
    day.status !== "planning" ||
    !Number.isInteger(state.financeStartDay) ||
    state.shop.currentDay < state.financeStartDay ||
    !Array.isArray(state.dailySummaries) ||
    state.dailySummaries.some((summary) => summary?.day === state.shop.currentDay)
  ) {
    return invalid("The current day is not eligible for financial close or was already closed.");
  }
  const operatingExpenses = getDailyOperatingExpense(day);
  const totals = getDayTotals(state, day);
  if (
    operatingExpenses === null ||
    !totals ||
    !Number.isSafeInteger(day.openingCash) ||
    day.openingCash < 0 ||
    !Number.isSafeInteger(day.openingOutstanding) ||
    day.openingOutstanding < 0 ||
    totals.openingInventoryValue !== day.openingInventoryValue ||
    !reconcileInventory(state, day, totals)
  ) {
    return invalid("The day's financial inputs or inventory ledger do not reconcile.");
  }
  const expectedCashBeforeClose =
    day.openingCash + totals.revenue - totals.purchaseCost - totals.saleReceiptPayments;
  const expectedOutstandingBeforeClose =
    day.openingOutstanding - totals.saleReceiptPayments;
  if (
    !Number.isSafeInteger(expectedCashBeforeClose) ||
    expectedCashBeforeClose < 0 ||
    expectedCashBeforeClose !== state.shop.cash ||
    expectedOutstandingBeforeClose < 0 ||
    expectedOutstandingBeforeClose !== state.shop.outstandingExpenses
  ) {
    return invalid("The day's cash or outstanding-expense balance does not reconcile before close.");
  }
  const grossProfit = totals.revenue - totals.cogs;
  const operatingProfit = grossProfit - operatingExpenses;
  const totalOutstanding = state.shop.outstandingExpenses + operatingExpenses;
  if (
    !Number.isSafeInteger(grossProfit) ||
    !Number.isSafeInteger(operatingProfit) ||
    !Number.isSafeInteger(totalOutstanding)
  ) {
    return invalid("Financial close exceeds the supported money range.");
  }

  const next = cloneState(state);
  next.shop.outstandingExpenses = totalOutstanding;
  const closePayment = Math.min(next.shop.cash, totalOutstanding);
  if (closePayment > 0) {
    next.shop.cash -= closePayment;
    next.shop.outstandingExpenses -= closePayment;
    next.expensePayments.push({
      paymentId: createPaymentId(next),
      sessionId: next.sessionId,
      day: day.day,
      source: "day_close",
      visitId: null,
      amount: closePayment
    });
  }

  const payments = next.expensePayments.filter((payment) => payment.day === day.day);
  const expensesPaid = safeTotal(payments, (payment) => payment.amount);
  const inventoryValue = safeTotal(
    products.map((product) => next.inventory[product.productId]),
    (entry) => entry?.inventoryValue
  );
  const cashOutflow = totals.purchaseCost + expensesPaid;
  const netAssets = next.shop.cash + inventoryValue + next.shop.upgradeBookValue -
    next.shop.outstandingExpenses;
  const visitors = day.visitorCount ?? 0;
  const buyingCustomers = state.visits.filter(
    (visit) => visit.day === day.day && visit.outcome === "purchased"
  ).length;
  const stockoutVisits = state.visits.filter(
    (visit) => visit.day === day.day && visit.outcome === "stockout"
  ).length;
  const unmetRequestedUnits = safeTotal(
    state.visits.filter((visit) => visit.day === day.day),
    (visit) => visit.unmetRequestedUnits
  );
  if (
    expensesPaid === null ||
    inventoryValue === null ||
    !Number.isSafeInteger(cashOutflow) ||
    !Number.isSafeInteger(netAssets) ||
    unmetRequestedUnits === null
  ) {
    return invalid("Financial close exceeds the supported ledger range.");
  }
  const completeHistory = next.financeStartDay === 1;
  const summary = {
    sessionId: next.sessionId,
    day: day.day,
    openingCash: day.openingCash,
    closingCash: next.shop.cash,
    openingOutstanding: day.openingOutstanding,
    outstandingExpenses: next.shop.outstandingExpenses,
    purchaseCost: totals.purchaseCost,
    revenue: totals.revenue,
    cogs: totals.cogs,
    grossProfit,
    operatingProfit,
    operatingExpenses,
    expensesPaid,
    cashInflow: totals.revenue,
    cashOutflow,
    upgradeCost: 0,
    openingInventoryValue: totals.openingInventoryValue,
    inventoryValue,
    upgradeBookValue: next.shop.upgradeBookValue,
    netAssets,
    visitors,
    buyingCustomers,
    stockoutVisits,
    unitsSold: totals.unitsSold,
    unmetRequestedUnits,
    wasteSavedGrams: totals.wasteSavedGrams,
    closingReputation: next.shop.reputation,
    grossMargin: totals.revenue === 0 ? null : grossProfit / totals.revenue,
    conversionRate: visitors === 0 ? null : buyingCustomers / visitors,
    stockoutRate: visitors === 0 ? null : stockoutVisits / visitors,
    roi: completeHistory
      ? (netAssets - next.initialCapital) / next.initialCapital
      : null
  };
  next.dailySummaries.push(summary);
  return { ok: true, state: next, summary };
}

export function includeUpgradePurchaseInSummary(state, purchaseCost) {
  const index = state.dailySummaries.findIndex((summary) => summary.day === state.shop.currentDay);
  if (index < 0) {
    return { ok: false, error: "The current day has no financial summary to refresh." };
  }
  const summary = state.dailySummaries[index];
  const cashOutflow = summary.cashOutflow + purchaseCost;
  const upgradeCost = summary.upgradeCost + purchaseCost;
  const netAssets = state.shop.cash +
    summary.inventoryValue +
    state.shop.upgradeBookValue -
    state.shop.outstandingExpenses;
  if (
    !Number.isSafeInteger(cashOutflow) ||
    !Number.isSafeInteger(upgradeCost) ||
    !Number.isSafeInteger(netAssets)
  ) {
    return { ok: false, error: "Upgrade purchase exceeds the supported financial range." };
  }
  const refreshed = {
    ...summary,
    closingCash: state.shop.cash,
    cashOutflow,
    upgradeCost,
    upgradeBookValue: state.shop.upgradeBookValue,
    netAssets
  };
  if (state.financeStartDay === 1) {
    refreshed.roi = (netAssets - state.initialCapital) / state.initialCapital;
  }
  state.dailySummaries[index] = refreshed;
  return { ok: true, summary: refreshed };
}

export function getFinanceReport(state) {
  if (!state?.shop || !Array.isArray(state.dailySummaries)) {
    return null;
  }
  const summaries = [...state.dailySummaries].sort((a, b) => a.day - b.day);
  const total = (key) => safeTotal(summaries, (summary) => summary[key]);
  const revenue = total("revenue");
  const cogs = total("cogs");
  const grossProfit = safeSignedTotal(summaries, (summary) => summary.grossProfit);
  const operatingExpenses = total("operatingExpenses");
  const operatingProfit = safeSignedTotal(summaries, (summary) => summary.operatingProfit);
  const cashInflow = total("cashInflow");
  const cashOutflow = total("cashOutflow");
  const inventoryValue = safeTotal(
    products.map((product) => state.inventory?.[product.productId]),
    (entry) => entry?.inventoryValue
  );
  if (
    revenue === null ||
    cogs === null ||
    grossProfit === null ||
    operatingExpenses === null ||
    operatingProfit === null ||
    cashInflow === null ||
    cashOutflow === null ||
    inventoryValue === null
  ) {
    return null;
  }
  const netAssets = state.shop.cash + inventoryValue + state.shop.upgradeBookValue -
    state.shop.outstandingExpenses;
  if (!Number.isSafeInteger(netAssets)) {
    return null;
  }
  const historyComplete = state.financeStartDay === 1;
  return {
    summaries,
    revenue,
    cogs,
    grossProfit,
    grossMargin: revenue === 0 ? null : grossProfit / revenue,
    operatingExpenses,
    operatingProfit,
    cashInflow,
    cashOutflow,
    cash: state.shop.cash,
    inventoryValue,
    outstandingExpenses: state.shop.outstandingExpenses,
    upgradeBookValue: state.shop.upgradeBookValue,
    netAssets,
    roi: historyComplete ? (netAssets - state.initialCapital) / state.initialCapital : null,
    financeStartDay: state.financeStartDay,
    historyComplete
  };
}
