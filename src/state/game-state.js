import gameConfig from "../config/game-config.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import { snapshotEvent, drawDailyEvent } from "../engine/event-engine.js";
import { closeDailyFinance } from "../engine/finance-engine.js";
import {
  getActiveUpgradeIds,
  getOperatingCost,
  getStorageCapacity
} from "../engine/upgrade-engine.js";
import { createSeededRng, restoreSeededRng } from "../engine/seeded-rng.js";

export const VALID_PHASES = ["planning", "simulating", "closing", "finished"];

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function createSessionId(seed) {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `session-${String(seed).replace(/[^a-zA-Z0-9_-]/g, "-")}-${Date.now()}`;
}

export function createInitialGameState({ seed = Date.now(), sessionId } = {}) {
  const rng = createSeededRng(seed);
  const now = new Date().toISOString();
  const resolvedSessionId = sessionId || createSessionId(seed);
  const inventory = {};

  for (const product of products) {
    inventory[product.productId] = {
      quantityOnHand: 0,
      inventoryValue: 0,
      sellingPrice: product.marketPrice
    };
  }
  const openingInventory = Object.fromEntries(
    products.map((product) => [product.productId, { quantity: 0, inventoryValue: 0 }])
  );

  return {
    sessionId: resolvedSessionId,
    configVersion: gameConfig.configVersion,
    schemaVersion: gameConfig.schemaVersion,
    createdAt: now,
    updatedAt: now,
    initialSeed: typeof seed === "number" ? seed : String(seed),
    initialCapital: gameConfig.initialCash,
    financeStartDay: 1,
    shop: {
      currentDay: 1,
      phase: "planning",
      cash: gameConfig.initialCash,
      outstandingExpenses: 0,
      reputation: gameConfig.initialReputation,
      storageCapacity: gameConfig.initialCapacity,
      operatingCost: gameConfig.baseOperatingCost,
      upgradeBookValue: 0,
      randomState: {
        algorithm: rng.algorithm,
        algorithmVersion: rng.algorithmVersion,
        state: rng.state
      },
      activeEventId: "E00",
      revision: 1
    },
    inventory,
    ownedUpgrades: [],
    days: [{
      sessionId: resolvedSessionId,
      day: 1,
      eventId: "E00",
      status: "planning",
      openingCash: gameConfig.initialCash,
      openingOutstanding: 0,
      openingInventoryValue: 0,
      openingInventory,
      openingReputation: gameConfig.initialReputation,
      activeUpgradeIds: [],
      baseVisitors: null,
      visitorCount: null,
      eventApplied: {
        visitorMultiplier: 1,
        purchaseCostMultiplier: 1,
        extraOperatingExpense: 0
      }
    }],
    purchases: [],
    visits: [],
    sales: [],
    expensePayments: [],
    dailySummaries: []
  };
}

export function beginShopSimulation(state) {
  if (state.shop.phase !== "planning") {
    return { ok: false, error: "Shop can only open during planning." };
  }

  const next = cloneState(state);
  next.shop.phase = "simulating";
  next.updatedAt = new Date().toISOString();
  next.shop.revision += 1;
  return { ok: true, state: next };
}

export function commitSimulation(state, targetPhase = null) {
  if (state.shop.phase !== "simulating") {
    return { ok: false, error: "No active simulation to commit." };
  }

  const expectedPhase = state.shop.currentDay === gameConfig.durationDays ? "finished" : "closing";
  const requestedPhase = targetPhase || expectedPhase;
  if (requestedPhase !== expectedPhase) {
    return { ok: false, error: "The simulation cannot commit to that phase for this day." };
  }
  const financialClose = closeDailyFinance(state);
  if (!financialClose.ok) {
    return financialClose;
  }
  const next = financialClose.state;
  next.shop.phase = requestedPhase;
  if (!VALID_PHASES.includes(next.shop.phase) || next.shop.phase === "planning" || next.shop.phase === "simulating") {
    return { ok: false, error: "Invalid simulation target phase." };
  }
  next.updatedAt = new Date().toISOString();
  next.shop.revision += 1;
  for (const day of next.days) {
    if (day.day === next.shop.currentDay) {
      day.status = next.shop.phase === "finished" ? "finalized" : "closed";
    }
  }
  return { ok: true, state: next };
}

export function advanceToNextDay(state) {
  if (state.shop.phase !== "closing") {
    return { ok: false, error: "Next day is only available after closing." };
  }
  if (
    state.shop.currentDay >= state.financeStartDay &&
    !state.dailySummaries?.some((summary) => summary.day === state.shop.currentDay)
  ) {
    return { ok: false, error: "The current day must be financially closed before advancing." };
  }
  if (state.shop.currentDay >= gameConfig.durationDays) {
    return { ok: false, error: "The 30-day run is already complete." };
  }

  let rng;
  try {
    rng = restoreSeededRng(state.shop.randomState);
  } catch (error) {
    return { ok: false, error: `Cannot advance with invalid random state: ${error.message}` };
  }
  const selectedEvent = drawDailyEvent(rng);
  if (!selectedEvent.ok) {
    return selectedEvent;
  }

  const next = cloneState(state);
  const completedDay = next.days[next.shop.currentDay - 1];
  if (!completedDay || completedDay.day !== state.shop.currentDay || completedDay.status !== "closed") {
    return { ok: false, error: "The current day is not ready to finalize." };
  }
  completedDay.status = "finalized";
  next.shop.currentDay += 1;
  next.shop.phase = "planning";
  next.shop.activeEventId = selectedEvent.event.eventId;
  next.shop.storageCapacity = getStorageCapacity(next.ownedUpgrades, next.shop.currentDay);
  next.shop.operatingCost = getOperatingCost(next.ownedUpgrades, next.shop.currentDay);
  next.shop.randomState.state = rng.state;
  next.updatedAt = new Date().toISOString();
  next.shop.revision += 1;

  const openingInventory = {};
  for (const [productId, item] of Object.entries(next.inventory)) {
    openingInventory[productId] = {
      quantity: item.quantityOnHand,
      inventoryValue: item.inventoryValue
    };
  }

  next.days.push({
    sessionId: next.sessionId,
    day: next.shop.currentDay,
    eventId: selectedEvent.event.eventId,
    status: "planning",
    openingCash: next.shop.cash,
    openingOutstanding: next.shop.outstandingExpenses,
    openingInventoryValue: Object.values(openingInventory).reduce((sum, item) => sum + item.inventoryValue, 0),
    openingInventory,
    openingReputation: next.shop.reputation,
    activeUpgradeIds: getActiveUpgradeIds(next.ownedUpgrades, next.shop.currentDay),
    baseVisitors: null,
    visitorCount: null,
    eventApplied: snapshotEvent(selectedEvent.event)
  });
  return { ok: true, state: next };
}
