import customers from "./config/customers.json" with { type: "json" };
import events from "./config/events.json" with { type: "json" };
import products from "./config/products.json" with { type: "json" };
import upgrades from "./config/upgrades.json" with { type: "json" };
import gameConfig from "./config/game-config.json" with { type: "json" };
import { describeEventEffects } from "./engine/event-engine.js";
import {
  getInventoryTotals,
  getPriceBounds,
  getSupplierUnitCost,
  getUnitEconomics,
  purchaseInventory,
  setSellingPrice
} from "./engine/inventory-engine.js";
import { advanceToNextDay, createInitialGameState } from "./state/game-state.js";
import { loadSnapshot, resetGame, saveSnapshot } from "./state/save-manager.js";
import { simulateDailySales } from "./engine/sales-engine.js";
import { getFinanceReport } from "./engine/finance-engine.js";
import { getFinalReport } from "./engine/scoring-engine.js";
import { describeUpgradeEffect, purchaseUpgrade } from "./engine/upgrade-engine.js";

const storage = window.localStorage;
const productList = document.querySelector("#product-list");
const purchaseHistory = document.querySelector("#purchase-history");
const visitHistory = document.querySelector("#visit-history");
const salesHistory = document.querySelector("#sales-history");
const salesByProduct = document.querySelector("#sales-by-product");
const upgradeList = document.querySelector("#upgrade-list");
const eventElements = {
  name: document.querySelector("#event-name"),
  effect: document.querySelector("#event-effect")
};
const finalElements = {
  section: document.querySelector("#final-report"),
  notice: document.querySelector("#final-report-notice"),
  rank: document.querySelector("#final-rank"),
  score: document.querySelector("#final-score"),
  performance: document.querySelector("#final-performance"),
  breakdown: document.querySelector("#final-score-breakdown"),
  upgrades: document.querySelector("#final-upgrades"),
  trend: document.querySelector("#final-trend")
};
const financeElements = {
  notice: document.querySelector("#finance-notice"),
  dailyPnl: document.querySelector("#finance-daily-pnl"),
  cumulativePnl: document.querySelector("#finance-cumulative-pnl"),
  dailyCashFlow: document.querySelector("#finance-daily-cash-flow"),
  cumulativeCashFlow: document.querySelector("#finance-cumulative-cash-flow"),
  balanceSheet: document.querySelector("#finance-balance-sheet"),
  trend: document.querySelector("#finance-trend"),
  transactions: document.querySelector("#finance-transactions")
};
const status = document.querySelector("#app-status");
const validationMessage = document.querySelector("#validation-message");
const phaseMessage = document.querySelector("#phase-message");
const openShopButton = document.querySelector("#open-shop");
const nextDayButton = document.querySelector("#next-day");
const stateElements = {
  day: document.querySelector("#current-day"),
  phase: document.querySelector("#current-phase"),
  cash: document.querySelector("#available-cash"),
  outstanding: document.querySelector("#outstanding-expenses"),
  storage: document.querySelector("#storage-usage"),
  inventoryValue: document.querySelector("#inventory-value"),
  reputation: document.querySelector("#shop-reputation")
};
const salesElements = {
  visitors: document.querySelector("#daily-visitors"),
  buyers: document.querySelector("#daily-buyers"),
  nonBuyers: document.querySelector("#daily-non-buyers"),
  conversion: document.querySelector("#daily-conversion"),
  stockoutRate: document.querySelector("#daily-stockout-rate"),
  revenue: document.querySelector("#daily-revenue"),
  cogs: document.querySelector("#daily-cogs"),
  packaging: document.querySelector("#daily-packaging")
};
let state = null;

function formatBaht(satang) {
  if (!Number.isFinite(satang)) {
    return "N/A";
  }
  const decimals = Number.isInteger(satang) ? 2 : 4;
  return `฿${(satang / 100).toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(satang) ? 2 : 4,
    maximumFractionDigits: decimals
  })}`;
}

function formatRate(rate) {
  return rate === null ? "N/A" : `${(rate * 100).toFixed(1)}%`;
}

function formatPackaging(grams) {
  return grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`;
}

function showValidation(message) {
  status.textContent = "";
  validationMessage.textContent = message;
}

function clearValidation() {
  validationMessage.textContent = "";
}

function persistCandidate(candidate, successMessage) {
  const result = saveSnapshot(storage, candidate);
  if (!result.ok) {
    showValidation(result.error);
    return false;
  }
  state = candidate;
  clearValidation();
  status.textContent = successMessage;
  render();
  return true;
}

function renderProduct(product) {
  const item = state?.inventory?.[product.productId] || {
    quantityOnHand: 0,
    inventoryValue: 0,
    sellingPrice: product.marketPrice
  };
  const supplierCost = state
    ? getSupplierUnitCost(state, product.productId)
    : product.baseCost;
  const economics = state ? getUnitEconomics(state, product.productId) : null;
  const averageCost = item.quantityOnHand > 0
    ? item.inventoryValue / item.quantityOnHand
    : null;
  const costBasis = state ? supplierCost : product.baseCost;
  const unitGrossProfit = economics?.unitGrossProfit
    ?? (Number.isFinite(costBasis) ? item.sellingPrice - costBasis : null);
  const belowCost = economics?.belowCost ?? (Number.isFinite(unitGrossProfit) && unitGrossProfit < 0);
  const bounds = getPriceBounds(product.productId);
  const locked = !state || state.shop.phase !== "planning";
  const purchasesBlockedByDebt = state?.shop.outstandingExpenses > 0;

  return `
    <article class="product-card">
      <h3>${product.name}</h3>
      <p class="product-meta">${product.productId} · ${product.category} · sold by ${product.unit}</p>
      <dl class="product-facts">
        <dt>Available quantity</dt><dd>${item.quantityOnHand} ${product.unit}</dd>
        <dt>Supplier cost</dt><dd>${formatBaht(supplierCost)}</dd>
        <dt>Weighted average cost</dt><dd>${averageCost === null ? "N/A" : formatBaht(averageCost)}</dd>
        <dt>Selling price</dt><dd>${formatBaht(item.sellingPrice)}</dd>
        <dt>Unit gross profit</dt><dd>${formatBaht(unitGrossProfit)}</dd>
      </dl>
      ${belowCost
        ? `<p class="below-cost">Below cost warning: this price is allowed, but unit gross profit is negative.</p>`
        : `<p class="cost-warning-note">Cost comparison uses ${averageCost === null ? "current supplier cost" : "weighted average inventory cost"}.</p>`}
      <div class="product-actions">
        <label for="quantity-${product.productId}">Purchase quantity
          <input id="quantity-${product.productId}" data-quantity-for="${product.productId}" type="number" min="1" step="1" value="1" ${locked || purchasesBlockedByDebt ? "disabled" : ""}>
        </label>
        <button type="button" data-action="buy" data-product-id="${product.productId}" ${locked || purchasesBlockedByDebt ? "disabled" : ""}>Buy</button>
        <p class="price-guidance">Allowed price: ฿${bounds.minBaht}–฿${bounds.maxBaht}</p>
        <label for="price-${product.productId}">Selling price (whole baht)
          <input id="price-${product.productId}" data-price-for="${product.productId}" type="number" min="${bounds.minBaht}" max="${bounds.maxBaht}" step="1" value="${item.sellingPrice / 100}" ${locked ? "disabled" : ""}>
        </label>
        <button type="button" data-action="price" data-product-id="${product.productId}" ${locked ? "disabled" : ""}>Update price</button>
      </div>
    </article>
  `;
}

function renderHistory() {
  const transactions = state?.purchases || [];
  purchaseHistory.replaceChildren();
  if (transactions.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "empty-history";
    cell.colSpan = 6;
    cell.textContent = "No purchases recorded.";
    row.append(cell);
    purchaseHistory.append(row);
    return;
  }

  for (const transaction of transactions) {
    const product = products.find((entry) => entry.productId === transaction.productId);
    const row = document.createElement("tr");
    const values = [
      transaction.day,
      product?.name || transaction.productId,
      transaction.quantity,
      formatBaht(transaction.unitCost),
      formatBaht(transaction.purchaseCost),
      transaction.purchaseId
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    purchaseHistory.append(row);
  }
}

function appendEmptyRow(tbody, colspan, message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.className = "empty-history";
  cell.colSpan = colspan;
  cell.textContent = message;
  row.append(cell);
  tbody.append(row);
}

function renderSalesResults() {
  const dayNumber = state?.shop.currentDay;
  const day = state?.days.find((record) => record.day === dayNumber);
  const visits = state?.visits.filter((visit) => visit.day === dayNumber) || [];
  const sales = state?.sales.filter((sale) => sale.day === dayNumber) || [];
  const visitorCount = day?.visitorCount;
  const buyingCustomers = visits.filter((visit) => visit.outcome === "purchased").length;
  const nonBuyingCustomers = visitorCount === null || visitorCount === undefined
    ? null
    : visitorCount - buyingCustomers;
  const stockoutVisits = visits.filter((visit) => visit.outcome === "stockout").length;
  const revenue = sales.reduce((sum, sale) => sum + sale.revenue, 0);
  const cogs = sales.reduce((sum, sale) => sum + sale.cogs, 0);
  const packaging = sales.reduce((sum, sale) => sum + sale.wasteSavedGrams, 0);

  salesElements.visitors.textContent = visitorCount ?? "—";
  salesElements.buyers.textContent = visitorCount === null || visitorCount === undefined ? "—" : buyingCustomers;
  salesElements.nonBuyers.textContent = nonBuyingCustomers ?? "—";
  salesElements.conversion.textContent = visitorCount === null || visitorCount === undefined
    ? "—"
    : formatRate(visitorCount === 0 ? null : buyingCustomers / visitorCount);
  salesElements.stockoutRate.textContent = visitorCount === null || visitorCount === undefined
    ? "—"
    : formatRate(visitorCount === 0 ? null : stockoutVisits / visitorCount);
  salesElements.revenue.textContent = visitorCount === null || visitorCount === undefined ? "—" : formatBaht(revenue);
  salesElements.cogs.textContent = visitorCount === null || visitorCount === undefined ? "—" : formatBaht(cogs);
  salesElements.packaging.textContent = visitorCount === null || visitorCount === undefined
    ? "—"
    : formatPackaging(packaging);

  salesByProduct.replaceChildren();
  for (const product of products) {
    const quantity = sales
      .filter((sale) => sale.productId === product.productId)
      .reduce((sum, sale) => sum + sale.quantity, 0);
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const quantityCell = document.createElement("td");
    nameCell.textContent = product.name;
    quantityCell.textContent = String(visitorCount === null || visitorCount === undefined ? "—" : quantity);
    row.append(nameCell, quantityCell);
    salesByProduct.append(row);
  }
}

function renderVisitHistory() {
  visitHistory.replaceChildren();
  const visits = state?.visits || [];
  if (visits.length === 0) {
    appendEmptyRow(visitHistory, 8, "No customer visits recorded.");
    return;
  }
  const segmentsById = new Map(customers.segments.map((segment) => [segment.segmentId, segment.name]));
  const outcomeLabels = {
    stockout: "Stockout",
    price_rejected: "Price rejected",
    probability_rejected: "Probability rejected",
    purchased: "Purchased"
  };
  for (const visit of visits) {
    const product = products.find((entry) => entry.productId === visit.productId);
    const row = document.createElement("tr");
    const values = [
      visit.day,
      visit.sequence,
      segmentsById.get(visit.segmentId) || visit.segmentId,
      product?.name || visit.productId,
      outcomeLabels[visit.outcome] || visit.outcome,
      visit.requestedQuantity ?? "—",
      visit.soldQuantity,
      visit.unmetRequestedUnits
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    visitHistory.append(row);
  }
}

function renderSalesHistory() {
  salesHistory.replaceChildren();
  const transactions = state?.sales || [];
  if (transactions.length === 0) {
    appendEmptyRow(salesHistory, 7, "No sales recorded.");
    return;
  }
  for (const transaction of transactions) {
    const product = products.find((entry) => entry.productId === transaction.productId);
    const row = document.createElement("tr");
    const values = [
      transaction.day,
      product?.name || transaction.productId,
      transaction.quantity,
      formatBaht(transaction.unitPrice),
      formatBaht(transaction.revenue),
      formatBaht(transaction.cogs),
      transaction.saleId
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    salesHistory.append(row);
  }
}

function renderFinanceList(container, entries) {
  container.replaceChildren();
  for (const [label, value] of entries) {
    const wrapper = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    wrapper.append(term, detail);
    container.append(wrapper);
  }
}

function renderFinanceHistory(report) {
  financeElements.trend.replaceChildren();
  if (report.summaries.length === 0) {
    appendEmptyRow(financeElements.trend, 6, "No M04 daily finance summaries recorded.");
  } else {
    for (const summary of report.summaries) {
      const row = document.createElement("tr");
      const values = [
        summary.day,
        formatBaht(summary.revenue),
        formatBaht(summary.grossProfit),
        formatBaht(summary.operatingExpenses),
        formatBaht(summary.operatingProfit),
        formatBaht(summary.closingCash)
      ];
      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        row.append(cell);
      }
      financeElements.trend.append(row);
    }
  }

  financeElements.transactions.replaceChildren();
  const entries = [
    ...(state.purchases || []).map((purchase) => ({
      day: purchase.day,
      type: "Purchase",
      detail: `${getProductLabel(purchase.productId)} × ${purchase.quantity}`,
      amount: -purchase.purchaseCost,
      order: 0
    })),
    ...(state.sales || []).map((sale) => ({
      day: sale.day,
      type: "Sale revenue",
      detail: `${getProductLabel(sale.productId)} × ${sale.quantity}`,
      amount: sale.revenue,
      order: 1
    })),
    ...(state.expensePayments || []).map((payment) => ({
      day: payment.day,
      type: payment.source === "sale_receipt" ? "Expense payment · sale receipt" : "Expense payment · day close",
      detail: payment.visitId || "Operating expenses",
      amount: -payment.amount,
      order: 2
    }))
  ].sort((a, b) => a.day - b.day || a.order - b.order);

  if (entries.length === 0) {
    appendEmptyRow(financeElements.transactions, 4, "No financial transactions recorded.");
    return;
  }
  for (const entry of entries) {
    const row = document.createElement("tr");
    const amount = `${entry.amount < 0 ? "−" : "+"}${formatBaht(Math.abs(entry.amount))}`;
    for (const value of [entry.day, entry.type, entry.detail, amount]) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    financeElements.transactions.append(row);
  }
}

function renderFinance() {
  const report = state ? getFinanceReport(state) : null;
  const daily = state?.dailySummaries.find((summary) => summary.day === state.shop.currentDay) || null;
  if (!state || !report) {
    financeElements.notice.textContent = "Initialize a game to view financial statements.";
    renderFinanceList(financeElements.dailyPnl, [["Status", "—"]]);
    renderFinanceList(financeElements.cumulativePnl, [["Status", "—"]]);
    renderFinanceList(financeElements.dailyCashFlow, [["Status", "—"]]);
    renderFinanceList(financeElements.cumulativeCashFlow, [["Status", "—"]]);
    renderFinanceList(financeElements.balanceSheet, [["Status", "—"]]);
    financeElements.trend.replaceChildren();
    financeElements.transactions.replaceChildren();
    return;
  }

  financeElements.notice.textContent = report.historyComplete
    ? "Financial history is complete from Day 1."
    : `This M03 save is preserved as legacy through Day ${report.financeStartDay - 1}. Finance tracking starts on Day ${report.financeStartDay}; earlier P&L and whole-run ROI are unavailable.`;

  const pnlEntries = (summary) => summary
    ? [
      ["Revenue", formatBaht(summary.revenue)],
      ["COGS", `−${formatBaht(summary.cogs)}`],
      ["Gross profit", formatBaht(summary.grossProfit)],
      ["Gross margin", formatRate(summary.grossMargin)],
      ["Operating expenses", `−${formatBaht(summary.operatingExpenses)}`],
      ["Operating profit", formatBaht(summary.operatingProfit)]
    ]
    : [["Status", "No M04 close recorded for this day."]];
  renderFinanceList(financeElements.dailyPnl, pnlEntries(daily));
  renderFinanceList(financeElements.cumulativePnl, [
    ["Revenue", formatBaht(report.revenue)],
    ["COGS", `−${formatBaht(report.cogs)}`],
    ["Gross profit", formatBaht(report.grossProfit)],
    ["Gross margin", formatRate(report.grossMargin)],
    ["Operating expenses", `−${formatBaht(report.operatingExpenses)}`],
    ["Operating profit", formatBaht(report.operatingProfit)]
  ]);
  renderFinanceList(financeElements.dailyCashFlow, daily
    ? [
      ["Opening cash", formatBaht(daily.openingCash)],
      ["Cash inflow", `+${formatBaht(daily.cashInflow)}`],
      ["Cash outflow", `−${formatBaht(daily.cashOutflow)}`],
      ["Closing cash", formatBaht(daily.closingCash)]
    ]
    : [["Status", "No M04 close recorded for this day."]]);
  renderFinanceList(financeElements.cumulativeCashFlow, [
    ["Sales cash inflow", `+${formatBaht(report.cashInflow)}`],
    ["Total cash outflow", `−${formatBaht(report.cashOutflow)}`],
    ["Net cash flow", formatBaht(report.cashInflow - report.cashOutflow)]
  ]);
  renderFinanceList(financeElements.balanceSheet, [
    ["Cash", formatBaht(report.cash)],
    ["Inventory value", formatBaht(report.inventoryValue)],
    ["Upgrade book value", formatBaht(report.upgradeBookValue)],
    ["Outstanding expenses", formatBaht(report.outstandingExpenses)],
    ["Net assets", formatBaht(report.netAssets)],
    ["ROI", report.roi === null ? "N/A — legacy financial history is incomplete" : formatRate(report.roi)]
  ]);
  renderFinanceHistory(report);
}

function getUpgradeAvailability(upgrade) {
  if (!state) {
    return { available: false, message: "Initialize a game to see availability." };
  }
  const purchase = state.ownedUpgrades.find((entry) => entry.upgradeId === upgrade.upgradeId);
  if (purchase) {
    return {
      available: false,
      message: purchase.effectiveDay <= state.shop.currentDay
        ? `Owned · active from Day ${purchase.effectiveDay}.`
        : `Purchased · activates on Day ${purchase.effectiveDay}.`
    };
  }
  if (state.shop.currentDay >= gameConfig.durationDays) {
    return { available: false, message: "Unavailable on Day 30." };
  }
  if (state.shop.phase !== "closing") {
    return { available: false, message: "Available to purchase during closing." };
  }
  if (state.shop.outstandingExpenses > 0) {
    return { available: false, message: "Blocked while expenses are outstanding." };
  }
  if (state.shop.cash < upgrade.cost) {
    return { available: false, message: "Insufficient cash." };
  }
  return {
    available: true,
    message: `Available · activates on Day ${state.shop.currentDay + 1}.`
  };
}

function renderUpgrades() {
  upgradeList.replaceChildren();
  for (const upgrade of upgrades) {
    const availability = getUpgradeAvailability(upgrade);
    const card = document.createElement("article");
    card.className = "upgrade-card";
    const heading = document.createElement("h3");
    heading.textContent = upgrade.name;
    const effect = document.createElement("p");
    effect.textContent = describeUpgradeEffect(upgrade);
    const cost = document.createElement("p");
    cost.className = "upgrade-cost";
    cost.textContent = `Cost: ${formatBaht(upgrade.cost)}`;
    const status = document.createElement("p");
    status.className = "upgrade-status";
    status.textContent = availability.message;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Buy upgrade";
    button.dataset.upgradeId = upgrade.upgradeId;
    button.disabled = !availability.available;
    card.append(heading, effect, cost, status, button);
    upgradeList.append(card);
  }
}

function renderFinalReport() {
  finalElements.section.hidden = state?.shop.phase !== "finished";
  if (finalElements.section.hidden) {
    return;
  }
  const report = getFinalReport(state);
  if (!report) {
    finalElements.notice.textContent = "Final report could not be calculated from the saved game state.";
    finalElements.rank.textContent = "";
    finalElements.score.textContent = "";
    renderFinanceList(finalElements.performance, [["Status", "Report unavailable"]]);
    renderFinanceList(finalElements.breakdown, [["Status", "Score unavailable"]]);
    finalElements.upgrades.replaceChildren();
    finalElements.trend.replaceChildren();
    return;
  }

  finalElements.notice.textContent = report.financeHistoryComplete
    ? "Financial history is complete for all 30 days."
    : `Financial history is incomplete. Finance totals start on Day ${report.financeStartDay}; full-run ROI and an overall financial score are unavailable.`;
  finalElements.rank.textContent = report.score.available
    ? `Achievement · ${report.score.rank}`
    : "Achievement not assigned";
  finalElements.score.textContent = report.score.available
    ? `Score · ${report.score.score} / 100`
    : "Overall score unavailable";

  const finance = report.finance;
  renderFinanceList(finalElements.performance, [
    ["Revenue", formatBaht(finance.revenue)],
    ["COGS", formatBaht(finance.cogs)],
    ["Operating profit", formatBaht(finance.operatingProfit)],
    ["Cash", formatBaht(finance.cash)],
    ["Inventory value", formatBaht(finance.inventoryValue)],
    ["Outstanding expenses", formatBaht(finance.outstandingExpenses)],
    ["Upgrade book value", formatBaht(finance.upgradeBookValue)],
    ["Net assets", formatBaht(finance.netAssets)],
    ["ROI", finance.roi === null ? "N/A — incomplete history" : formatRate(finance.roi)],
    ["Visitors", String(report.totalVisitors)],
    ["Conversion", formatRate(report.conversionRate)],
    ["Stockout rate", formatRate(report.stockoutRate)],
    ["Estimated packaging avoided", formatPackaging(report.packagingAvoidedGrams)],
    ["Final reputation", `${report.reputation} / 100`]
  ]);
  const breakdown = report.score.breakdown;
  renderFinanceList(finalElements.breakdown, [
    ["Financial", breakdown.financial === null ? "N/A — incomplete history" : `${breakdown.financial.toFixed(1)} / ${gameConfig.scoringWeights.financial}`],
    ["Environment", `${breakdown.environment.toFixed(1)} / ${gameConfig.scoringWeights.environment}`],
    ["Reputation", `${breakdown.reputation.toFixed(1)} / ${gameConfig.scoringWeights.reputation}`],
    ["Development", `${breakdown.development.toFixed(1)} / ${gameConfig.scoringWeights.development}`]
  ]);

  finalElements.upgrades.replaceChildren();
  if (report.upgrades.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No upgrades purchased.";
    finalElements.upgrades.append(item);
  } else {
    for (const upgrade of report.upgrades) {
      const item = document.createElement("li");
      item.textContent = `${upgrade.name} · purchased Day ${upgrade.purchasedDay}, active from Day ${upgrade.effectiveDay}`;
      finalElements.upgrades.append(item);
    }
  }

  finalElements.trend.replaceChildren();
  if (report.dailyTrend.length === 0) {
    appendEmptyRow(finalElements.trend, 6, "No complete finance summaries are available.");
  } else {
    for (const summary of report.dailyTrend) {
      const row = document.createElement("tr");
      const event = events.find((entry) => entry.eventId === summary.eventId);
      const values = [
        summary.day,
        event?.name || summary.eventId || "Legacy",
        formatBaht(summary.revenue),
        formatBaht(summary.operatingProfit),
        formatBaht(summary.closingCash),
        summary.visitors
      ];
      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        row.append(cell);
      }
      finalElements.trend.append(row);
    }
  }
}

function render() {
  const inventoryTotals = state ? getInventoryTotals(state) : { quantity: 0, inventoryValue: 0 };
  stateElements.day.textContent = state ? `${state.shop.currentDay} / 30` : "—";
  stateElements.phase.textContent = state ? state.shop.phase : "—";
  stateElements.cash.textContent = state ? formatBaht(state.shop.cash) : "—";
  stateElements.outstanding.textContent = state ? formatBaht(state.shop.outstandingExpenses) : "—";
  stateElements.reputation.textContent = state ? `${state.shop.reputation} / 100` : "—";
  stateElements.storage.textContent = state
    ? `${inventoryTotals.quantity} / ${state.shop.storageCapacity} units`
    : `0 / 100 units`;
  stateElements.inventoryValue.textContent = formatBaht(inventoryTotals.inventoryValue);
  const currentEvent = state
    ? events.find((event) => event.eventId === state.shop.activeEventId)
    : null;
  eventElements.name.textContent = currentEvent?.name || "Initialize a game to reveal the event.";
  eventElements.effect.textContent = currentEvent
    ? describeEventEffects(currentEvent)
    : "";
  productList.innerHTML = products.map(renderProduct).join("");
  renderHistory();
  renderSalesResults();
  renderVisitHistory();
  renderSalesHistory();
  renderFinance();
  renderUpgrades();
  renderFinalReport();
  openShopButton.disabled = !state || state.shop.phase !== "planning";
  nextDayButton.disabled = !state || state.shop.phase !== "closing";

  if (!state) {
    phaseMessage.textContent = "Initialize a new game to enable inventory, pricing, and sales simulation.";
  } else if (state.shop.phase !== "planning") {
    phaseMessage.textContent = state.shop.phase === "closing"
      ? "Today's shop is closed. Review the results, then continue to the next day."
      : state.shop.phase === "finished"
        ? "Day 30 is complete. Review your final report or start again with confirmation."
        : "A shop simulation is already in progress.";
  } else if (state.shop.outstandingExpenses > 0) {
    phaseMessage.textContent = `Purchases are blocked while ${formatBaht(state.shop.outstandingExpenses)} in expenses remain outstanding. Prices can still be changed before opening.`;
  } else {
    phaseMessage.textContent = "Planning · review today's event, adjust stock and prices, then open the shop.";
  }
}

function startNewGame() {
  const existing = loadSnapshot(storage);
  if (existing.ok && !window.confirm("Replace the existing saved game with a new game?")) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }
  if (!existing.ok && existing.error !== "No save found." && !window.confirm(
    `The existing save could not be loaded (${existing.error}). Replace it with a new game?`
  )) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }

  const initialState = createInitialGameState({ seed: "m02-demo" });
  persistCandidate(initialState, "New game initialized and saved (Day 1, planning).");
}

document.querySelector("#new-game").addEventListener("click", startNewGame);
document.querySelector("#play-again").addEventListener("click", startNewGame);

openShopButton.addEventListener("click", () => {
  if (!state) {
    showValidation("Initialize a new game before opening the shop.");
    return;
  }
  const result = simulateDailySales(state);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  const { visitors, buyingCustomers } = result.metrics;
  persistCandidate(
    result.state,
    `Day ${state.shop.currentDay} closed: ${visitors} visitors, ${buyingCustomers} buying customers.`
  );
});

nextDayButton.addEventListener("click", () => {
  if (!state) {
    showValidation("Initialize a new game before advancing.");
    return;
  }
  const result = advanceToNextDay(state);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  const nextDay = result.state.shop.currentDay;
  const activeEvent = events.find((event) => event.eventId === result.state.shop.activeEventId);
  persistCandidate(result.state, `Day ${nextDay} planning started. Today's event: ${activeEvent?.name || result.state.shop.activeEventId}.`);
});

upgradeList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-upgrade-id]");
  if (!button || !state) {
    return;
  }
  const result = purchaseUpgrade(state, button.dataset.upgradeId);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  persistCandidate(
    result.state,
    `${result.upgrade.name} purchased. It activates on Day ${result.purchase.effectiveDay}.`
  );
});

document.querySelector("#reset-game").addEventListener("click", () => {
  const confirmed = window.confirm("Delete this game's saved state? This cannot be undone.");
  const result = resetGame(storage, { confirmed });
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  if (result.cancelled) {
    status.textContent = "Reset cancelled. The existing save was kept.";
    return;
  }
  state = null;
  clearValidation();
  status.textContent = "Saved game reset. Initialize a new game state to continue.";
  render();
});

productList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !state) {
    return;
  }

  const productId = button.dataset.productId;
  if (button.dataset.action === "buy") {
    const quantityInput = productList.querySelector(`[data-quantity-for="${productId}"]`);
    const result = purchaseInventory(state, productId, Number(quantityInput.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    const transaction = result.transaction;
    persistCandidate(
      result.state,
      `Purchased ${transaction.quantity} ${getProductLabel(productId)} for ${formatBaht(transaction.purchaseCost)}.`
    );
    return;
  }

  if (button.dataset.action === "price") {
    const priceInput = productList.querySelector(`[data-price-for="${productId}"]`);
    const result = setSellingPrice(state, productId, Number(priceInput.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    persistCandidate(result.state, `Selling price updated for ${getProductLabel(productId)}.`);
  }
});

function getProductLabel(productId) {
  return products.find((product) => product.productId === productId)?.name || productId;
}

const loaded = loadSnapshot(storage);
if (loaded.ok) {
  state = loaded.state;
  status.textContent = loaded.migrated
    ? `Legacy M03 save migrated. Finance starts on Day ${state.financeStartDay}; prior balances and transactions were preserved.`
    : `Saved game restored: Day ${state.shop.currentDay}, ${state.shop.phase}.`;
} else if (loaded.error === "No save found.") {
  status.textContent = "M03 customer and sales simulation is ready. Initialize a game to begin.";
} else {
  status.textContent = `Save could not be restored: ${loaded.error}`;
}
render();
