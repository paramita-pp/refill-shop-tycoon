import test from "node:test";
import assert from "node:assert/strict";
import customers from "../src/config/customers.json" with { type: "json" };
import products from "../src/config/products.json" with { type: "json" };
import {
  calculateClosingReputation,
  calculatePurchaseDecision,
  calculateVisitorCount,
  simulateDailySales
} from "../src/engine/sales-engine.js";
import { drawDailyEvent, snapshotEvent } from "../src/engine/event-engine.js";
import { advanceToNextDay, createInitialGameState } from "../src/state/game-state.js";
import { loadSnapshot, SAVE_KEY, saveSnapshot, validateSnapshot } from "../src/state/save-manager.js";
import { setSellingPrice } from "../src/engine/inventory-engine.js";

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

function createStockedState(seed, quantity = 1) {
  const state = createInitialGameState({ seed, sessionId: `sales-${seed}` });
  let openingValue = 0;
  for (const product of products) {
    const inventoryValue = quantity * product.baseCost;
    state.inventory[product.productId] = {
      quantityOnHand: quantity,
      inventoryValue,
      sellingPrice: product.marketPrice
    };
    state.days[0].openingInventory[product.productId] = { quantity, inventoryValue };
    openingValue += inventoryValue;
  }
  state.days[0].openingInventoryValue = openingValue;
  state.initialCapital += openingValue;
  return state;
}

function saleFacts(result) {
  return {
    metrics: result.metrics,
    visits: result.state.visits.map(({ sequence, segmentId, productId, outcome, requestedQuantity, soldQuantity, unmetRequestedUnits }) => ({
      sequence, segmentId, productId, outcome, requestedQuantity, soldQuantity, unmetRequestedUnits
    })),
    sales: result.state.sales.map(({ day, productId, quantity, unitPrice, unitCost, revenue, cogs, wasteSavedGrams }) => ({
      day, productId, quantity, unitPrice, unitCost, revenue, cogs, wasteSavedGrams
    })),
    randomState: result.state.shop.randomState,
    cash: result.state.shop.cash,
    inventory: result.state.inventory,
    reputation: result.state.shop.reputation
  };
}

test("AC26/AC44: a fixed seed reproduces results and retries from the last durable state", () => {
  const retryBase = createStockedState("retry-sales-seed");
  const firstAttempt = simulateDailySales(retryBase);
  const retriedAttempt = simulateDailySales(retryBase);
  assert.equal(firstAttempt.ok, true);
  assert.equal(retriedAttempt.ok, true);
  assert.deepEqual(saleFacts(firstAttempt), saleFacts(retriedAttempt));
  assert.deepEqual(retryBase.visits, []);
  assert.deepEqual(retryBase.sales, []);

  const first = simulateDailySales(createStockedState("fixed-sales-seed"));
  const second = simulateDailySales(createStockedState("fixed-sales-seed"));
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.deepEqual(saleFacts(first), saleFacts(second));
});

test("AC07: no stock records stockout visits and no sales", () => {
  const state = createInitialGameState({ seed: "empty-shop", sessionId: "empty-shop" });
  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.ok(result.metrics.visitors >= 15 && result.metrics.visitors <= 25);
  assert.equal(result.metrics.stockoutVisits, result.metrics.visitors);
  assert.equal(result.metrics.unitsSold, 0);
  assert.equal(result.state.sales.length, 0);
  assert.equal(result.state.shop.reputation, 46);
  assert.ok(result.state.visits.every((visit) => visit.outcome === "stockout"));
});

test("BR14: customers reject a stocked product above every segment's price ceiling", () => {
  const state = createInitialGameState({ seed: "price-rejection", sessionId: "price-rejection" });
  state.inventory.P01.quantityOnHand = 20;
  state.inventory.P01.inventoryValue = 60000;
  state.inventory.P01.sellingPrice = 7000;
  state.days[0].openingInventory.P01 = { quantity: 20, inventoryValue: 60000 };
  state.days[0].openingInventoryValue = 60000;
  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.ok(result.state.visits.some((visit) => visit.outcome === "price_rejected"));
  assert.ok(result.state.visits.every((visit) =>
    visit.productId !== "P01" || visit.outcome === "price_rejected"
  ));
  assert.equal(result.state.sales.length, 0);
});

test("AC08/AC09/AC17 and REC02/REC03/REC06/REC07: sales partially fill stock and reconcile", () => {
  const initial = createStockedState("partial-fill");
  const result = simulateDailySales(initial);
  assert.equal(result.ok, true);
  assert.ok(result.state.visits.some((visit) =>
    visit.outcome === "purchased" && visit.unmetRequestedUnits > 0
  ));
  assert.ok(result.state.visits.some((visit) => visit.outcome === "probability_rejected"));
  assert.ok(result.state.sales.length > 0);

  const buys = result.state.visits.filter((visit) => visit.outcome === "purchased").length;
  assert.equal(result.state.sales.length, buys);
  assert.equal(result.state.visits.length, result.metrics.visitors);
  assert.equal(result.metrics.buyingCustomers + result.metrics.nonBuyingCustomers, result.metrics.visitors);
  assert.equal(
    result.state.sales.reduce((sum, sale) => sum + sale.revenue, 0),
    result.metrics.revenue
  );
  assert.equal(
    result.state.sales.reduce((sum, sale) => sum + sale.cogs, 0),
    result.metrics.cogs
  );
  assert.equal(
    result.state.sales.reduce((sum, sale) => sum + sale.wasteSavedGrams, 0),
    result.metrics.wasteSavedGrams
  );

  for (const product of products) {
    const opening = initial.days[0].openingInventory[product.productId];
    const purchased = initial.purchases
      .filter((purchase) => purchase.day === 1 && purchase.productId === product.productId)
      .reduce((sum, purchase) => sum + purchase.quantity, 0);
    const sold = result.state.sales
      .filter((sale) => sale.productId === product.productId)
      .reduce((sum, sale) => sum + sale.quantity, 0);
    const cogs = result.state.sales
      .filter((sale) => sale.productId === product.productId)
      .reduce((sum, sale) => sum + sale.cogs, 0);
    assert.equal(opening.quantity + purchased - sold, result.state.inventory[product.productId].quantityOnHand);
    assert.equal(opening.inventoryValue - cogs, result.state.inventory[product.productId].inventoryValue);
  }
  assert.equal(
    result.state.shop.cash,
    initial.shop.cash + result.metrics.revenue -
      result.state.expensePayments.reduce((sum, payment) => sum + payment.amount, 0)
  );
});

test("AC09/BR10: each sale snapshots market price, weighted unit cost, revenue, and allocated COGS", () => {
  const state = createInitialGameState({ seed: "rice-ledger", sessionId: "rice-ledger" });
  state.inventory.P01.quantityOnHand = 10;
  state.inventory.P01.inventoryValue = 30000;
  state.days[0].openingInventory.P01 = { quantity: 10, inventoryValue: 30000 };
  state.days[0].openingInventoryValue = 30000;
  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  assert.ok(result.state.sales.length > 0);
  for (const sale of result.state.sales) {
    assert.equal(sale.productId, "P01");
    assert.equal(sale.unitPrice, 4500);
    assert.equal(sale.unitCost, 3000);
    assert.equal(sale.revenue, sale.quantity * 4500);
    assert.equal(sale.cogs, sale.quantity * 3000);
  }
  assert.equal(
    result.metrics.revenue - result.metrics.cogs,
    result.state.sales.reduce((sum, sale) => sum + sale.quantity * 1500, 0)
  );
});

test("AC28/AC29: price ceilings and sensitivity use the approved probabilities", () => {
  const budget = customers.segments.find((segment) => segment.segmentId === "C01");
  const eco = customers.segments.find((segment) => segment.segmentId === "C02");
  assert.equal(calculatePurchaseDecision(budget, 4500, 4500).purchaseProbability, 0.8);
  assert.ok(Math.abs(calculatePurchaseDecision(budget, 5175, 4500).purchaseProbability - 0.608) < 1e-12);
  assert.deepEqual(calculatePurchaseDecision(budget, 5220, 4500), {
    priceRatio: 1.16,
    purchaseProbability: 0,
    priceAccepted: false
  });
  assert.equal(calculatePurchaseDecision(eco, 6500, 6500, ["U03"]).purchaseProbability, 0.9);
  assert.equal(calculatePurchaseDecision(eco, 9750, 6500, ["U03"]).priceAccepted, true);
});

test("AC13/AC30/AC31/AC32/AC25: demand, reputation thresholds, clamps, and zero-visitors", () => {
  assert.equal(calculateVisitorCount(20, 50, 0.7), 14);
  assert.equal(calculateVisitorCount(25, 100, 1.5, ["U02"]), 65);
  assert.equal(calculateVisitorCount(25, 100, 100, ["U02"]), 100);
  assert.equal(calculateClosingReputation(50, 40, 30, 100), 51);
  assert.equal(calculateClosingReputation(50, 70, 30, 100), 52);
  assert.equal(calculateClosingReputation(50, 69, 31, 100), 49);
  assert.equal(calculateClosingReputation(99, 80, 0, 100), 100);
  assert.equal(calculateClosingReputation(1, 0, 31, 100), 0);
  assert.equal(calculateClosingReputation(50, 0, 0, 0), 50);
});

test("AC18/AC20: committed sales cannot be simulated twice and save restores records", () => {
  const original = createStockedState("save-sales");
  const result = simulateDailySales(original);
  assert.equal(result.ok, true);
  const committedRandomState = structuredClone(result.state.shop.randomState);
  const repeated = simulateDailySales(result.state);
  assert.equal(repeated.ok, false);
  assert.deepEqual(result.state.shop.randomState, committedRandomState);
  assert.deepEqual(original.visits, []);
  assert.deepEqual(original.sales, []);

  const storage = createMemoryStorage();
  assert.equal(saveSnapshot(storage, result.state).ok, true);
  const restored = loadSnapshot(storage);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.state.visits, result.state.visits);
  assert.deepEqual(restored.state.sales, result.state.sales);
  assert.deepEqual(restored.state.shop.randomState, result.state.shop.randomState);
  const corrupted = JSON.parse(storage.getItem(SAVE_KEY));
  corrupted.state.sales[0].revenue += 1;
  assert.equal(validateSnapshot(corrupted).ok, false);
});

test("AC48: an action during a non-planning phase is rejected without mutation", () => {
  const state = createStockedState("invalid-phase");
  state.shop.phase = "simulating";
  const before = structuredClone(state);
  const result = simulateDailySales(state);
  assert.equal(result.ok, false);
  assert.deepEqual(state, before);
});

test("BR15/BR18: sale receipts settle prior outstanding expenses without negative cash", () => {
  const state = createStockedState("save-sales");
  state.shop.cash = 0;
  state.shop.outstandingExpenses = 5000;
  state.days[0].openingCash = 0;
  state.days[0].openingOutstanding = 5000;
  const result = simulateDailySales(state);
  assert.equal(result.ok, true);
  const receiptPaid = result.state.expensePayments
    .filter((payment) => payment.day === 1 && payment.source === "sale_receipt")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const closePaid = result.state.expensePayments
    .filter((payment) => payment.day === 1 && payment.source === "day_close")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const paid = receiptPaid + closePaid;
  assert.ok(paid > 0);
  assert.equal(receiptPaid, Math.min(5000, result.metrics.revenue));
  assert.equal(
    closePaid,
    Math.min(
      Math.max(0, result.metrics.revenue - receiptPaid),
      result.state.dailySummaries[0].operatingExpenses
    )
  );
  assert.equal(result.state.shop.cash, result.metrics.revenue - paid);
  assert.equal(
    result.state.shop.outstandingExpenses,
    5000 + result.state.dailySummaries[0].operatingExpenses - paid
  );
  assert.ok(result.state.shop.cash >= 0);
});

test("AC37: advancing a closed day deterministically selects and snapshots one event", () => {
  const firstDay = simulateDailySales(createInitialGameState({
    seed: "event-transition",
    sessionId: "event-transition"
  }));
  assert.equal(firstDay.ok, true);
  const nextOne = advanceToNextDay(firstDay.state);
  const nextTwo = advanceToNextDay(firstDay.state);
  assert.equal(nextOne.ok, true);
  assert.equal(nextTwo.ok, true);
  assert.equal(nextOne.state.shop.activeEventId, nextTwo.state.shop.activeEventId);
  assert.deepEqual(nextOne.state.days[1].eventApplied, nextTwo.state.days[1].eventApplied);
  assert.equal(nextOne.state.days[1].eventId, nextOne.state.shop.activeEventId);
  assert.notDeepEqual(nextOne.state.shop.randomState, firstDay.state.shop.randomState);
});

test("AC46: later price changes cannot rewrite a completed sale's price or revenue", () => {
  const firstDay = simulateDailySales(createStockedState("price-snapshot"));
  assert.equal(firstDay.ok, true);
  assert.ok(firstDay.state.sales.length > 0);
  const firstSale = structuredClone(firstDay.state.sales[0]);
  const nextDay = advanceToNextDay(firstDay.state);
  assert.equal(nextDay.ok, true);
  const currentPriceBaht = nextDay.state.inventory[firstSale.productId].sellingPrice / 100;
  const updatedPrice = currentPriceBaht === 90 ? currentPriceBaht - 1 : currentPriceBaht + 1;
  const changed = setSellingPrice(nextDay.state, firstSale.productId, updatedPrice);
  assert.equal(changed.ok, true);
  assert.deepEqual(changed.state.sales[0], firstSale);
});

test("BR11/BR13: Green Awareness event snapshot preserves its approved customer mix", () => {
  const selected = drawDailyEvent({ next: () => ({ value: 0.94 }) });
  assert.equal(selected.ok, true);
  assert.equal(selected.event.eventId, "E05");
  assert.deepEqual(snapshotEvent(selected.event).customerMixOverride, {
    C01: 0.3,
    C02: 0.5,
    C03: 0.2
  });
});
