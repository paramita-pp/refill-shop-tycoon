import customers from "./config/customers.json" with { type: "json" };
import events from "./config/events.json" with { type: "json" };
import products from "./config/products.json" with { type: "json" };
import upgrades from "./config/upgrades.json" with { type: "json" };
import gameConfig from "./config/game-config.json" with { type: "json" };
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
import { describeEventEffects } from "./engine/event-engine.js";
import { describeUpgradeEffect, purchaseUpgrade } from "./engine/upgrade-engine.js";
import {
  filterHistoryRecords,
  getHistoryRecords,
  HISTORY_TABS,
  paginateRecords
} from "./ui/history-model.js";
import { getScreenState, getViewFromHash } from "./ui/navigation-model.js";
import { applyRestock, previewRestock } from "./ui/restock-model.js";
import { getCustomerVisitGroups } from "./ui/customer-animation-model.js";
import { getShopInventoryIndicators } from "./ui/shop-scene-model.js";

const ILLUSTRATIONS = "./assets/little-refill-illustrations.svg";
const storage = window.localStorage;
const productList = document.querySelector("#product-list");
const restockLines = document.querySelector("#restock-lines");
const restockPreviewElement = document.querySelector("#restock-preview");
const lowStockNotices = document.querySelector("#low-stock-notices");
const dailyResults = document.querySelector("#daily-results");
const shopInventoryIndicators = document.querySelector("#shop-inventory-indicators");
const customerWalkers = document.querySelector("#customer-walkers");
const customerVisitSummary = document.querySelector("#customer-visit-summary");
const finalReportSection = document.querySelector("#final-report");
const upgradeList = document.querySelector("#upgrade-list");
const historyTabs = document.querySelector("#history-tabs");
const historyRecordsElement = document.querySelector("#history-records");
const financeElements = {
  notice: document.querySelector("#finance-notice"),
  metrics: document.querySelector("#finance-metrics"),
  profit: document.querySelector("#finance-profit-chart"),
  profitText: document.querySelector("#finance-profit-text"),
  balance: document.querySelector("#finance-balance-chart"),
  balanceText: document.querySelector("#finance-balance-text"),
  cashflow: document.querySelector("#finance-cashflow-chart"),
  cashflowText: document.querySelector("#finance-cashflow-text"),
  products: document.querySelector("#finance-product-chart"),
  segments: document.querySelector("#finance-segment-chart"),
  rates: document.querySelector("#finance-rates-chart"),
  ratesText: document.querySelector("#finance-rates-text")
};
const finalElements = {
  notice: document.querySelector("#final-report-notice"),
  rank: document.querySelector("#final-rank"),
  score: document.querySelector("#final-score"),
  performance: document.querySelector("#final-performance"),
  breakdown: document.querySelector("#final-score-breakdown"),
  upgrades: document.querySelector("#final-upgrades"),
  trend: document.querySelector("#final-trend-chart"),
  trendText: document.querySelector("#final-trend-text")
};
const stateElements = {
  day: document.querySelector("#current-day"),
  phase: document.querySelector("#current-phase"),
  cash: document.querySelector("#available-cash"),
  reputation: document.querySelector("#shop-reputation"),
  packaging: document.querySelector("#packaging-total"),
  storage: document.querySelector("#storage-usage"),
  inventoryCapacity: document.querySelector("#inventory-capacity"),
  inventoryPhase: document.querySelector("#inventory-phase-note"),
  upgradePhase: document.querySelector("#upgrade-phase-note"),
  phaseMessage: document.querySelector("#phase-message"),
  eventName: document.querySelector("#event-name"),
  eventEffect: document.querySelector("#event-effect"),
  eventIcon: document.querySelector("#event-icon"),
  openShop: document.querySelector("#open-shop"),
  nextDay: document.querySelector("#next-day")
};
const historyFilters = {
  day: document.querySelector("#history-day-filter"),
  product: document.querySelector("#history-product-filter"),
  productLabel: document.querySelector("#history-product-filter-label"),
  segment: document.querySelector("#history-segment-filter"),
  segmentLabel: document.querySelector("#history-segment-filter-label"),
  count: document.querySelector("#history-count"),
  pageLabel: document.querySelector("#history-page-label"),
  previous: document.querySelector("#history-previous"),
  next: document.querySelector("#history-next")
};

const eventSymbols = new Map([
  ["E00", "event-normal"],
  ["E01", "event-rain"],
  ["E02", "event-market"],
  ["E03", "event-discount"],
  ["E04", "event-price-rise"],
  ["E05", "event-green"],
  ["E06", "event-maintenance"]
]);
const productSymbols = new Map([
  ["P01", "product-rice"],
  ["P02", "product-beans"],
  ["P03", "product-oats"],
  ["P04", "product-soap"],
  ["P05", "product-dish-liquid"],
  ["P06", "product-laundry"]
]);
const upgradeSymbols = new Map([
  ["U01", "upgrade-shelving"],
  ["U02", "upgrade-signage"],
  ["U03", "upgrade-dispenser"],
  ["U04", "upgrade-energy"]
]);
const segmentSymbols = new Map([
  ["C01", "customer-budget"],
  ["C02", "customer-eco"],
  ["C03", "customer-convenience"]
]);
const productsById = new Map(products.map((product) => [product.productId, product]));
const customersById = new Map(customers.segments.map((segment) => [segment.segmentId, segment]));
const upgradesById = new Map(upgrades.map((upgrade) => [upgrade.upgradeId, upgrade]));
const eventNames = new Map(events.map((event) => [event.eventId, event.name]));
const viewElements = new Map(
  ["shop", "inventory", "finance", "upgrades", "history"].map((id) =>
    [id, document.querySelector(`#${id}-view`)]
  )
);
const navLinks = [...document.querySelectorAll("[data-view-link]")];
const financePeriodButtons = [...document.querySelectorAll("[data-finance-period]")];

let state = null;
let activeView = getViewFromHash(window.location.hash);
let financePeriod = "daily";
let historyCategory = "sales";
let historyPage = 1;
let filters = { day: "all", productId: "", segmentId: "" };
let proposedQuantities = Object.fromEntries(products.map((product) => [product.productId, 0]));
let restockPreviewState = null;

function node(tag, className = "", text = null) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== null) {
    element.textContent = String(text);
  }
  return element;
}

function formatBaht(satang) {
  return Number.isFinite(satang)
    ? `฿${(satang / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "N/A";
}

function formatRate(rate) {
  return rate === null || !Number.isFinite(rate) ? "N/A" : `${(rate * 100).toFixed(1)}%`;
}

function formatPackaging(grams) {
  return Number.isSafeInteger(grams)
    ? grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`
    : "N/A";
}

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString("en-US") : "N/A";
}

function icon(symbol, className = "small-illustration", label = null) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", label ? "false" : "true");
  if (label) {
    svg.setAttribute("role", "img");
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = label;
    svg.append(title);
  }
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `${ILLUSTRATIONS}#${symbol}`);
  svg.append(use);
  return svg;
}

function showValidation(message) {
  document.querySelector("#app-status").textContent = "";
  document.querySelector("#validation-message").textContent = message;
}

function clearValidation() {
  document.querySelector("#validation-message").textContent = "";
}

function persistCandidate(candidate, successMessage) {
  const result = saveSnapshot(storage, candidate);
  if (!result.ok) {
    showValidation(result.error);
    return false;
  }
  state = candidate;
  clearValidation();
  document.querySelector("#app-status").textContent = successMessage;
  restockPreviewState = null;
  render();
  return true;
}

function appendFacts(list, entries, formatter = String) {
  list.replaceChildren();
  for (const [label, value] of entries) {
    const row = node("div", "fact-row");
    row.append(node("dt", "", label), node("dd", "", formatter(value, label)));
    list.append(row);
  }
}

function appendMetric(container, label, value, note = "") {
  const card = node("article", "metric-card");
  card.append(node("span", "metric-label", label), node("strong", "metric-value", value));
  if (note) {
    card.append(node("small", "metric-note", note));
  }
  container.append(card);
}

function getPackagingTotal() {
  return (state?.sales || []).reduce((total, sale) => total + sale.wasteSavedGrams, 0);
}

function getLatestSalesByProduct() {
  const sold = new Map(products.map((product) => [product.productId, 0]));
  if (!state) {
    return sold;
  }
  const lastCompletedDay = state.shop.currentDay - 1;
  for (const sale of state.sales) {
    if (sale.day === lastCompletedDay) {
      sold.set(sale.productId, (sold.get(sale.productId) || 0) + sale.quantity);
    }
  }
  return sold;
}

function renderShopNotes() {
  lowStockNotices.replaceChildren();
  if (!state) {
    lowStockNotices.append(node("p", "empty-note", "Start a new game to stock your shelves."));
    return;
  }
  const previousSales = getLatestSalesByProduct();
  let alertCount = 0;
  for (const product of products) {
    const quantity = state.inventory[product.productId].quantityOnHand;
    const lastSold = previousSales.get(product.productId) || 0;
    if (quantity === 0) {
      const notice = node("article", "stock-note stock-empty");
      notice.append(icon(productSymbols.get(product.productId), "stock-icon"));
      notice.append(node("span", "", `${product.name} is out of stock`));
      lowStockNotices.append(notice);
      alertCount += 1;
    } else if (lastSold > 0 && quantity <= lastSold) {
      const notice = node("article", "stock-note stock-low");
      notice.append(icon(productSymbols.get(product.productId), "stock-icon"));
      notice.append(node("span", "", `${product.name}: ${quantity} left (last day sold ${lastSold})`));
      lowStockNotices.append(notice);
      alertCount += 1;
    }
  }
  if (alertCount === 0) {
    lowStockNotices.append(node("p", "all-stock-note", "Your shelves are ready for today's neighbors."));
  }
}

function renderShopInventoryIndicators() {
  shopInventoryIndicators.replaceChildren();
  for (const indicator of getShopInventoryIndicators(products, state?.inventory ?? null)) {
    const quantity = indicator.quantity === null ? "—" : formatNumber(indicator.quantity);
    const label = indicator.quantity === null
      ? `${indicator.name}: no game started`
      : `${indicator.name}: ${quantity} in stock`;
    const marker = node("span", "shop-inventory-indicator", quantity);
    marker.dataset.productId = indicator.productId;
    marker.style.left = `${indicator.left}%`;
    marker.style.top = `${indicator.top}%`;
    marker.title = label;
    marker.setAttribute("role", "listitem");
    marker.setAttribute("aria-label", label);
    shopInventoryIndicators.append(marker);
  }
}

function renderProduct(product) {
  const item = state.inventory[product.productId];
  const supplierCost = getSupplierUnitCost(state, product.productId);
  const economics = getUnitEconomics(state, product.productId);
  const bounds = getPriceBounds(product.productId);
  const screen = getScreenState(state, activeView);
  const purchaseBlocked = !screen.canOpenShop || state.shop.outstandingExpenses > 0;
  const averageCost = item.quantityOnHand > 0 ? item.inventoryValue / item.quantityOnHand : null;

  const card = node("article", "product-card");
  const top = node("div", "product-card-top");
  const image = node("div", "product-art");
  image.append(icon(productSymbols.get(product.productId), "product-illustration", `${product.name} refill container`));
  const title = node("div");
  title.append(node("p", "eyebrow", product.category), node("h3", "", product.name), node("span", "product-unit", `Sold by ${product.unit}`));
  top.append(image, title);
  card.append(top);

  const quantity = node("p", item.quantityOnHand === 0 ? "stock-pill is-empty" : "stock-pill",
    item.quantityOnHand === 0 ? "Out of stock" : `${item.quantityOnHand} ${product.unit} in stock`);
  card.append(quantity);

  const facts = node("dl", "product-facts");
  const profit = economics?.unitGrossProfit ?? null;
  appendFacts(facts, [
    ["Supplier cost", supplierCost],
    ["Weighted average cost", averageCost],
    ["Selling price", item.sellingPrice],
    ["Unit gross profit", profit]
  ], (value) => value === null ? "N/A" : formatBaht(value));
  card.append(facts);
  if (economics?.belowCost) {
    card.append(node("p", "below-cost-note", `Below cost · ${formatBaht(Math.abs(profit))} loss per unit. Price changes remain allowed.`));
  }

  const controls = node("div", "product-controls");
  const quantityLabel = node("label", "control-label", "Restock quantity");
  const quantityInput = node("input");
  quantityInput.type = "number";
  quantityInput.min = "1";
  quantityInput.step = "1";
  quantityInput.value = "1";
  quantityInput.dataset.quantityFor = product.productId;
  quantityInput.disabled = purchaseBlocked;
  quantityLabel.append(quantityInput);
  const buyButton = node("button", "small-action", "Buy");
  buyButton.type = "button";
  buyButton.dataset.action = "buy";
  buyButton.dataset.productId = product.productId;
  buyButton.disabled = purchaseBlocked;
  controls.append(quantityLabel, buyButton);

  const priceLabel = node("label", "control-label price-control", "Selling price · whole baht");
  const priceInput = node("input");
  priceInput.type = "number";
  priceInput.min = String(bounds.minBaht);
  priceInput.max = String(bounds.maxBaht);
  priceInput.step = "1";
  priceInput.value = String(item.sellingPrice / 100);
  priceInput.dataset.priceFor = product.productId;
  priceInput.disabled = !screen.canOpenShop;
  priceLabel.append(priceInput);
  const priceButton = node("button", "quiet-button", "Update price");
  priceButton.type = "button";
  priceButton.dataset.action = "price";
  priceButton.dataset.productId = product.productId;
  priceButton.disabled = !screen.canOpenShop;
  controls.append(priceLabel, priceButton);
  card.append(controls);
  return card;
}

function renderInventory() {
  if (!state) {
    productList.replaceChildren(node("p", "empty-note", "Start a new game to see your products."));
    stateElements.inventoryCapacity.textContent = "";
    stateElements.inventoryPhase.textContent = "Initialize a game to begin.";
    renderRestockLines();
    return;
  }
  const totals = getInventoryTotals(state);
  stateElements.inventoryCapacity.textContent = `${totals.quantity} / ${state.shop.storageCapacity} units · ${formatBaht(totals.inventoryValue)} on hand`;
  stateElements.inventoryPhase.textContent = state.shop.phase === "planning"
    ? state.shop.outstandingExpenses > 0
      ? "Restocking is paused while expenses remain outstanding; price changes are still available."
      : "Planning is open · changes are saved as you make them."
    : "Stock and prices are read-only until the next planning phase.";
  productList.replaceChildren(...products.map(renderProduct));
  renderRestockLines();
}

function renderRestockLines() {
  restockLines.replaceChildren();
  for (const product of products) {
    const row = node("label", "restock-line");
    row.append(icon(productSymbols.get(product.productId), "restock-icon"));
    row.append(node("span", "restock-name", product.name));
    const input = node("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.inputMode = "numeric";
    input.value = String(proposedQuantities[product.productId] ?? 0);
    input.dataset.restockQuantity = product.productId;
    input.setAttribute("aria-label", `${product.name} restock quantity`);
    input.disabled = !state || state.shop.phase !== "planning" || state.shop.outstandingExpenses > 0;
    row.append(input);
    restockLines.append(row);
  }
  const enabled = state?.shop.phase === "planning" && state.shop.outstandingExpenses === 0;
  document.querySelector("#preview-restock").disabled = !enabled;
  document.querySelector("#clear-restock").disabled = !enabled;
  document.querySelector("#confirm-restock").disabled = !restockPreviewState?.ok || !enabled;
  if (restockPreviewState) {
    renderRestockPreview(restockPreviewState);
  }
}

function readProposedQuantities() {
  for (const input of restockLines.querySelectorAll("[data-restock-quantity]")) {
    const value = input.value.trim();
    proposedQuantities[input.dataset.restockQuantity] = value === "" ? 0 : Number(value);
  }
  return proposedQuantities;
}

function renderRestockPreview(preview) {
  restockPreviewElement.replaceChildren();
  if (preview.lines.length > 0) {
    const summary = node("p", "restock-total");
    summary.append(
      node("strong", "", `Proposed cost ${formatBaht(preview.totalCost)}`),
      node("span", "", `${preview.proposedUnits} units · ${formatBaht(preview.remainingCash)} cash after · ${preview.remainingCapacity} storage spaces after`)
    );
    restockPreviewElement.append(summary);
    const lineList = node("ul", "restock-preview-lines");
    for (const line of preview.lines) {
      lineList.append(node("li", "", `${line.name} × ${line.quantity} · ${formatBaht(line.lineCost)}`));
    }
    restockPreviewElement.append(lineList);
  }
  for (const error of preview.errors) {
    restockPreviewElement.append(node("p", "validation-inline", error));
  }
  if (preview.ok) {
    restockPreviewElement.append(node("p", "success-inline", "Everything fits. Confirm to save all purchases together."));
  }
}

function refreshRestockPreview() {
  restockPreviewState = state
    ? previewRestock(state, readProposedQuantities())
    : null;
  if (restockPreviewState) {
    renderRestockPreview(restockPreviewState);
  }
  document.querySelector("#confirm-restock").disabled = !restockPreviewState?.ok;
}

function createSvg(tag, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

function renderTrendChart(container, series, label, percent = false) {
  container.replaceChildren();
  const usableSeries = series.filter((entry) => entry.values.length > 0);
  const pointCount = Math.max(0, ...usableSeries.map((entry) => entry.values.length));
  if (pointCount === 0) {
    container.append(node("p", "empty-chart", "Daily results will appear here after your first shop close."));
    return;
  }
  const values = usableSeries.flatMap((entry) => entry.values.map((point) => point.value));
  let minimum = Math.min(0, ...values);
  let maximum = Math.max(1, ...values);
  if (minimum === maximum) {
    maximum = minimum + 1;
  }
  const width = 720;
  const height = 250;
  const left = 44;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const svg = createSvg("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": label,
    preserveAspectRatio: "none",
    class: "trend-svg"
  });
  const title = createSvg("title");
  title.textContent = label;
  svg.append(title);
  for (let grid = 0; grid <= 4; grid += 1) {
    const y = top + (plotHeight * grid) / 4;
    svg.append(createSvg("line", { x1: left, y1: y, x2: width - right, y2: y, class: "chart-gridline" }));
    const amount = maximum - ((maximum - minimum) * grid) / 4;
    const text = createSvg("text", { x: left - 8, y: y + 4, "text-anchor": "end", class: "chart-axis-label" });
    text.textContent = percent ? `${Math.round(amount * 100)}%` : formatChartAmount(amount);
    svg.append(text);
  }
  const dayLabel = (index) => usableSeries[0].values[index]?.label ?? "";
  const labelIndices = [...new Set([0, Math.floor((pointCount - 1) / 2), pointCount - 1])];
  for (const index of labelIndices) {
    const x = pointCount === 1 ? left + plotWidth / 2 : left + (plotWidth * index) / (pointCount - 1);
    const text = createSvg("text", { x, y: height - 12, "text-anchor": "middle", class: "chart-axis-label" });
    text.textContent = dayLabel(index);
    svg.append(text);
  }
  const legend = node("div", "chart-legend");
  usableSeries.forEach((entry, seriesIndex) => {
    const color = ["#50734f", "#c48454", "#8096a1"][seriesIndex % 3];
    const points = entry.values.map((point, index) => {
      const x = pointCount === 1 ? left + plotWidth / 2 : left + (plotWidth * index) / (pointCount - 1);
      const y = top + ((maximum - point.value) / (maximum - minimum)) * plotHeight;
      return { x, y };
    });
    svg.append(createSvg("polyline", {
      points: points.map((point) => `${point.x},${point.y}`).join(" "),
      fill: "none",
      stroke: color,
      "stroke-width": 4,
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    }));
    for (const point of points) {
      svg.append(createSvg("circle", { cx: point.x, cy: point.y, r: 4, fill: color }));
    }
    const key = node("span", "legend-item");
    const swatch = node("span", "legend-swatch");
    swatch.style.backgroundColor = color;
    key.append(swatch, node("span", "", entry.name));
    legend.append(key);
  });
  container.append(svg, legend);
}

function formatChartAmount(value) {
  const baht = value / 100;
  const absolute = Math.abs(baht);
  if (absolute >= 1000) {
    return `${(baht / 1000).toFixed(absolute >= 10000 ? 0 : 1)}k`;
  }
  return String(Math.round(baht));
}

function renderChartText(container, summaries, values) {
  container.replaceChildren();
  if (summaries.length === 0) {
    container.append(node("p", "empty-chart", "No completed finance history is available for this chart."));
    return;
  }
  const list = node("ul", "chart-data-list");
  for (const summary of summaries) {
    list.append(node("li", "", `Day ${summary.day}: ${values(summary).join(" · ")}`));
  }
  const details = node("details", "chart-data-details");
  details.append(node("summary", "", "View daily figures"), list);
  container.append(details);
}

function renderHorizontalBars(container, records, valueLabel, formatValue) {
  container.replaceChildren();
  if (records.length === 0) {
    container.append(node("p", "empty-chart", "No completed sales or customer visits yet."));
    return;
  }
  const maximum = Math.max(1, ...records.map((record) => record.value));
  for (const record of records) {
    const row = node("div", "bar-row");
    const header = node("div", "bar-row-heading");
    const label = node("span", "bar-row-label");
    if (record.symbol) {
      label.append(icon(record.symbol, "bar-person-icon"));
    }
    label.append(node("span", "", record.label));
    header.append(label, node("strong", "", formatValue(record.value)));
    const track = node("div", "bar-track");
    const bar = node("span", "bar-fill");
    bar.style.width = `${Math.max(record.value > 0 ? 2 : 0, (record.value / maximum) * 100)}%`;
    bar.setAttribute("role", "meter");
    bar.setAttribute("aria-label", `${record.label} ${valueLabel}`);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(maximum));
    bar.setAttribute("aria-valuenow", String(record.value));
    track.append(bar);
    row.append(header, track);
    if (record.note) {
      row.append(node("small", "bar-note", record.note));
    }
    container.append(row);
  }
}

function getSegmentPerformance() {
  const records = customers.segments.map((segment) => {
    const visits = state?.visits.filter((visit) => visit.segmentId === segment.segmentId) || [];
    const buyers = visits.filter((visit) => visit.outcome === "purchased");
    const visitsById = new Set(buyers.map((visit) => visit.visitId));
    const revenue = (state?.sales || [])
      .filter((sale) => visitsById.has(sale.visitId))
      .reduce((sum, sale) => sum + sale.revenue, 0);
    return {
      label: segment.name,
      symbol: segmentSymbols.get(segment.segmentId),
      visits: visits.length,
      buyers: buyers.length,
      conversion: visits.length === 0 ? null : buyers.length / visits.length,
      revenue
    };
  });
  return records;
}

function renderFinance() {
  if (!state) {
    financeElements.notice.textContent = "Start a game to see your shop's finances.";
    financeElements.metrics.replaceChildren(node("p", "empty-note", "Your real game results will appear here."));
    for (const element of [
      financeElements.profit,
      financeElements.profitText,
      financeElements.balance,
      financeElements.balanceText,
      financeElements.cashflow,
      financeElements.cashflowText,
      financeElements.products,
      financeElements.segments,
      financeElements.rates,
      financeElements.ratesText
    ]) {
      element.replaceChildren();
    }
    return;
  }
  const report = getFinanceReport(state);
  if (!report) {
    financeElements.notice.textContent = "The saved finance totals need attention; no estimates are shown.";
    financeElements.metrics.replaceChildren(node("p", "validation-inline", "Finance report unavailable."));
    return;
  }
  const daily = state.dailySummaries.find((summary) => summary.day === state.shop.currentDay) || null;
  financeElements.notice.textContent = report.historyComplete
    ? "Complete finance history · all figures come from saved transactions and daily summaries."
    : `Legacy history is preserved through Day ${report.financeStartDay - 1}. Finance starts Day ${report.financeStartDay}; earlier profit and whole-run ROI are not available.`;

  financePeriodButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.financePeriod === financePeriod));
  });
  financeElements.metrics.replaceChildren();
  const currentValue = (summary, key) => summary ? formatBaht(summary[key]) : "Not recorded";
  const currentRate = (summary, key) => summary ? formatRate(summary[key]) : "Not recorded";
  const metrics = financePeriod === "daily"
    ? [
      ["Revenue", currentValue(daily, "revenue")],
      ["Gross profit", currentValue(daily, "grossProfit")],
      ["Operating profit", currentValue(daily, "operatingProfit")],
      ["Gross margin", currentRate(daily, "grossMargin")],
      ["Available cash", formatBaht(state.shop.cash), "Current balance"],
      ["Inventory value", formatBaht(report.inventoryValue), "Current balance"],
      ["Outstanding expenses", formatBaht(state.shop.outstandingExpenses), "Current balance"],
      ["Net assets", formatBaht(report.netAssets), "Current balance"],
      ["ROI", report.roi === null ? "Unavailable for this history" : formatRate(report.roi), "Whole-run return"]
    ]
    : [
      ["Revenue", formatBaht(report.revenue)],
      ["Gross profit", formatBaht(report.grossProfit)],
      ["Operating profit", formatBaht(report.operatingProfit)],
      ["Gross margin", formatRate(report.grossMargin)],
      ["Available cash", formatBaht(state.shop.cash), "Current balance"],
      ["Inventory value", formatBaht(report.inventoryValue), "Current balance"],
      ["Outstanding expenses", formatBaht(state.shop.outstandingExpenses), "Current balance"],
      ["Net assets", formatBaht(report.netAssets), "Current balance"],
      ["ROI", report.roi === null ? "Unavailable for this history" : formatRate(report.roi), "Whole-run return"]
    ];
  for (const [label, value, note] of metrics) {
    appendMetric(financeElements.metrics, label, value, note);
  }

  const summaries = report.summaries;
  renderTrendChart(financeElements.profit, [
    { name: "Revenue", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.revenue })) },
    { name: "Operating profit", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.operatingProfit })) },
    { name: "Operating expenses", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.operatingExpenses })) }
  ], "Daily revenue, operating profit, and operating expense trends");
  renderChartText(financeElements.profitText, summaries, (summary) => [
    `Revenue ${formatBaht(summary.revenue)}`,
    `profit ${formatBaht(summary.operatingProfit)}`,
    `expenses ${formatBaht(summary.operatingExpenses)}`
  ]);
  renderTrendChart(financeElements.balance, [
    { name: "Cash", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.closingCash })) },
    { name: "Inventory", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.inventoryValue })) }
  ], "Daily closing cash and inventory value");
  renderChartText(financeElements.balanceText, summaries, (summary) => [
    `cash ${formatBaht(summary.closingCash)}`,
    `inventory ${formatBaht(summary.inventoryValue)}`
  ]);
  renderTrendChart(financeElements.rates, [
    { name: "Conversion", values: summaries.filter((summary) => summary.conversionRate !== null).map((summary) => ({ label: `Day ${summary.day}`, value: summary.conversionRate })) },
    { name: "Stockouts", values: summaries.filter((summary) => summary.stockoutRate !== null).map((summary) => ({ label: `Day ${summary.day}`, value: summary.stockoutRate })) }
  ], "Daily customer conversion and stockout rates", true);
  renderChartText(financeElements.ratesText, summaries, (summary) => [
    `conversion ${formatRate(summary.conversionRate)}`,
    `stockouts ${formatRate(summary.stockoutRate)}`
  ]);

  renderTrendChart(financeElements.cashflow, [
    { name: "Cash in", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.cashInflow })) },
    { name: "Cash out", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.cashOutflow })) }
  ], "Daily cash inflows and outflows");
  renderChartText(financeElements.cashflowText, summaries, (summary) => [
    `in ${formatBaht(summary.cashInflow)}`,
    `out ${formatBaht(summary.cashOutflow)}`
  ]);

  const productRows = products.map((product) => {
    const sales = state.sales.filter((sale) => sale.productId === product.productId);
    const units = sales.reduce((sum, sale) => sum + sale.quantity, 0);
    const revenue = sales.reduce((sum, sale) => sum + sale.revenue, 0);
    return {
      label: product.name,
      value: units,
      note: `${formatBaht(revenue)} sales revenue`
    };
  });
  renderHorizontalBars(financeElements.products, productRows, "units sold", (value) => `${value} units`);

  const segments = getSegmentPerformance();
  renderHorizontalBars(financeElements.segments, segments.map((segment) => ({
    label: segment.label,
    symbol: segment.symbol,
    value: segment.visits,
    note: `${segment.buyers} buyers · ${formatRate(segment.conversion)} conversion · ${formatBaht(segment.revenue)}`
  })), "customer visits", (value) => `${value} visits`);
}

function getUpgradeAvailability(upgrade) {
  if (!state) {
    return "Start a game to see availability.";
  }
  const purchase = state.ownedUpgrades.find((entry) => entry.upgradeId === upgrade.upgradeId);
  if (purchase) {
    return purchase.effectiveDay <= state.shop.currentDay
      ? `Owned · active since Day ${purchase.effectiveDay}.`
      : `Owned · activates on Day ${purchase.effectiveDay}.`;
  }
  if (state.shop.currentDay >= gameConfig.durationDays) {
    return "Unavailable after the final day.";
  }
  if (state.shop.phase !== "closing") {
    return "Available after today's shop closes.";
  }
  if (state.shop.outstandingExpenses > 0) {
    return `Unavailable · ${formatBaht(state.shop.outstandingExpenses)} expenses remain.`;
  }
  if (state.shop.cash < upgrade.cost) {
    return "Unavailable · not enough available cash.";
  }
  return `Ready to purchase · active from Day ${state.shop.currentDay + 1}.`;
}

function renderUpgrades() {
  upgradeList.replaceChildren();
  if (!state) {
    stateElements.upgradePhase.textContent = "Start a game to explore shop improvements.";
  } else {
    stateElements.upgradePhase.textContent = state.shop.phase === "closing" && state.shop.currentDay < gameConfig.durationDays
      ? "Choose an improvement after closing. It starts tomorrow."
      : "Preview improvements anytime; purchases happen after closing on Days 1–29.";
  }
  for (const upgrade of upgrades) {
    const card = node("article", "upgrade-card");
    const art = node("div", "upgrade-art");
    art.append(icon(upgradeSymbols.get(upgrade.upgradeId), "upgrade-illustration", upgrade.name));
    const content = node("div", "upgrade-content");
    content.append(
      node("p", "eyebrow", "Shop improvement"),
      node("h2", "", upgrade.name),
      node("p", "upgrade-effect", describeUpgradeEffect(upgrade)),
      node("strong", "upgrade-cost", formatBaht(upgrade.cost)),
      node("p", "upgrade-status", getUpgradeAvailability(upgrade))
    );
    const purchase = state?.ownedUpgrades.find((entry) => entry.upgradeId === upgrade.upgradeId);
    const canPurchase = state &&
      state.shop.phase === "closing" &&
      state.shop.currentDay < gameConfig.durationDays &&
      state.shop.cash >= upgrade.cost &&
      state.shop.outstandingExpenses === 0 &&
      !purchase;
    const button = node("button", "secondary-action", purchase ? "Already owned" : "Purchase upgrade");
    button.type = "button";
    button.dataset.upgradeId = upgrade.upgradeId;
    button.disabled = !canPurchase;
    content.append(button);
    card.append(art, content);
    upgradeList.append(card);
  }
}

function renderDailyResults() {
  const screen = getScreenState(state, activeView);
  dailyResults.hidden = !screen.showDailyResults || activeView !== "shop";
  customerWalkers.hidden = dailyResults.hidden || !state;
  if (dailyResults.hidden || !state) {
    customerWalkers.replaceChildren();
    customerVisitSummary.textContent = "";
    return;
  }
  const day = state.days[state.shop.currentDay - 1];
  const visits = state.visits.filter((visit) => visit.day === state.shop.currentDay);
  const customerGroups = getCustomerVisitGroups(visits, state.shop.currentDay);
  customerWalkers.replaceChildren();
  customerGroups.forEach((group, index) => {
    const walker = node("div", "customer-walker");
    walker.style.setProperty("--customer-stop", `${16 + index * 24}%`);
    walker.style.setProperty("--customer-delay", `${index * 140}ms`);
    walker.append(icon(segmentSymbols.get(group.segmentId), "customer-walker-illustration"));
    walker.append(node("span", "customer-visit-count", formatNumber(group.count)));
    walker.addEventListener("animationend", (event) => {
      if (event.target !== walker || event.animationName !== "customer-walk-in") {
        return;
      }
      walker.remove();
      if (customerWalkers.childElementCount === 0) {
        customerWalkers.hidden = true;
      }
    }, { once: true });
    customerWalkers.append(walker);
  });
  customerWalkers.hidden = customerGroups.length === 0;
  customerVisitSummary.textContent = customerGroups.length
    ? `Today's customer visits: ${customerGroups.map((group) => `${group.name}, ${formatNumber(group.count)}`).join("; ")}.`
    : "No customers visited the shop today.";
  const sales = state.sales.filter((sale) => sale.day === state.shop.currentDay);
  const summary = state.dailySummaries.find((entry) => entry.day === state.shop.currentDay);
  const buyers = visits.filter((visit) => visit.outcome === "purchased").length;
  const stockouts = visits.filter((visit) => visit.outcome === "stockout").length;
  const revenue = sales.reduce((total, sale) => total + sale.revenue, 0);
  const packaging = sales.reduce((total, sale) => total + sale.wasteSavedGrams, 0);
  const visitors = day.visitorCount ?? 0;
  const metrics = document.querySelector("#daily-result-metrics");
  metrics.replaceChildren();
  appendMetric(metrics, "Visitors", formatNumber(visitors));
  appendMetric(metrics, "Buying customers", formatNumber(buyers));
  appendMetric(metrics, "Conversion", formatRate(visitors === 0 ? null : buyers / visitors));
  appendMetric(metrics, "Revenue", formatBaht(revenue));
  appendMetric(metrics, "Operating profit", summary ? formatBaht(summary.operatingProfit) : "Unavailable", summary ? "" : "Legacy day has no finance summary");
  appendMetric(metrics, "Packaging avoided", formatPackaging(packaging), "Estimated");

  document.querySelector("#results-day").textContent = String(state.shop.currentDay);
  const reputationDelta = state.shop.reputation - day.openingReputation;
  const delta = document.querySelector("#reputation-change");
  delta.textContent = `Reputation ${reputationDelta > 0 ? "+" : ""}${reputationDelta}`;
  delta.classList.toggle("is-positive", reputationDelta > 0);
  delta.classList.toggle("is-negative", reputationDelta < 0);

  const productTotals = new Map(products.map((product) => [product.productId, 0]));
  for (const sale of sales) {
    productTotals.set(sale.productId, (productTotals.get(sale.productId) || 0) + sale.quantity);
  }
  const best = [...productTotals.entries()].filter(([, quantity]) => quantity > 0)
    .sort((left, right) => right[1] - left[1]);
  const bestLabels = best.length === 0
    ? "No sales today"
    : best.filter(([, quantity]) => quantity === best[0][1])
      .map(([productId, quantity]) => `${productsById.get(productId).name} (${quantity})`)
      .join(", ");
  document.querySelector("#best-sellers").textContent = bestLabels;
  document.querySelector("#stockout-note").textContent = visitors === 0
    ? "No visitors today"
    : `${stockouts} of ${visitors} visitors found an empty shelf`;
  document.querySelector("#closing-cash").textContent = formatBaht(state.shop.cash);
  document.querySelector("#closing-reputation").textContent = `${state.shop.reputation} / 100`;

  const insight = document.querySelector("#daily-insight");
  if (stockouts > 0) {
    insight.textContent = `${stockouts} neighbor${stockouts === 1 ? "" : "s"} couldn't find their preferred product. Check the stock notes before tomorrow.`;
  } else if (sales.length === 0) {
    insight.textContent = "A quiet day is a chance to review prices and decide what to bring in tomorrow.";
  } else if (summary?.operatingProfit > 0) {
    insight.textContent = `${bestLabels} led today's sales, and the shop finished with positive operating profit.`;
  } else {
    insight.textContent = `${bestLabels} sold today. Review your prices and operating costs before the next shop day.`;
  }
}

function renderFinalReport() {
  const screen = getScreenState(state, activeView);
  finalReportSection.hidden = !screen.showFinalReport || activeView !== "shop";
  if (finalReportSection.hidden || !state) {
    return;
  }
  const report = getFinalReport(state);
  if (!report) {
    finalElements.notice.textContent = "Your final report could not be calculated from this save.";
    return;
  }
  finalElements.notice.textContent = report.financeHistoryComplete
    ? "All 30 days of financial history are included."
    : `Your earlier history is preserved. Finance starts on Day ${report.financeStartDay}, so full-run ROI and overall score are unavailable.`;
  finalElements.rank.textContent = report.score.available
    ? report.score.rank
    : "A greener journey";
  finalElements.score.textContent = report.score.available
    ? `${report.score.score} / 100`
    : "Score unavailable for incomplete finance history";
  finalElements.performance.replaceChildren();
  for (const [label, value] of [
    ["Revenue", formatBaht(report.finance.revenue)],
    ["Gross profit", formatBaht(report.finance.grossProfit)],
    ["Operating profit", formatBaht(report.finance.operatingProfit)],
    ["Available cash", formatBaht(report.finance.cash)],
    ["Inventory value", formatBaht(report.finance.inventoryValue)],
    ["Outstanding expenses", formatBaht(report.finance.outstandingExpenses)],
    ["Upgrade value", formatBaht(report.finance.upgradeBookValue)],
    ["Net assets", formatBaht(report.finance.netAssets)],
    ["ROI", report.finance.roi === null ? "Unavailable" : formatRate(report.finance.roi)],
    ["Visitors", formatNumber(report.totalVisitors)],
    ["Conversion", formatRate(report.conversionRate)],
    ["Stockout rate", formatRate(report.stockoutRate)],
    ["Packaging avoided", formatPackaging(report.packagingAvoidedGrams)],
    ["Final reputation", `${report.reputation} / 100`]
  ]) {
    finalElements.performance.append(node("div", "fact-row", ""));
    const row = finalElements.performance.lastElementChild;
    row.append(node("dt", "", label), node("dd", "", value));
  }
  const breakdown = report.score.breakdown;
  appendFacts(finalElements.breakdown, [
    ["Financial", breakdown.financial],
    ["Environment", breakdown.environment],
    ["Reputation", breakdown.reputation],
    ["Development", breakdown.development]
  ], (value) => value === null ? "Unavailable" : `${value.toFixed(1)} points`);
  finalElements.upgrades.replaceChildren();
  if (report.upgrades.length === 0) {
    finalElements.upgrades.append(node("li", "", "Every journey starts somewhere. Your first upgrade is still ahead."));
  } else {
    for (const purchase of report.upgrades) {
      const upgrade = upgradesById.get(purchase.upgradeId);
      const item = node("li", "upgrade-history-item");
      item.append(icon(upgradeSymbols.get(purchase.upgradeId), "history-upgrade-icon"));
      item.append(node("span", "", `${upgrade?.name || purchase.upgradeId} · active from Day ${purchase.effectiveDay}`));
      finalElements.upgrades.append(item);
    }
  }
  const summaries = report.dailyTrend;
  renderTrendChart(finalElements.trend, [
    { name: "Revenue", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.revenue })) },
    { name: "Operating profit", values: summaries.map((summary) => ({ label: `Day ${summary.day}`, value: summary.operatingProfit })) }
  ], "Thirty day revenue and operating profit trend");
  renderChartText(finalElements.trendText, summaries, (summary) => [
    `revenue ${formatBaht(summary.revenue)}`,
    `profit ${formatBaht(summary.operatingProfit)}`
  ]);
}

function renderHistoryTabs() {
  historyTabs.replaceChildren();
  for (const tab of HISTORY_TABS) {
    const button = node("button", "history-tab", tab.label);
    button.type = "button";
    button.id = `history-tab-${tab.id}`;
    button.dataset.historyTab = tab.id;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(historyCategory === tab.id));
    button.setAttribute("aria-controls", "history-records");
    button.tabIndex = historyCategory === tab.id ? 0 : -1;
    historyTabs.append(button);
  }
}

function renderHistoryFilters() {
  const maximumDay = state?.shop.currentDay ?? 0;
  const selectedDay = filters.day;
  historyFilters.day.replaceChildren(new Option("All days", "all"));
  for (let day = 1; day <= maximumDay; day += 1) {
    historyFilters.day.append(new Option(`Day ${day}`, String(day)));
  }
  historyFilters.day.value = selectedDay;
  const productApplicable = ["sales", "purchases", "visits"].includes(historyCategory);
  const segmentApplicable = ["sales", "visits"].includes(historyCategory);
  historyFilters.productLabel.hidden = !productApplicable;
  historyFilters.segmentLabel.hidden = !segmentApplicable;
  historyFilters.product.replaceChildren(new Option("All products", ""));
  products.forEach((product) => historyFilters.product.append(new Option(product.name, product.productId)));
  historyFilters.product.value = filters.productId;
  historyFilters.segment.replaceChildren(new Option("All segments", ""));
  customers.segments.forEach((segment) =>
    historyFilters.segment.append(new Option(segment.name, segment.segmentId))
  );
  historyFilters.segment.value = filters.segmentId;
}

function renderHistoryRecord(record) {
  const article = node("article", "history-entry");
  const heading = node("div", "history-entry-heading");
  heading.append(
    node("span", "history-day", `Day ${record.day}`),
    node("h2", "", record.headline)
  );
  if (record.productId) {
    heading.prepend(icon(productSymbols.get(record.productId), "history-record-icon"));
  }
  const details = node("details", "history-details");
  const summary = node("summary", "", "View details");
  const factList = node("dl", "history-facts");
  for (const [label, rawValue] of record.details) {
    const amountFields = new Set([
      "Unit price", "Revenue", "Cost of goods sold", "Unit cost", "Purchase total",
      "Amount paid", "Purchase price"
    ]);
    const value = amountFields.has(label) && Number.isSafeInteger(rawValue)
      ? formatBaht(rawValue)
      : rawValue;
    factList.append(node("dt", "", label), node("dd", "", value));
  }
  factList.append(node("dt", "technical-label", "Reference"), node("dd", "technical-value", record.technicalId));
  details.append(summary, factList);
  article.append(heading, details);
  return article;
}

function renderHistory() {
  renderHistoryTabs();
  renderHistoryFilters();
  historyRecordsElement.setAttribute("aria-labelledby", `history-tab-${historyCategory}`);
  const records = filterHistoryRecords(getHistoryRecords(state, historyCategory), filters);
  const page = paginateRecords(records, historyPage, 10);
  historyPage = page.page;
  historyFilters.count.textContent = `${page.totalRecords} record${page.totalRecords === 1 ? "" : "s"}`;
  historyFilters.pageLabel.textContent = `Page ${page.page} of ${page.totalPages}`;
  historyFilters.previous.disabled = page.page <= 1;
  historyFilters.next.disabled = page.page >= page.totalPages;
  historyRecordsElement.replaceChildren();
  if (page.totalRecords === 0) {
    const emptyMessage = state
      ? "No records match these filters yet."
      : "Start a game to begin your shop history.";
    historyRecordsElement.append(node("p", "empty-history", emptyMessage));
    return;
  }
  for (const record of page.items) {
    historyRecordsElement.append(renderHistoryRecord(record));
  }
}

function renderNavigation() {
  const screen = getScreenState(state, activeView);
  activeView = screen.activeView;
  for (const [id, element] of viewElements) {
    element.hidden = id !== activeView;
  }
  for (const link of navLinks) {
    if (link.dataset.viewLink === activeView) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  return screen;
}

function render() {
  const screen = renderNavigation();
  const totals = state ? getInventoryTotals(state) : { quantity: 0, inventoryValue: 0 };
  stateElements.day.textContent = state ? `${state.shop.currentDay} / ${gameConfig.durationDays}` : "—";
  stateElements.phase.textContent = state ? state.shop.phase : "Not started";
  stateElements.cash.textContent = state ? formatBaht(state.shop.cash) : "—";
  stateElements.reputation.textContent = state ? `${state.shop.reputation} / 100` : "—";
  stateElements.packaging.textContent = formatPackaging(getPackagingTotal());
  stateElements.storage.textContent = state
    ? `${totals.quantity} / ${state.shop.storageCapacity} units`
    : "0 / 100 units";

  const currentEvent = state ? events.find((event) => event.eventId === state.shop.activeEventId) : null;
  stateElements.eventName.textContent = currentEvent?.name || "Your first day is waiting";
  stateElements.eventEffect.textContent = currentEvent
    ? describeEventEffects(currentEvent)
    : "Start a new game to reveal the day's event.";
  stateElements.eventIcon.replaceChildren();
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `${ILLUSTRATIONS}#${eventSymbols.get(currentEvent?.eventId) || "event-normal"}`);
  stateElements.eventIcon.append(use);

  stateElements.phaseMessage.textContent = !state
    ? "Start with a few essentials, choose your prices, and welcome your first neighbors."
    : state.shop.phase === "planning"
      ? state.shop.outstandingExpenses > 0
        ? `${formatBaht(state.shop.outstandingExpenses)} in expenses remain. You can still update prices and open the shop.`
        : "Take a look at today's event, prepare your shelves, and open when you're ready."
      : state.shop.phase === "closing"
        ? "The shop is closed for today. See how your neighbors did, then choose when to continue."
        : state.shop.phase === "finished"
          ? "Thirty days in business. Take a moment to celebrate your neighborhood shop."
          : "Today's shop is opening.";

  stateElements.openShop.hidden = !screen.canOpenShop;
  stateElements.openShop.disabled = !screen.canOpenShop || !state;
  stateElements.nextDay.hidden = !screen.canAdvanceDay;
  stateElements.nextDay.disabled = !screen.canAdvanceDay;
  renderShopNotes();
  renderShopInventoryIndicators();

  if (activeView === "shop") {
    renderDailyResults();
    renderFinalReport();
  } else if (activeView === "inventory") {
    renderInventory();
  } else if (activeView === "finance") {
    renderFinance();
  } else if (activeView === "upgrades") {
    renderUpgrades();
  } else if (activeView === "history") {
    renderHistory();
  }
}

function startNewGame() {
  const existing = loadSnapshot(storage);
  if (existing.ok && !window.confirm("Replace your saved Little Refill game with a new one?")) {
    document.querySelector("#app-status").textContent = "Your saved game is safe. Nothing has changed.";
    return;
  }
  if (!existing.ok && existing.error !== "No save found." && !window.confirm(
    `The saved game could not be opened (${existing.error}). Replace it with a new game?`
  )) {
    document.querySelector("#app-status").textContent = "Your saved game is safe. Nothing has changed.";
    return;
  }
  activeView = "shop";
  window.location.hash = "shop";
  proposedQuantities = Object.fromEntries(products.map((product) => [product.productId, 0]));
  const initialState = createInitialGameState({ seed: "m02-demo" });
  persistCandidate(initialState, "Welcome to Little Refill. Day 1 is ready.");
}

document.querySelector("#new-game").addEventListener("click", startNewGame);
document.querySelector("#play-again").addEventListener("click", startNewGame);

document.querySelector("#reset-game").addEventListener("click", () => {
  const confirmed = window.confirm("Reset this saved shop? This cannot be undone.");
  const result = resetGame(storage, { confirmed });
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  if (result.cancelled) {
    document.querySelector("#app-status").textContent = "Your saved game is safe. Nothing has changed.";
    return;
  }
  state = null;
  clearValidation();
  document.querySelector("#app-status").textContent = "Your saved game was reset.";
  render();
});

document.querySelector("#open-shop").addEventListener("click", () => {
  if (!state) {
    showValidation("Start a new game before opening the shop.");
    return;
  }
  const result = simulateDailySales(state);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  persistCandidate(
    result.state,
    `Day ${state.shop.currentDay} complete · ${result.metrics.buyingCustomers} neighbors made a purchase.`
  );
});

document.querySelector("#next-day").addEventListener("click", () => {
  if (!state) {
    showValidation("Start a new game before continuing.");
    return;
  }
  const result = advanceToNextDay(state);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  activeView = "shop";
  window.location.hash = "shop";
  const nextEvent = eventNames.get(result.state.shop.activeEventId);
  persistCandidate(result.state, `Day ${result.state.shop.currentDay} is ready · today's event is ${nextEvent}.`);
});

document.querySelector("#preview-restock").addEventListener("click", refreshRestockPreview);
document.querySelector("#confirm-restock").addEventListener("click", () => {
  if (!state) {
    showValidation("Start a new game before restocking.");
    return;
  }
  const result = applyRestock(state, readProposedQuantities());
  if (!result.ok) {
    showValidation(result.error);
    restockPreviewState = previewRestock(state, readProposedQuantities());
    renderRestockPreview(restockPreviewState);
    return;
  }
  const detail = result.transactions.map((transaction) =>
    `${transaction.quantity} ${productsById.get(transaction.productId).name}`
  ).join(", ");
  proposedQuantities = Object.fromEntries(products.map((product) => [product.productId, 0]));
  persistCandidate(result.state, `Restocked ${detail} for ${formatBaht(result.preview.totalCost)}.`);
});

document.querySelector("#clear-restock").addEventListener("click", () => {
  proposedQuantities = Object.fromEntries(products.map((product) => [product.productId, 0]));
  restockPreviewState = null;
  renderRestockLines();
  restockPreviewElement.replaceChildren();
});

restockLines.addEventListener("input", (event) => {
  if (event.target.matches("[data-restock-quantity]")) {
    refreshRestockPreview();
    document.querySelector("#confirm-restock").disabled = !restockPreviewState?.ok;
  }
});

productList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !state) {
    return;
  }
  const productId = button.dataset.productId;
  if (button.dataset.action === "buy") {
    const input = productList.querySelector(`[data-quantity-for="${productId}"]`);
    const result = purchaseInventory(state, productId, Number(input.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    persistCandidate(result.state, `${result.transaction.quantity} ${productsById.get(productId).name} added to your shelves.`);
    return;
  }
  if (button.dataset.action === "price") {
    const input = productList.querySelector(`[data-price-for="${productId}"]`);
    const result = setSellingPrice(state, productId, Number(input.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    persistCandidate(result.state, `${productsById.get(productId).name} selling price updated.`);
  }
});

upgradeList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-upgrade-id]");
  if (!button || !state) {
    return;
  }
  const upgrade = upgradesById.get(button.dataset.upgradeId);
  if (!upgrade || !window.confirm(`Purchase ${upgrade.name} for ${formatBaht(upgrade.cost)}? It will activate the next day.`)) {
    return;
  }
  const result = purchaseUpgrade(state, upgrade.upgradeId);
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  persistCandidate(result.state, `${upgrade.name} purchased · active from Day ${result.purchase.effectiveDay}.`);
});

historyTabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-history-tab]");
  if (!button) {
    return;
  }
  historyCategory = button.dataset.historyTab;
  historyPage = 1;
  filters = {
    day: filters.day,
    productId: ["sales", "purchases", "visits"].includes(historyCategory) ? filters.productId : "",
    segmentId: ["sales", "visits"].includes(historyCategory) ? filters.segmentId : ""
  };
  renderHistory();
  historyTabs.querySelector(`[data-history-tab="${historyCategory}"]`).focus();
});

historyTabs.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
    return;
  }
  event.preventDefault();
  const tabs = [...historyTabs.querySelectorAll("[role=tab]")];
  const current = tabs.indexOf(document.activeElement);
  const nextIndex = event.key === "Home"
    ? 0
    : event.key === "End"
      ? tabs.length - 1
      : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  tabs[nextIndex].focus();
  tabs[nextIndex].click();
});

document.querySelector(".history-filters").addEventListener("change", (event) => {
  if (event.target.id === "history-day-filter") {
    filters.day = event.target.value;
  } else if (event.target.id === "history-product-filter") {
    filters.productId = event.target.value;
  } else if (event.target.id === "history-segment-filter") {
    filters.segmentId = event.target.value;
  } else {
    return;
  }
  historyPage = 1;
  renderHistory();
});

document.querySelector("#clear-history-filters").addEventListener("click", () => {
  filters = { day: "all", productId: "", segmentId: "" };
  historyPage = 1;
  renderHistory();
});

historyFilters.previous.addEventListener("click", () => {
  historyPage = Math.max(1, historyPage - 1);
  renderHistory();
});
historyFilters.next.addEventListener("click", () => {
  historyPage += 1;
  renderHistory();
});

financePeriodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    financePeriod = button.dataset.financePeriod;
    renderFinance();
  });
});

document.querySelector("#help-button").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const help = document.querySelector("#help-note");
  const expanded = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!expanded));
  help.hidden = expanded;
});

window.addEventListener("hashchange", () => {
  activeView = getViewFromHash(window.location.hash);
  render();
});

const loaded = loadSnapshot(storage);
if (loaded.ok) {
  state = loaded.state;
  document.querySelector("#app-status").textContent = loaded.migrated
    ? `Welcome back. Your earlier records are preserved; finance tracking begins Day ${state.financeStartDay}.`
    : `Welcome back · Day ${state.shop.currentDay}, ${state.shop.phase}.`;
} else if (loaded.error === "No save found.") {
  document.querySelector("#app-status").textContent = "Your shop is ready when you are. Begin a new game to get started.";
} else {
  document.querySelector("#app-status").textContent = `Your saved game could not be opened: ${loaded.error}`;
}
render();
