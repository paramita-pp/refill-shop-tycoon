import test from "node:test";
import assert from "node:assert/strict";
import products from "../src/config/products.json" with { type: "json" };
import { createInitialGameState } from "../src/state/game-state.js";
import {
  consumeInventory,
  getInventoryTotals,
  getPriceBounds,
  getSupplierUnitCost,
  getUnitEconomics,
  purchaseInventory,
  setSellingPrice
} from "../src/engine/inventory-engine.js";
import { loadSnapshot, SAVE_KEY, saveSnapshot } from "../src/state/save-manager.js";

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

function assertRejectedWithoutMutation(state, action) {
  const original = JSON.stringify(state);
  const result = action(state);
  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(state), original);
}

test("AC02 and REC01-03: purchases update stock, value, cash, and immutable history", () => {
  const state = createInitialGameState({ seed: "purchase", sessionId: "purchase-test" });
  const initialRandomState = structuredClone(state.shop.randomState);
  const result = purchaseInventory(state, "P01", 10);

  assert.equal(result.ok, true);
  assert.equal(result.state.shop.cash, 470000);
  assert.deepEqual(result.state.inventory.P01, {
    quantityOnHand: 10,
    inventoryValue: 30000,
    sellingPrice: 4500
  });
  assert.deepEqual(result.transaction, {
    purchaseId: "purchase-test-purchase-1",
    sessionId: "purchase-test",
    day: 1,
    productId: "P01",
    quantity: 10,
    unitCost: 3000,
    purchaseCost: 30000
  });
  assert.equal(result.state.purchases.length, 1);
  assert.deepEqual(result.state.shop.randomState, initialRandomState);
  assert.deepEqual(state.inventory.P01, { quantityOnHand: 0, inventoryValue: 0, sellingPrice: 4500 });
  assert.equal(state.shop.cash, 500000);

  const totals = getInventoryTotals(result.state);
  assert.deepEqual(totals, { quantity: 10, inventoryValue: 30000 });
  assert.equal(result.state.shop.cash, state.shop.cash - result.transaction.purchaseCost);
  assert.equal(result.state.purchases.reduce((sum, purchase) => sum + purchase.purchaseCost, 0), 30000);
});

test("AC11: repeated purchases retain weighted-average cost in integer satang", () => {
  const initial = createInitialGameState({ seed: "weighted-average" });
  const first = purchaseInventory(initial, "P01", 10);
  assert.equal(first.ok, true);

  const secondStartingState = first.state;
  secondStartingState.days[0].eventApplied.purchaseCostMultiplier = 4 / 3;
  assert.equal(getSupplierUnitCost(secondStartingState, "P01"), 4000);
  const second = purchaseInventory(secondStartingState, "P01", 10);

  assert.equal(second.ok, true);
  assert.equal(second.state.inventory.P01.quantityOnHand, 20);
  assert.equal(second.state.inventory.P01.inventoryValue, 70000);
  assert.equal(getUnitEconomics(second.state, "P01").averageUnitCost, 3500);
  assert.equal(second.state.shop.cash, 430000);
});

test("AC33 and REC02: COGS allocation rounds half up and exhausts remaining value exactly", () => {
  const state = createInitialGameState({ seed: "cogs-allocation" });
  state.shop.phase = "simulating";
  state.inventory.P01.quantityOnHand = 3;
  state.inventory.P01.inventoryValue = 100;
  const initialRandomState = structuredClone(state.shop.randomState);

  const first = consumeInventory(state, "P01", 1);
  assert.equal(first.ok, true);
  assert.equal(first.cogs, 33);
  assert.equal(first.unitCost, 100 / 3);
  const second = consumeInventory(first.state, "P01", 1);
  assert.equal(second.ok, true);
  assert.equal(second.cogs, 34);
  const final = consumeInventory(second.state, "P01", 1);
  assert.equal(final.ok, true);
  assert.equal(final.cogs, 33);
  assert.equal(final.state.inventory.P01.quantityOnHand, 0);
  assert.equal(final.state.inventory.P01.inventoryValue, 0);
  assert.deepEqual(final.state.shop.randomState, initialRandomState);
});

test("AC14 and BR06: active supplier multiplier is applied and satang rounds half up", () => {
  const discounted = createInitialGameState({ seed: "discount" });
  discounted.days[0].eventApplied.purchaseCostMultiplier = 0.85;
  assert.equal(getSupplierUnitCost(discounted, "P01"), 2550);
  const discountedPurchase = purchaseInventory(discounted, "P01", 10);
  assert.equal(discountedPurchase.ok, true);
  assert.equal(discountedPurchase.transaction.unitCost, 2550);
  assert.equal(discountedPurchase.transaction.purchaseCost, 25500);

  const fractional = createInitialGameState({ seed: "half-satang" });
  fractional.days[0].eventApplied.purchaseCostMultiplier = 0.8501666666666667;
  assert.equal(getSupplierUnitCost(fractional, "P01"), 2551);
});

test("AC03, AC04, AC27: rejected purchases preserve state, history, and RNG", () => {
  const insufficientCash = createInitialGameState({ seed: "reject-cash" });
  insufficientCash.shop.cash = 10000;
  assertRejectedWithoutMutation(insufficientCash, (state) => purchaseInventory(state, "P01", 10));

  const insufficientSpace = createInitialGameState({ seed: "reject-space" });
  insufficientSpace.shop.storageCapacity = 2;
  assertRejectedWithoutMutation(insufficientSpace, (state) => purchaseInventory(state, "P01", 3));

  for (const quantity of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    const state = createInitialGameState({ seed: "reject-quantity" });
    assertRejectedWithoutMutation(state, (candidate) => purchaseInventory(candidate, "P01", quantity));
  }

  const invalidProduct = createInitialGameState({ seed: "reject-product" });
  assertRejectedWithoutMutation(invalidProduct, (state) => purchaseInventory(state, "NOPE", 1));

  const indebted = createInitialGameState({ seed: "reject-debt" });
  indebted.shop.outstandingExpenses = 1;
  assertRejectedWithoutMutation(indebted, (state) => purchaseInventory(state, "P01", 1));

  const closing = createInitialGameState({ seed: "reject-phase" });
  closing.shop.phase = "closing";
  assertRejectedWithoutMutation(closing, (state) => purchaseInventory(state, "P01", 1));

  const missingMultiplier = createInitialGameState({ seed: "reject-multiplier" });
  delete missingMultiplier.days[0].eventApplied.purchaseCostMultiplier;
  assertRejectedWithoutMutation(missingMultiplier, (state) => purchaseInventory(state, "P01", 1));
});

test("AC05 and AC06: selling prices enforce whole-baht market bounds", () => {
  const initial = createInitialGameState({ seed: "price-boundaries" });
  assert.deepEqual(getPriceBounds("P01"), { minBaht: 23, maxBaht: 90 });

  for (const price of [-1, 22, 91, 45.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assertRejectedWithoutMutation(initial, (state) => setSellingPrice(state, "P01", price));
  }
  assertRejectedWithoutMutation(initial, (state) => setSellingPrice(state, "NOPE", 45));

  const lowBoundary = setSellingPrice(initial, "P01", 23);
  assert.equal(lowBoundary.ok, true);
  assert.equal(lowBoundary.state.inventory.P01.sellingPrice, 2300);
  assert.equal(getUnitEconomics(lowBoundary.state, "P01").belowCost, true);

  const upperBoundary = setSellingPrice(lowBoundary.state, "P01", 90);
  assert.equal(upperBoundary.ok, true);
  assert.equal(upperBoundary.state.inventory.P01.sellingPrice, 9000);

  const closing = createInitialGameState({ seed: "price-phase" });
  closing.shop.phase = "closing";
  assertRejectedWithoutMutation(closing, (state) => setSellingPrice(state, "P01", 45));
});

test("price changes are allowed with debt, but purchases remain blocked", () => {
  const state = createInitialGameState({ seed: "debt-price" });
  state.shop.outstandingExpenses = 5000;
  const randomState = structuredClone(state.shop.randomState);
  const history = structuredClone(state.purchases);
  const purchase = purchaseInventory(state, "P01", 1);
  assert.equal(purchase.ok, false);

  const price = setSellingPrice(state, "P01", 44);
  assert.equal(price.ok, true);
  assert.equal(price.state.inventory.P01.sellingPrice, 4400);
  assert.equal(price.state.shop.outstandingExpenses, 5000);
  assert.deepEqual(price.state.shop.randomState, randomState);
  assert.deepEqual(price.state.purchases, history);
});

test("AC19: purchases and price adjustments persist through snapshot reload", () => {
  const storage = createMemoryStorage();
  const initial = createInitialGameState({ seed: "persist-inventory" });
  const purchase = purchaseInventory(initial, "P04", 5);
  assert.equal(purchase.ok, true);
  assert.equal(saveSnapshot(storage, purchase.state).ok, true);

  const afterPurchase = loadSnapshot(storage);
  assert.equal(afterPurchase.ok, true);
  assert.equal(afterPurchase.state.inventory.P04.quantityOnHand, 5);
  assert.equal(afterPurchase.state.shop.cash, 480000);
  assert.equal(afterPurchase.state.purchases.length, 1);

  const price = setSellingPrice(afterPurchase.state, "P04", 60);
  assert.equal(price.ok, true);
  assert.equal(saveSnapshot(storage, price.state).ok, true);

  const afterPrice = loadSnapshot(storage);
  assert.equal(afterPrice.ok, true);
  assert.equal(afterPrice.state.inventory.P04.sellingPrice, 6000);
  assert.equal(afterPrice.state.inventory.P04.quantityOnHand, 5);
  assert.equal(afterPrice.state.purchases.length, 1);
});

test("malformed inventory cannot be durably saved", () => {
  const storage = createMemoryStorage();
  const state = createInitialGameState({ seed: "invalid-snapshot" });
  state.inventory.P01.quantityOnHand = 1;

  const result = saveSnapshot(storage, state);
  assert.equal(result.ok, false);
  assert.match(result.error, /invalid inventory for P01/);
  assert.equal(storage.getItem(SAVE_KEY), null);
});

test("catalog contains exactly the six configured GDD products", () => {
  assert.deepEqual(products.map((product) => product.productId), ["P01", "P02", "P03", "P04", "P05", "P06"]);
  for (const product of products) {
    const state = createInitialGameState({ seed: product.productId });
    assert.ok(state.inventory[product.productId]);
    assert.equal(state.inventory[product.productId].sellingPrice, product.marketPrice);
  }
});
