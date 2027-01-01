import test from "node:test";
import assert from "node:assert/strict";
import gameConfig from "../src/config/game-config.json" with { type: "json" };
import products from "../src/config/products.json" with { type: "json" };
import customers from "../src/config/customers.json" with { type: "json" };
import events from "../src/config/events.json" with { type: "json" };
import {
  advanceToNextDay,
  beginShopSimulation,
  commitSimulation,
  createInitialGameState
} from "../src/state/game-state.js";
import { createSeededRng, restoreSeededRng } from "../src/engine/seeded-rng.js";
import {
  loadSnapshot,
  resetGame,
  SAVE_KEY,
  saveSnapshot,
  validateSnapshot
} from "../src/state/save-manager.js";

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    }
  };
}

test("AC01: a new game initializes the approved Day 1 state", () => {
  const state = createInitialGameState({ seed: "ac01", sessionId: "test-session" });
  const expectedMarketPrices = {
    P01: 4500,
    P02: 6500,
    P03: 8000,
    P04: 6500,
    P05: 4500,
    P06: 6000
  };

  assert.equal(state.shop.currentDay, 1);
  assert.equal(state.shop.phase, "planning");
  assert.equal(state.shop.cash, 500000);
  assert.equal(state.shop.outstandingExpenses, 0);
  assert.equal(state.shop.reputation, 50);
  assert.equal(state.shop.storageCapacity, 100);
  assert.equal(state.shop.upgradeBookValue, 0);
  assert.equal(state.shop.activeEventId, "E00");
  assert.deepEqual(state.ownedUpgrades, []);
  assert.equal(state.initialCapital, 500000);

  for (const product of products) {
    assert.equal(product.marketPrice, expectedMarketPrices[product.productId]);
    assert.equal(state.inventory[product.productId].quantityOnHand, 0);
    assert.equal(state.inventory[product.productId].inventoryValue, 0);
    assert.equal(state.inventory[product.productId].sellingPrice, product.marketPrice);
    assert.deepEqual(state.days[0].openingInventory[product.productId], {
      quantity: 0,
      inventoryValue: 0
    });
  }
  assert.equal(Object.keys(state.inventory).length, products.length);
  assert.equal(Object.keys(state.days[0].openingInventory).length, products.length);
});

test("AC47: master probability distributions sum to 1", () => {
  const segmentMix = customers.segments.reduce((sum, segment) => sum + segment.mix, 0);
  const eventProbability = events.reduce((sum, event) => sum + event.probability, 0);
  assert.ok(Math.abs(segmentMix - 1) < 1e-12);
  assert.ok(Math.abs(eventProbability - 1) < 1e-12);

  for (const segment of customers.segments) {
    const preferenceTotal = Object.values(customers.preferences[segment.segmentId])
      .reduce((sum, weight) => sum + weight, 0);
    assert.ok(Math.abs(preferenceTotal - 1) < 1e-12);
  }

  const greenEvent = events.find((event) => event.eventId === "E05");
  const mixTotal = Object.values(greenEvent.customerMixOverride)
    .reduce((sum, weight) => sum + weight, 0);
  assert.ok(Math.abs(mixTotal - 1) < 1e-12);
});

test("AC26: identical seeds and the same restored RNG state produce identical draws", () => {
  const first = createSeededRng("shared-seed");
  const second = createSeededRng("shared-seed");
  const initialState = first.state;
  const sequenceOne = Array.from({ length: 20 }, () => first.next().value);
  const sequenceTwo = Array.from({ length: 20 }, () => second.next().value);
  assert.deepEqual(sequenceOne, sequenceTwo);

  const restored = restoreSeededRng({ algorithm: "mulberry32", algorithmVersion: 1, state: initialState });
  assert.equal(restored.next().value, sequenceOne[0]);
});

test("phase transitions reject repeats and never advance beyond Day 30", () => {
  let state = createInitialGameState({ seed: 42 });
  const opened = beginShopSimulation(state);
  assert.equal(opened.ok, true);
  assert.equal(opened.state.shop.phase, "simulating");
  assert.equal(beginShopSimulation(opened.state).ok, false);

  const closed = commitSimulation(opened.state);
  assert.equal(closed.ok, true);
  assert.equal(closed.state.shop.phase, "closing");
  assert.equal(commitSimulation(closed.state).ok, false);

  const next = advanceToNextDay(closed.state);
  assert.equal(next.ok, true);
  assert.equal(next.state.shop.currentDay, 2);
  assert.equal(next.state.shop.phase, "planning");
  assert.deepEqual(Object.keys(next.state.days[1].openingInventory).sort(), products.map((product) => product.productId).sort());

  state = createInitialGameState({ seed: 42 });
  const firstDay = state.days[0];
  state.days = Array.from({ length: 30 }, (_, index) => ({
    ...JSON.parse(JSON.stringify(firstDay)),
    day: index + 1,
    status: index === 29 ? "planning" : "closed"
  }));
  state.shop.currentDay = 30;
  state.financeStartDay = 30;
  const finalOpen = beginShopSimulation(state);
  const finalResult = commitSimulation(finalOpen.state);
  assert.equal(finalResult.ok, true);
  assert.equal(finalResult.state.shop.phase, "finished");
  assert.equal(advanceToNextDay(finalResult.state).ok, false);
});

test("AC18: simulation commit is one-way and a repeat opening is rejected", () => {
  const initial = createInitialGameState({ seed: "double-click" });
  const opened = beginShopSimulation(initial);
  const closed = commitSimulation(opened.state);

  assert.equal(closed.ok, true);
  assert.equal(closed.state.shop.phase, "closing");
  assert.equal(closed.state.shop.revision, initial.shop.revision + 2);
  assert.equal(beginShopSimulation(closed.state).ok, false);
});

test("AC19/AC20: save and reload restores planning or closing state", () => {
  const storage = createMemoryStorage();
  const planning = createInitialGameState({ seed: "save" });
  assert.equal(saveSnapshot(storage, planning).ok, true);

  const planningReload = loadSnapshot(storage);
  assert.equal(planningReload.ok, true);
  assert.equal(planningReload.snapshot.state.shop.phase, "planning");

  const opened = beginShopSimulation(planningReload.snapshot.state);
  const closing = commitSimulation(opened.state);
  assert.equal(saveSnapshot(storage, closing.state).ok, true);

  const closingReload = loadSnapshot(storage);
  assert.equal(closingReload.ok, true);
  assert.equal(closingReload.snapshot.state.shop.phase, "closing");
});

test("saved RNG state resumes at the same next draw after reload", () => {
  const storage = createMemoryStorage();
  const state = createInitialGameState({ seed: "persisted-rng" });
  const rng = restoreSeededRng(state.shop.randomState);
  rng.next();
  state.shop.randomState.state = rng.state;
  assert.equal(saveSnapshot(storage, state).ok, true);

  const expectedNextDraw = rng.next().value;
  const restored = loadSnapshot(storage);
  assert.equal(restored.ok, true);
  const resumedRng = restoreSeededRng(restored.state.shop.randomState);
  assert.equal(resumedRng.next().value, expectedNextDraw);
});

test("AC24: reset cancellation preserves data and confirmation clears it", () => {
  const storage = createMemoryStorage();
  const state = createInitialGameState({ seed: "reset" });
  assert.equal(saveSnapshot(storage, state).ok, true);

  const cancelled = resetGame(storage, { confirmed: false });
  assert.deepEqual(cancelled, { ok: true, cancelled: true });
  assert.equal(loadSnapshot(storage).ok, true);

  const reset = resetGame(storage, { confirmed: true });
  assert.deepEqual(reset, { ok: true, cancelled: false });
  assert.equal(storage.getItem(SAVE_KEY), null);
  assert.equal(loadSnapshot(storage).ok, false);
});

test("AC43: malformed and unsupported snapshots are rejected without reset", () => {
  const storage = createMemoryStorage();
  storage.setItem(SAVE_KEY, "{bad json");
  const malformed = loadSnapshot(storage);
  assert.equal(malformed.ok, false);
  assert.match(malformed.error, /Malformed JSON save/);
  assert.equal(storage.getItem(SAVE_KEY), "{bad json");

  const unsupported = validateSnapshot({
    format: "refill-shop-tycoon",
    configVersion: "old",
    schemaVersion: gameConfig.schemaVersion,
    state: {}
  });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.error, /configuration/i);

  const state = createInitialGameState({ seed: "bad-rng" });
  state.shop.randomState.algorithm = "unknown";
  const badRng = validateSnapshot({
    format: "refill-shop-tycoon",
    configVersion: state.configVersion,
    schemaVersion: state.schemaVersion,
    state
  });
  assert.equal(badRng.ok, false);
  assert.match(badRng.error, /random generator/i);

  const failingStorage = {
    setItem() {
      throw new Error("quota exceeded");
    }
  };
  const failedSave = saveSnapshot(failingStorage, createInitialGameState({ seed: "save-failure" }));
  assert.equal(failedSave.ok, false);
  assert.match(failedSave.error, /Save failed: quota exceeded/);
});
