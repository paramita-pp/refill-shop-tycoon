import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import customers from "../src/config/customers.json" with { type: "json" };
import gameConfig from "../src/config/game-config.json" with { type: "json" };
import products from "../src/config/products.json" with { type: "json" };
import upgrades from "../src/config/upgrades.json" with { type: "json" };
import {
  getInventoryTotals,
  getPriceBounds,
  getSupplierUnitCost,
  purchaseInventory,
  setSellingPrice
} from "../src/engine/inventory-engine.js";
import { getFinanceReport } from "../src/engine/finance-engine.js";
import { getFinalReport } from "../src/engine/scoring-engine.js";
import { simulateDailySales } from "../src/engine/sales-engine.js";
import { advanceToNextDay, createInitialGameState } from "../src/state/game-state.js";
import { loadSnapshot, saveSnapshot } from "../src/state/save-manager.js";
import { purchaseUpgrade } from "../src/engine/upgrade-engine.js";

const SEED_COUNT = 100;
const SEED_PREFIX = "m07-shared-";
const STOCK_TARGET_PER_PRODUCT = 20;
const CASH_RESERVE = 50000;
const STRATEGIES = [
  { id: "low-price", priceMultiplier: 0.9, buyUpgrades: false },
  { id: "balanced", priceMultiplier: 1, buyUpgrades: false },
  { id: "premium", priceMultiplier: 1.25, buyUpgrades: false },
  { id: "growth", priceMultiplier: 1, buyUpgrades: true }
];
const productOrder = new Map(products.map((product, index) => [product.productId, index]));
const segmentIds = new Set(customers.segments.map((segment) => segment.segmentId));
const productIds = new Set(products.map((product) => product.productId));
const upgradeIds = new Set(upgrades.map((upgrade) => upgrade.upgradeId));
const CSV_PATH = resolve("docs/m07-balancing-results.csv");
const CSV_COLUMNS = [
  "seed",
  "strategy",
  "configVersion",
  "revenue",
  "grossProfit",
  "operatingProfit",
  "closingCash",
  "outstandingExpenses",
  "inventoryValue",
  "upgradeBookValue",
  "netAssets",
  "roi",
  "packagingAvoidedGrams",
  "conversionRate",
  "stockoutRate",
  "reputation",
  "upgradeCount",
  "upgrades",
  "upgradeTiming",
  "score",
  "rank",
  "profitable",
  "debtFree",
  "cashDepletedDays"
];

function assertRun(condition, code, message, context) {
  if (!condition) {
    throw new Error(`${code} failed (${context}): ${message}`);
  }
}

function sum(entries, field) {
  return entries.reduce((total, entry) => total + entry[field], 0);
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    }
  };
}

function assertUnique(values, label, context) {
  assertRun(new Set(values).size === values.length, "REC09", `duplicate ${label}`, context);
}

function assertDailyReconciliation(state, context) {
  const day = state.days[state.shop.currentDay - 1];
  const summary = state.dailySummaries.find((entry) => entry.day === state.shop.currentDay);
  assertRun(Boolean(day && summary), "REC10", "missing day snapshot or financial summary", context);

  const purchases = state.purchases.filter((entry) => entry.day === day.day);
  const sales = state.sales.filter((entry) => entry.day === day.day);
  const visits = state.visits.filter((entry) => entry.day === day.day);
  const payments = state.expensePayments.filter((entry) => entry.day === day.day);
  const dayUpgrades = state.ownedUpgrades.filter((entry) => entry.purchasedDay === day.day);
  for (const product of products) {
    const opening = day.openingInventory[product.productId];
    const closing = state.inventory[product.productId];
    const productPurchases = purchases.filter((entry) => entry.productId === product.productId);
    const productSales = sales.filter((entry) => entry.productId === product.productId);
    assertRun(
      opening.quantity + sum(productPurchases, "quantity") -
        sum(productSales, "quantity") === closing.quantityOnHand,
      "REC01",
      `${product.productId} quantity does not reconcile`,
      context
    );
    assertRun(
      opening.inventoryValue + sum(productPurchases, "purchaseCost") -
        sum(productSales, "cogs") === closing.inventoryValue,
      "REC02",
      `${product.productId} inventory value does not reconcile`,
      context
    );
  }

  const revenue = sum(sales, "revenue");
  const cogs = sum(sales, "cogs");
  const packaging = sum(sales, "wasteSavedGrams");
  const unitsSold = sum(sales, "quantity");
  const purchaseCost = sum(purchases, "purchaseCost");
  const expensesPaid = sum(payments, "amount");
  const upgradeCost = sum(dayUpgrades, "purchaseCost");
  const operatingExpenses = summary.operatingExpenses;
  assertRun(
    day.openingCash + revenue - purchaseCost - expensesPaid - upgradeCost === summary.closingCash,
    "REC03",
    "daily cash movement does not reconcile",
    context
  );
  assertRun(
    day.openingOutstanding + operatingExpenses - expensesPaid === summary.outstandingExpenses,
    "REC04",
    "outstanding expenses do not reconcile",
    context
  );
  assertRun(
    summary.revenue === revenue &&
      summary.cogs === cogs &&
      summary.purchaseCost === purchaseCost &&
      summary.expensesPaid === expensesPaid &&
      summary.upgradeCost === upgradeCost &&
      summary.unitsSold === unitsSold &&
      summary.wasteSavedGrams === packaging &&
      summary.grossProfit === revenue - cogs &&
      summary.operatingProfit === revenue - cogs - operatingExpenses,
    "REC05/06",
    "daily additive financial or sales metrics do not reconcile",
    context
  );
  const buyers = visits.filter((visit) => visit.outcome === "purchased");
  const stockouts = visits.filter((visit) => visit.outcome === "stockout");
  assertRun(
    visits.length === day.visitorCount &&
      summary.visitors === visits.length &&
      summary.buyingCustomers === buyers.length &&
      summary.stockoutVisits === stockouts.length &&
      sales.length === buyers.length &&
      stockouts.length <= visits.length,
    "REC07",
    "visits, buyers, sales, and stockouts do not reconcile",
    context
  );
  assertRun(
    summary.netAssets === summary.closingCash + summary.inventoryValue +
      summary.upgradeBookValue - summary.outstandingExpenses &&
      summary.netAssets === state.initialCapital +
        sum(state.dailySummaries.filter((entry) => entry.day <= day.day), "operatingProfit"),
    "REC08",
    "net assets do not reconcile to balances and cumulative operating profit",
    context
  );

  const saleVisitIds = sales.map((sale) => sale.visitId);
  assertUnique(saleVisitIds, "sales per visit", context);
  const visitsById = new Map(visits.map((visit) => [visit.visitId, visit]));
  assertRun(
    visits.every((visit) => segmentIds.has(visit.segmentId) && productIds.has(visit.productId)) &&
      sales.every((sale) => {
        const visit = visitsById.get(sale.visitId);
        return productIds.has(sale.productId) && visit?.outcome === "purchased" &&
          visit.productId === sale.productId;
      }) &&
      purchases.every((purchase) => productIds.has(purchase.productId)) &&
      dayUpgrades.every((purchase) => upgradeIds.has(purchase.upgradeId)),
    "REC09",
    "a transaction has an orphan or invalid master-data reference",
    context
  );

  const totals = getInventoryTotals(state);
  assertRun(
    totals && totals.quantity <= state.shop.storageCapacity,
    "REC01/02",
    "closing inventory is invalid or exceeds capacity",
    context
  );
}

function restock(state, previousStockouts) {
  if (state.shop.outstandingExpenses > 0) {
    return state;
  }
  const orderedProducts = [...products].sort((left, right) =>
    (previousStockouts.get(right.productId) || 0) -
      (previousStockouts.get(left.productId) || 0) ||
    productOrder.get(left.productId) - productOrder.get(right.productId)
  );
  const quantities = new Map(products.map((product) => [
    product.productId,
    Math.max(0, STOCK_TARGET_PER_PRODUCT - state.inventory[product.productId].quantityOnHand)
  ]));
  const totals = getInventoryTotals(state);
  let remainingCapacity = state.shop.storageCapacity - totals.quantity;
  let deployableCash = Math.max(0, state.shop.cash - CASH_RESERVE);
  const unitCosts = new Map(products.map((product) => [
    product.productId,
    getSupplierUnitCost(state, product.productId)
  ]));
  while (remainingCapacity > 0) {
    let purchasedOne = false;
    for (const product of orderedProducts) {
      const current = quantities.get(product.productId);
      if (current <= 0) {
        continue;
      }
      const unitCost = unitCosts.get(product.productId);
      if (unitCost === null || deployableCash < unitCost) {
        continue;
      }
      quantities.set(product.productId, current - 1);
      deployableCash -= unitCost;
      remainingCapacity -= 1;
      purchasedOne = true;
      if (remainingCapacity === 0) {
        break;
      }
    }
    if (!purchasedOne) {
      break;
    }
  }

  for (const product of orderedProducts) {
    const requested = Math.max(
      0,
      STOCK_TARGET_PER_PRODUCT - state.inventory[product.productId].quantityOnHand
    ) - quantities.get(product.productId);
    if (requested === 0) {
      continue;
    }
    const result = purchaseInventory(state, product.productId, requested);
    if (!result.ok) {
      throw new Error(`Restock policy failed for ${product.productId}: ${result.error}`);
    }
    state = result.state;
  }
  return state;
}

function applyPrices(state, strategy) {
  for (const product of products) {
    const bounds = getPriceBounds(product.productId);
    const proposed = Math.round(product.marketPrice / 100 * strategy.priceMultiplier);
    const price = Math.min(bounds.maxBaht, Math.max(bounds.minBaht, proposed));
    const result = setSellingPrice(state, product.productId, price);
    if (!result.ok) {
      throw new Error(`Price policy failed for ${product.productId}: ${result.error}`);
    }
    state = result.state;
  }
  return state;
}

function applyGrowthUpgrades(state, enabled) {
  if (!enabled || state.shop.outstandingExpenses > 0) {
    return state;
  }
  const ordered = [...upgrades].sort((left, right) =>
    left.cost - right.cost || left.upgradeId.localeCompare(right.upgradeId)
  );
  for (const upgrade of ordered) {
    if (
      state.ownedUpgrades.some((purchase) => purchase.upgradeId === upgrade.upgradeId) ||
      state.shop.cash - upgrade.cost < CASH_RESERVE
    ) {
      continue;
    }
    const result = purchaseUpgrade(state, upgrade.upgradeId);
    if (!result.ok) {
      throw new Error(`Growth upgrade policy failed for ${upgrade.upgradeId}: ${result.error}`);
    }
    state = result.state;
  }
  return state;
}

export function runStrategy(seed, strategy) {
  let state = createInitialGameState({
    seed,
    sessionId: `m07-${strategy.id}-${seed}`
  });
  let previousStockouts = new Map(products.map((product) => [product.productId, 0]));
  const storage = memoryStorage();

  for (let dayNumber = 1; dayNumber <= gameConfig.durationDays; dayNumber += 1) {
    const context = `${strategy.id}, ${seed}, Day ${dayNumber}`;
    state = applyPrices(state, strategy);
    state = restock(state, previousStockouts);
    const result = simulateDailySales(state);
    if (!result.ok) {
      throw new Error(`Simulation failed (${context}): ${result.error}`);
    }
    state = applyGrowthUpgrades(
      result.state,
      strategy.buyUpgrades && dayNumber < gameConfig.durationDays
    );
    assertDailyReconciliation(state, context);

    const saved = saveSnapshot(storage, state);
    if (!saved.ok) {
      throw new Error(`Save/restore check failed (${context}): ${saved.error}`);
    }
    const restored = loadSnapshot(storage);
    if (!restored.ok) {
      throw new Error(`Save/restore check failed (${context}): ${restored.error}`);
    }
    state = restored.state;
    assertDailyReconciliation(state, `${context} after restore`);

    previousStockouts = new Map(products.map((product) => [
      product.productId,
      state.visits.filter((visit) =>
        visit.day === dayNumber &&
        visit.productId === product.productId &&
        visit.outcome === "stockout"
      ).length
    ]));
    if (dayNumber < gameConfig.durationDays) {
      const next = advanceToNextDay(state);
      if (!next.ok) {
        throw new Error(`Day advance failed (${context}): ${next.error}`);
      }
      state = next.state;
    }
  }

  const finalReport = getFinalReport(state);
  const finance = getFinanceReport(state);
  assertRun(
    state.shop.phase === "finished" &&
      state.shop.currentDay === gameConfig.durationDays &&
      state.days.length === gameConfig.durationDays &&
      state.dailySummaries.length === gameConfig.durationDays &&
      finalReport?.financeHistoryComplete &&
      finance?.historyComplete,
    "REC10",
    "full-run close or financial history is incomplete",
    `${strategy.id}, ${seed}`
  );
  const finalSummary = state.dailySummaries[state.dailySummaries.length - 1];
  assertRun(
    state.ownedUpgrades.every((purchase) =>
      Number.isInteger(purchase.purchasedDay) &&
      purchase.purchasedDay >= 1 &&
      purchase.purchasedDay < gameConfig.durationDays &&
      purchase.effectiveDay === purchase.purchasedDay + 1
    ),
    "BR23",
    "an upgrade was not purchased in an eligible closing phase or activated the next day",
    `${strategy.id}, ${seed}`
  );
  assertRun(
    state.shop.cash === finalSummary.closingCash &&
      state.shop.outstandingExpenses === finalSummary.outstandingExpenses &&
      finance.netAssets === finalSummary.netAssets &&
      finance.inventoryValue === finalSummary.inventoryValue,
    "REC10",
    "final balances differ from the Day 30 summary",
    `${strategy.id}, ${seed}`
  );

  return {
    seed,
    strategy: strategy.id,
    configVersion: state.configVersion,
    revenue: finance.revenue,
    grossProfit: finance.grossProfit,
    operatingProfit: finance.operatingProfit,
    closingCash: state.shop.cash,
    outstandingExpenses: state.shop.outstandingExpenses,
    inventoryValue: finance.inventoryValue,
    upgradeBookValue: finance.upgradeBookValue,
    netAssets: finance.netAssets,
    roi: finance.roi,
    packagingAvoidedGrams: finalReport.packagingAvoidedGrams,
    conversionRate: finalReport.conversionRate,
    stockoutRate: finalReport.stockoutRate,
    reputation: finalReport.reputation,
    upgradeCount: finalReport.upgrades.length,
    upgrades: finalReport.upgrades.map((purchase) => purchase.upgradeId).join("|"),
    upgradeTiming: state.ownedUpgrades
      .map((purchase) => `${purchase.upgradeId}:${purchase.purchasedDay}->${purchase.effectiveDay}`)
      .join("|"),
    score: finalReport.score.score,
    rank: finalReport.score.rank,
    profitable: finance.operatingProfit > 0,
    debtFree: state.shop.outstandingExpenses === 0,
    cashDepletedDays: state.dailySummaries.filter((summary) => summary.closingCash === 0).length
  };
}

function quantile(values, probability) {
  const sorted = [...values].sort((left, right) => left - right);
  const index = (sorted.length - 1) * probability;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function summarizeStrategy(results) {
  const measures = [
    "revenue",
    "grossProfit",
    "operatingProfit",
    "closingCash",
    "outstandingExpenses",
    "inventoryValue",
    "roi",
    "packagingAvoidedGrams",
    "conversionRate",
    "stockoutRate",
    "reputation",
    "upgradeCount",
    "score"
  ];
  const distribution = Object.fromEntries(measures.map((measure) => {
    const values = results.map((result) => result[measure]);
    return [measure, {
      min: Math.min(...values),
      p10: quantile(values, 0.1),
      median: quantile(values, 0.5),
      p90: quantile(values, 0.9),
      max: Math.max(...values)
    }];
  }));
  return {
    runs: results.length,
    profitableRuns: results.filter((result) => result.profitable).length,
    debtRuns: results.filter((result) => !result.debtFree).length,
    cashDepletionRuns: results.filter((result) => result.cashDepletedDays > 0).length,
    distribution
  };
}

function csvEscape(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function runBalanceStudy() {
  const results = [];
  for (let seedIndex = 1; seedIndex <= SEED_COUNT; seedIndex += 1) {
    const seed = `${SEED_PREFIX}${String(seedIndex).padStart(3, "0")}`;
    for (const strategy of STRATEGIES) {
      results.push(runStrategy(seed, strategy));
    }
  }

  const csv = [
    CSV_COLUMNS.join(","),
    ...results.map((result) => CSV_COLUMNS.map((column) => csvEscape(result[column])).join(","))
  ].join("\n");
  writeFileSync(CSV_PATH, `${csv}\n`, "utf8");

  return {
    configVersion: gameConfig.configVersion,
    seedCount: SEED_COUNT,
    sharedSeedPrefix: SEED_PREFIX,
    strategyCount: STRATEGIES.length,
    totalRuns: results.length,
    policy: {
      targetStockPerProduct: STOCK_TARGET_PER_PRODUCT,
      cashReserveSatang: CASH_RESERVE,
      restockPriority: "Skip restocking while expenses are outstanding. Otherwise use prior-day stockouts descending, then configured product order; allocate one unit per product in repeated rounds until target, cash, or storage is exhausted.",
      priceRounding: "Round multiplier-adjusted market price to nearest whole baht, then clamp to approved bounds.",
      upgrades: "Growth strategy only; after closing, ascending cost then upgrade ID, purchase only with no debt and at least the cash reserve remaining.",
      strategies: STRATEGIES
    },
    csvPath: CSV_PATH,
    summaries: Object.fromEntries(STRATEGIES.map((strategy) => [
      strategy.id,
      summarizeStrategy(results.filter((result) => result.strategy === strategy.id))
    ]))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(runBalanceStudy(), null, 2));
}
