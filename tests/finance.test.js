import test from "node:test";
import assert from "node:assert/strict";
import products from "../src/config/products.json" with { type: "json" };
import { getFinanceReport } from "../src/engine/finance-engine.js";
import { purchaseInventory } from "../src/engine/inventory-engine.js";
import { advanceToNextDay, createInitialGameState } from "../src/state/game-state.js";
import { loadSnapshot, SAVE_KEY, saveSnapshot, validateSnapshot } from "../src/state/save-manager.js";
import { simulateDailySales } from "../src/engine/sales-engine.js";

function createMemoryStorage() {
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

test("BR17-BR21 and REC01-REC08: the M03 reference day closes with reconciled finance", () => {
  let state = createInitialGameState({ seed: "m02-demo", sessionId: "finance-reference" });
  for (const product of products) {
    const purchased = purchaseInventory(state, product.productId, 10);
    assert.equal(purchased.ok, true);
    state = purchased.state;
  }

  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.equal(result.metrics.visitors, 23);
  assert.equal(result.metrics.buyingCustomers, 16);
  assert.equal(result.metrics.revenue, 172000);
  assert.equal(result.metrics.cogs, 107500);
  assert.deepEqual(result.state.dailySummaries[0], {
    sessionId: "finance-reference",
    day: 1,
    openingCash: 500000,
    closingCash: 434000,
    openingOutstanding: 0,
    outstandingExpenses: 0,
    purchaseCost: 230000,
    revenue: 172000,
    cogs: 107500,
    grossProfit: 64500,
    operatingProfit: 56500,
    operatingExpenses: 8000,
    expensesPaid: 8000,
    cashInflow: 172000,
    cashOutflow: 238000,
    upgradeCost: 0,
    openingInventoryValue: 0,
    inventoryValue: 122500,
    upgradeBookValue: 0,
    netAssets: 556500,
    visitors: 23,
    buyingCustomers: 16,
    stockoutVisits: 0,
    unitsSold: 28,
    unmetRequestedUnits: 0,
    wasteSavedGrams: 930,
    closingReputation: 51,
    grossMargin: 64500 / 172000,
    conversionRate: 16 / 23,
    stockoutRate: 0,
    roi: 0.113
  });
  const report = getFinanceReport(result.state);
  assert.equal(report.operatingProfit, 56500);
  assert.equal(report.cash, 434000);
  assert.equal(report.netAssets, 556500);
  assert.equal(report.roi, 0.113);
});

test("AC12, AC21, AC45: insufficient cash records unpaid expenses without negative cash", () => {
  const state = createInitialGameState({ seed: "unpaid-expense", sessionId: "unpaid-expense" });
  state.shop.cash = 3000;
  state.days[0].openingCash = 3000;

  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.equal(result.metrics.revenue, 0);
  assert.equal(result.state.shop.cash, 0);
  assert.equal(result.state.shop.outstandingExpenses, 5000);
  assert.equal(result.state.dailySummaries[0].grossMargin, null);
  assert.equal(result.state.dailySummaries[0].operatingProfit, -8000);
  assert.equal(result.state.dailySummaries[0].expensesPaid, 3000);
  assert.ok(result.state.shop.cash >= 0);
});

test("AC36: energy savings and maintenance expense combine from day snapshots", () => {
  const state = createInitialGameState({ seed: "maintenance-expense", sessionId: "maintenance-expense" });
  state.days[0].activeUpgradeIds = ["U04"];
  state.days[0].eventApplied.extraOperatingExpense = 15000;

  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.equal(result.state.dailySummaries[0].operatingExpenses, 20500);
  assert.equal(result.state.expensePayments.at(-1).source, "day_close");
  assert.equal(result.state.expensePayments.at(-1).amount, 20500);
});

test("BR18/BR22: closing finance is persisted exactly once across reload and day advance", () => {
  const state = createInitialGameState({ seed: "finance-persistence", sessionId: "finance-persistence" });
  const closed = simulateDailySales(state);
  assert.equal(closed.ok, true);
  assert.equal(closed.state.dailySummaries.length, 1);
  assert.equal(closed.state.expensePayments.filter((payment) => payment.day === 1).length, 1);
  assert.equal(simulateDailySales(closed.state).ok, false);

  const storage = createMemoryStorage();
  assert.equal(saveSnapshot(storage, closed.state).ok, true);
  const restored = loadSnapshot(storage);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.state.dailySummaries, closed.state.dailySummaries);
  assert.deepEqual(restored.state.expensePayments, closed.state.expensePayments);
  const corrupted = JSON.parse(storage.getItem(SAVE_KEY));
  corrupted.state.dailySummaries[0].operatingExpenses += 1;
  assert.equal(validateSnapshot(corrupted).ok, false);

  const next = advanceToNextDay(restored.state);
  assert.equal(next.ok, true);
  assert.equal(next.state.dailySummaries.length, 1);
  assert.equal(next.state.expensePayments.filter((payment) => payment.day === 1).length, 1);
});

test("M03 schema migration preserves completed balances and starts finance on the next unplayed day", () => {
  const storage = createMemoryStorage();
  const legacy = createInitialGameState({ seed: "legacy-m03", sessionId: "legacy-m03" });
  legacy.schemaVersion = 1;
  delete legacy.financeStartDay;
  legacy.shop.phase = "closing";
  legacy.days[0].status = "closed";
  legacy.days[0].baseVisitors = 15;
  legacy.days[0].visitorCount = 0;
  legacy.days[0].openingCash = 499000;
  legacy.shop.cash = 499000;
  const legacySnapshot = JSON.stringify({
    format: "refill-shop-tycoon",
    configVersion: legacy.configVersion,
    schemaVersion: 1,
    savedAt: "2027-01-01T00:00:00.000Z",
    state: legacy
  });
  storage.setItem(SAVE_KEY, legacySnapshot);

  const migrated = loadSnapshot(storage);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.state.schemaVersion, 2);
  assert.equal(migrated.state.financeStartDay, 2);
  assert.equal(migrated.state.shop.cash, 499000);
  assert.equal(migrated.state.shop.outstandingExpenses, 0);
  assert.equal(migrated.state.dailySummaries.length, 0);
  assert.equal(migrated.state.days[0].status, "closed");

  const refreshed = loadSnapshot(storage);
  assert.equal(refreshed.ok, true);
  assert.equal(refreshed.migrated, undefined);
  assert.equal(refreshed.state.shop.cash, 499000);
  const nextDay = advanceToNextDay(refreshed.state);
  assert.equal(nextDay.ok, true);
  const firstM04Close = simulateDailySales(nextDay.state);
  assert.equal(firstM04Close.ok, true);
  assert.equal(firstM04Close.state.dailySummaries[0].day, 2);
  assert.equal(firstM04Close.state.dailySummaries[0].roi, null);
});

test("legacy migration failure leaves the original saved snapshot untouched", () => {
  const legacy = createInitialGameState({ seed: "legacy-failure", sessionId: "legacy-failure" });
  legacy.schemaVersion = 1;
  delete legacy.financeStartDay;
  const original = JSON.stringify({
    format: "refill-shop-tycoon",
    configVersion: legacy.configVersion,
    schemaVersion: 1,
    savedAt: "2027-01-01T00:00:00.000Z",
    state: legacy
  });
  const storage = {
    getItem: () => original,
    setItem() {
      throw new Error("quota exceeded");
    }
  };

  const result = loadSnapshot(storage);
  assert.equal(result.ok, false);
  assert.match(result.error, /Legacy save migration could not be saved/);
  assert.equal(storage.getItem(SAVE_KEY), original);
});

test("REC10: cumulative finance totals equal daily summaries and latest balances", () => {
  let state = createInitialGameState({ seed: "finance-cumulative", sessionId: "finance-cumulative" });
  const rice = purchaseInventory(state, "P01", 10);
  assert.equal(rice.ok, true);
  state = rice.state;
  const dayOne = simulateDailySales(state);
  assert.equal(dayOne.ok, true);
  const dayTwoStart = advanceToNextDay(dayOne.state);
  assert.equal(dayTwoStart.ok, true);
  const dayTwo = simulateDailySales(dayTwoStart.state);
  assert.equal(dayTwo.ok, true);

  const report = getFinanceReport(dayTwo.state);
  const summaries = dayTwo.state.dailySummaries;
  assert.equal(report.revenue, summaries.reduce((sum, summary) => sum + summary.revenue, 0));
  assert.equal(report.cogs, summaries.reduce((sum, summary) => sum + summary.cogs, 0));
  assert.equal(report.operatingExpenses, summaries.reduce((sum, summary) => sum + summary.operatingExpenses, 0));
  assert.equal(report.operatingProfit, summaries.reduce((sum, summary) => sum + summary.operatingProfit, 0));
  assert.equal(report.cash, summaries.at(-1).closingCash);
  assert.equal(report.inventoryValue, summaries.at(-1).inventoryValue);
  assert.equal(report.outstandingExpenses, summaries.at(-1).outstandingExpenses);
  assert.equal(report.netAssets, summaries.at(-1).netAssets);
});
