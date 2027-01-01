import test from "node:test";
import assert from "node:assert/strict";
import customers from "../src/config/customers.json" with { type: "json" };
import events from "../src/config/events.json" with { type: "json" };
import gameConfig from "../src/config/game-config.json" with { type: "json" };
import upgrades from "../src/config/upgrades.json" with { type: "json" };
import { getDailyOperatingExpense } from "../src/engine/finance-engine.js";
import { describeEventEffects, snapshotEvent } from "../src/engine/event-engine.js";
import { getFinalReport, calculateFinalScore } from "../src/engine/scoring-engine.js";
import {
  calculatePurchaseDecision,
  calculateVisitorCount,
  simulateDailySales
} from "../src/engine/sales-engine.js";
import {
  getActiveUpgradeIds,
  getOperatingCost,
  getStorageCapacity,
  purchaseUpgrade
} from "../src/engine/upgrade-engine.js";
import {
  advanceToNextDay,
  createInitialGameState
} from "../src/state/game-state.js";
import { getSupplierUnitCost } from "../src/engine/inventory-engine.js";
import { loadSnapshot, saveSnapshot } from "../src/state/save-manager.js";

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

function closeDayOne(seed = "upgrade-test") {
  const result = simulateDailySales(
    createInitialGameState({ seed, sessionId: `session-${seed}` })
  );
  assert.equal(result.ok, true);
  return result.state;
}

test("AC15/AC39: upgrade purchase is capitalized and refreshes the closing summary", () => {
  const closing = closeDayOne("upgrade-accounting");
  const original = structuredClone(closing);
  const result = purchaseUpgrade(closing, "U01");

  assert.equal(result.ok, true);
  assert.deepEqual(closing, original);
  assert.equal(result.state.shop.cash, 412000);
  assert.equal(result.state.shop.upgradeBookValue, 80000);
  assert.equal(result.state.shop.storageCapacity, 100);
  assert.equal(result.state.dailySummaries[0].operatingProfit, -8000);
  assert.equal(result.state.dailySummaries[0].upgradeCost, 80000);
  assert.equal(result.state.dailySummaries[0].cashOutflow, 88000);
  assert.equal(result.state.dailySummaries[0].closingCash, 412000);
  assert.equal(result.state.dailySummaries[0].upgradeBookValue, 80000);
  assert.equal(result.state.dailySummaries[0].netAssets, 492000);
  assert.equal(closing.dailySummaries[0].upgradeCost, 0);

  const storage = createMemoryStorage();
  assert.equal(saveSnapshot(storage, result.state).ok, true);
  const restored = loadSnapshot(storage);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.state.ownedUpgrades, result.state.ownedUpgrades);
  const advanced = advanceToNextDay(restored.state);
  assert.equal(advanced.ok, true);
  assert.equal(advanced.state.days[0].status, "finalized");
  assert.deepEqual(advanced.state.dailySummaries[0], restored.state.dailySummaries[0]);
  assert.deepEqual(advanced.state.days[1].activeUpgradeIds, ["U01"]);
  assert.equal(advanced.state.shop.storageCapacity, 150);
});

test("BR21/BR22: multiple same-day upgrades refresh one capitalized closing summary", () => {
  let state = closeDayOne("multiple-upgrades");
  for (const upgrade of upgrades) {
    const result = purchaseUpgrade(state, upgrade.upgradeId);
    assert.equal(result.ok, true);
    state = result.state;
  }
  const summary = state.dailySummaries[0];
  assert.equal(state.shop.cash, 42000);
  assert.equal(state.shop.upgradeBookValue, 450000);
  assert.equal(summary.upgradeCost, 450000);
  assert.equal(summary.cashOutflow, 458000);
  assert.equal(summary.closingCash, 42000);
  assert.equal(summary.operatingProfit, -8000);
  assert.equal(summary.netAssets, 492000);
});

test("BR23: all four approved upgrades activate only on the following day", () => {
  assert.deepEqual(
    upgrades.map(({ upgradeId, cost }) => [upgradeId, cost]),
    [["U01", 80000], ["U02", 100000], ["U03", 150000], ["U04", 120000]]
  );
  for (const upgrade of upgrades) {
    const closing = closeDayOne(`activation-${upgrade.upgradeId}`);
    const purchased = purchaseUpgrade(closing, upgrade.upgradeId);
    assert.equal(purchased.ok, true);
    assert.deepEqual(purchased.state.days[0].activeUpgradeIds, []);
    assert.equal(purchased.state.shop.storageCapacity, 100);
    assert.equal(purchased.state.shop.operatingCost, 8000);
    assert.equal(purchased.purchase.effectiveDay, 2);

    const next = advanceToNextDay(purchased.state);
    assert.equal(next.ok, true);
    assert.deepEqual(next.state.days[1].activeUpgradeIds, [upgrade.upgradeId]);
    assert.equal(getActiveUpgradeIds(next.state.ownedUpgrades, 2).includes(upgrade.upgradeId), true);
    assert.equal(next.state.shop.storageCapacity, upgrade.upgradeId === "U01" ? 150 : 100);
    assert.equal(next.state.shop.operatingCost, upgrade.upgradeId === "U04" ? 5500 : 8000);
  }

  assert.equal(calculateVisitorCount(20, 50, 1, ["U02"]), 23);
  const budget = customers.segments.find((segment) => segment.segmentId === "C01");
  assert.ok(Math.abs(
    calculatePurchaseDecision(budget, 4500, 4500, ["U03"]).purchaseProbability - 0.85
  ) < 1e-12);
  const energyDay = {
    activeUpgradeIds: ["U04"],
    eventApplied: { extraOperatingExpense: 15000 }
  };
  assert.equal(getDailyOperatingExpense(energyDay), 20500);
});

test("AC16/AC35/AC38: invalid, duplicate, debt, phase and Day 30 upgrade actions are rejected atomically", () => {
  const planning = createInitialGameState({ seed: "upgrade-rejections", sessionId: "upgrade-rejections" });
  const beforePlanning = structuredClone(planning);
  assert.equal(purchaseUpgrade(planning, "U01").ok, false);
  assert.deepEqual(planning, beforePlanning);

  const closing = closeDayOne("upgrade-rejections-closing");
  const purchased = purchaseUpgrade(closing, "U01");
  assert.equal(purchased.ok, true);
  const beforeDuplicate = structuredClone(purchased.state);
  assert.equal(purchaseUpgrade(purchased.state, "U01").ok, false);
  assert.deepEqual(purchased.state, beforeDuplicate);
  assert.equal(purchaseUpgrade(purchased.state, "unknown").ok, false);

  const debt = structuredClone(closing);
  debt.shop.outstandingExpenses = 100;
  const beforeDebt = structuredClone(debt);
  assert.equal(purchaseUpgrade(debt, "U01").ok, false);
  assert.deepEqual(debt, beforeDebt);

  const lowCash = structuredClone(closing);
  lowCash.shop.cash = 100;
  const beforeCash = structuredClone(lowCash);
  assert.equal(purchaseUpgrade(lowCash, "U01").ok, false);
  assert.deepEqual(lowCash, beforeCash);

  const day30 = structuredClone(closing);
  day30.shop.currentDay = 30;
  day30.days = Array.from({ length: 30 }, (_, index) => ({
    ...structuredClone(closing.days[0]),
    day: index + 1,
    status: "closed"
  }));
  const beforeDay30 = structuredClone(day30);
  assert.equal(purchaseUpgrade(day30, "U01").ok, false);
  assert.deepEqual(day30, beforeDay30);
});

test("AC37/AC47: event descriptions cover all configured events and a saved daily draw is not rerolled", () => {
  assert.equal(events.length, 7);
  assert.equal(describeEventEffects(events[0]), "No special effects today.");
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E01")), /Visitors -30%/);
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E02")), /Visitors \+50%/);
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E03")), /Supplier costs -15%/);
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E04")), /Supplier costs \+20%/);
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E05")), /Eco Enthusiast 50%/);
  assert.match(describeEventEffects(events.find((event) => event.eventId === "E06")), /฿150.00/);

  const state = closeDayOne("event-refresh");
  const storage = createMemoryStorage();
  assert.equal(saveSnapshot(storage, state).ok, true);
  const restored = loadSnapshot(storage);
  assert.equal(restored.ok, true);
  const firstAdvance = advanceToNextDay(restored.state);
  assert.equal(firstAdvance.ok, true);
  assert.equal(saveSnapshot(storage, firstAdvance.state).ok, true);
  const afterRefresh = loadSnapshot(storage);
  assert.equal(afterRefresh.ok, true);
  assert.equal(afterRefresh.state.shop.activeEventId, firstAdvance.state.shop.activeEventId);
  assert.deepEqual(afterRefresh.state.days[1].eventApplied, firstAdvance.state.days[1].eventApplied);

  const discount = events.find((event) => event.eventId === "E03");
  const discountState = createInitialGameState({ seed: "event-effect" });
  discountState.days[0].eventApplied = snapshotEvent(discount);
  assert.equal(getSupplierUnitCost(discountState, "P01"), 2550);
  assert.equal(calculateVisitorCount(20, 50, events[1].visitorMultiplier, []), 14);
});

test("AC40-AC42: score clamps, rounds and selects the approved rank thresholds", () => {
  const community = calculateFinalScore({
    roi: 0.6,
    packagingAvoidedGrams: 18500,
    reputation: 88,
    upgradeCount: 3,
    financeHistoryComplete: true
  });
  assert.deepEqual(community, {
    ok: true,
    available: true,
    score: 77,
    rank: "Community Champion",
    breakdown: {
      financial: 24,
      environment: 27.75,
      reputation: 17.6,
      development: 7.5
    }
  });

  const minimum = calculateFinalScore({
    roi: -0.2,
    packagingAvoidedGrams: 0,
    reputation: 0,
    upgradeCount: 0,
    financeHistoryComplete: true
  });
  assert.equal(minimum.score, 0);
  assert.equal(minimum.rank, "Learning Journey");
  const maximum = calculateFinalScore({
    roi: 1.5,
    packagingAvoidedGrams: 25000,
    reputation: 100,
    upgradeCount: 4,
    financeHistoryComplete: true
  });
  assert.equal(maximum.score, 100);
  assert.equal(maximum.rank, "Sustainable Tycoon");

  const legacy = calculateFinalScore({
    roi: null,
    packagingAvoidedGrams: 20000,
    reputation: 100,
    upgradeCount: 4,
    financeHistoryComplete: false
  });
  assert.equal(legacy.available, false);
  assert.equal(legacy.score, null);
  assert.equal(legacy.rank, null);
  assert.equal(legacy.breakdown.financial, null);
});

test("BR25: each rank threshold applies at the boundary, not below it", () => {
  const cases = [
    {
      threshold: 25,
      rank: "Small Shop Survivor",
      belowRank: "Learning Journey",
      at: { roi: 0.0875, packagingAvoidedGrams: 0, reputation: 95, upgradeCount: 1 },
      below: { roi: 0.0625, packagingAvoidedGrams: 0, reputation: 95, upgradeCount: 1 }
    },
    {
      threshold: 50,
      rank: "Growing Entrepreneur",
      belowRank: "Small Shop Survivor",
      at: { roi: 0.5, packagingAvoidedGrams: 0, reputation: 100, upgradeCount: 4 },
      below: { roi: 0.475, packagingAvoidedGrams: 0, reputation: 100, upgradeCount: 4 }
    },
    {
      threshold: 75,
      rank: "Community Champion",
      belowRank: "Growing Entrepreneur",
      at: { roi: 0.75, packagingAvoidedGrams: 10000, reputation: 100, upgradeCount: 4 },
      below: { roi: 0.725, packagingAvoidedGrams: 10000, reputation: 100, upgradeCount: 4 }
    },
    {
      threshold: 90,
      rank: "Sustainable Tycoon",
      belowRank: "Community Champion",
      at: { roi: 0.75, packagingAvoidedGrams: 20000, reputation: 100, upgradeCount: 4 },
      below: { roi: 0.725, packagingAvoidedGrams: 20000, reputation: 100, upgradeCount: 4 }
    }
  ];

  for (const { threshold, rank, belowRank, at, below } of cases) {
    const atResult = calculateFinalScore({ ...at, financeHistoryComplete: true });
    const belowResult = calculateFinalScore({ ...below, financeHistoryComplete: true });
    assert.equal(atResult.score, threshold);
    assert.equal(atResult.rank, rank);
    assert.equal(belowResult.score, threshold - 1);
    assert.equal(belowResult.rank, belowRank);
  }
});

function runFullGame(seed) {
  const storage = createMemoryStorage();
  let state = createInitialGameState({ seed, sessionId: `full-run-${seed}` });
  for (let day = 1; day <= gameConfig.durationDays; day += 1) {
    const closed = simulateDailySales(state);
    assert.equal(closed.ok, true);
    state = closed.state;
    assert.equal(saveSnapshot(storage, state).ok, true);
    const restored = loadSnapshot(storage);
    assert.equal(restored.ok, true);
    state = restored.state;
    if (day < gameConfig.durationDays) {
      const advanced = advanceToNextDay(state);
      assert.equal(advanced.ok, true);
      state = advanced.state;
      assert.equal(saveSnapshot(storage, state).ok, true);
      state = loadSnapshot(storage).state;
    }
  }
  return state;
}

test("AC22/AC23: deterministic full 30-day save/restore completes with no Day 31", () => {
  const first = runFullGame("full-run-seed");
  const second = runFullGame("full-run-seed");
  assert.equal(first.shop.phase, "finished");
  assert.equal(first.shop.currentDay, 30);
  assert.equal(first.days.length, 30);
  assert.equal(first.days[29].status, "finalized");
  assert.equal(first.dailySummaries.length, 30);
  assert.equal(advanceToNextDay(first).ok, false);
  assert.equal(purchaseUpgrade(first, "U01").ok, false);

  const firstReport = getFinalReport(first);
  const secondReport = getFinalReport(second);
  assert.ok(firstReport);
  assert.equal(firstReport.financeHistoryComplete, true);
  assert.equal(firstReport.score.available, true);
  assert.ok(firstReport.score.score >= 0 && firstReport.score.score <= 100);
  assert.deepEqual(
    firstReport.dailyTrend.map(({ eventId, revenue, operatingProfit, closingCash }) =>
      ({ eventId, revenue, operatingProfit, closingCash })),
    secondReport.dailyTrend.map(({ eventId, revenue, operatingProfit, closingCash }) =>
      ({ eventId, revenue, operatingProfit, closingCash }))
  );
  assert.equal(firstReport.score.score, secondReport.score.score);
  assert.equal(firstReport.dailyTrend.length, 30);

  const corrupted = structuredClone(first);
  corrupted.financeStartDay = 2;
  const incompleteReport = getFinalReport(corrupted);
  assert.ok(incompleteReport);
  assert.equal(incompleteReport.financeHistoryComplete, false);
  assert.equal(incompleteReport.score.available, false);
  assert.equal(incompleteReport.score.score, null);

  const malformed = structuredClone(first);
  malformed.days[0].visitorCount = null;
  assert.equal(getFinalReport(malformed), null);
});
