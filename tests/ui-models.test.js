import test from "node:test";
import assert from "node:assert/strict";
import { getHistoryRecords, filterHistoryRecords, paginateRecords } from "../src/ui/history-model.js";
import { APP_VIEWS, getScreenState, getViewFromHash } from "../src/ui/navigation-model.js";
import { applyRestock, previewRestock } from "../src/ui/restock-model.js";
import { createInitialGameState } from "../src/state/game-state.js";

test("UI navigation resolves five views and follows gameplay phase actions", () => {
  assert.deepEqual(APP_VIEWS.map((view) => view.id), [
    "shop", "inventory", "finance", "upgrades", "history"
  ]);
  assert.equal(getViewFromHash("#finance"), "finance");
  assert.equal(getViewFromHash("#unknown"), "shop");

  const planning = getScreenState({ shop: { phase: "planning" } }, "inventory");
  assert.equal(planning.activeView, "inventory");
  assert.equal(planning.canOpenShop, true);
  assert.equal(planning.canAdvanceDay, false);
  assert.equal(planning.showDailyResults, false);

  const closing = getScreenState({ shop: { phase: "closing" } }, "shop");
  assert.equal(closing.canOpenShop, false);
  assert.equal(closing.canAdvanceDay, true);
  assert.equal(closing.showDailyResults, true);

  const finished = getScreenState({ shop: { phase: "finished" } }, "history");
  assert.equal(finished.activeView, "history");
  assert.equal(finished.showFinalReport, true);
});

test("history records filter by day/product/segment and sort newest first", () => {
  const state = {
    sales: [
      { saleId: "sale-1", visitId: "visit-1", day: 1, productId: "P01", quantity: 1, unitPrice: 4500, revenue: 4500, cogs: 3000, wasteSavedGrams: 15 },
      { saleId: "sale-2", visitId: "visit-2", day: 2, productId: "P02", quantity: 2, unitPrice: 6500, revenue: 13000, cogs: 9000, wasteSavedGrams: 30 },
      { saleId: "sale-3", visitId: "visit-3", day: 2, productId: "P01", quantity: 1, unitPrice: 4500, revenue: 4500, cogs: 3000, wasteSavedGrams: 15 }
    ],
    visits: [
      { visitId: "visit-1", day: 1, sequence: 2, productId: "P01", segmentId: "C01", outcome: "purchased", requestedQuantity: 1, soldQuantity: 1, unmetRequestedUnits: 0 },
      { visitId: "visit-2", day: 2, sequence: 4, productId: "P02", segmentId: "C02", outcome: "purchased", requestedQuantity: 2, soldQuantity: 2, unmetRequestedUnits: 0 },
      { visitId: "visit-3", day: 2, sequence: 8, productId: "P01", segmentId: "C02", outcome: "purchased", requestedQuantity: 1, soldQuantity: 1, unmetRequestedUnits: 0 }
    ]
  };
  const records = getHistoryRecords(state, "sales");
  assert.deepEqual(records.map((record) => record.technicalId), ["sale-3", "sale-2", "sale-1"]);
  assert.deepEqual(
    filterHistoryRecords(records, { day: "2", productId: "P01", segmentId: "C02" })
      .map((record) => record.technicalId),
    ["sale-3"]
  );
  assert.deepEqual(
    filterHistoryRecords(records, { segmentId: "C01" }).map((record) => record.technicalId),
    ["sale-1"]
  );
});

test("history pagination defaults to ten and clamps after filtering", () => {
  const records = Array.from({ length: 24 }, (_, index) => ({ day: 24 - index, id: index }));
  const firstPage = paginateRecords(records);
  assert.equal(firstPage.pageSize, 10);
  assert.equal(firstPage.totalPages, 3);
  assert.equal(firstPage.items.length, 10);
  const lastPage = paginateRecords(records, 99);
  assert.equal(lastPage.page, 3);
  assert.equal(lastPage.items.length, 4);
  const empty = paginateRecords([]);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.totalRecords, 0);
});

test("30-day history remains newest-first and paginated without dropping records", () => {
  const visits = [];
  const sales = [];
  for (let day = 1; day <= 30; day += 1) {
    for (let sequence = 1; sequence <= 12; sequence += 1) {
      const visitId = `visit-${day}-${sequence}`;
      const productId = `P0${((sequence - 1) % 6) + 1}`;
      visits.push({
        visitId,
        day,
        sequence,
        productId,
        segmentId: `C0${((sequence - 1) % 3) + 1}`,
        outcome: sequence <= 3 ? "purchased" : "no_purchase",
        requestedQuantity: 1,
        soldQuantity: sequence <= 3 ? 1 : 0,
        unmetRequestedUnits: 0
      });
      if (sequence <= 3) {
        sales.push({
          saleId: `sale-${day}-${sequence}`,
          visitId,
          day,
          productId,
          quantity: 1,
          unitPrice: 4500,
          revenue: 4500,
          cogs: 3000,
          wasteSavedGrams: 15
        });
      }
    }
  }
  const state = { visits, sales };
  const salesHistory = getHistoryRecords(state, "sales");
  const firstSalesPage = paginateRecords(salesHistory);
  assert.equal(salesHistory.length, 90);
  assert.equal(firstSalesPage.items.length, 10);
  assert.equal(firstSalesPage.items[0].day, 30);
  assert.equal(firstSalesPage.totalPages, 9);
  assert.equal(
    filterHistoryRecords(salesHistory, { day: "30", productId: "P01", segmentId: "C01" }).length,
    1
  );
  const visitsHistory = getHistoryRecords(state, "visits");
  assert.equal(visitsHistory.length, 360);
  assert.equal(paginateRecords(visitsHistory).items.length, 10);
  assert.equal(paginateRecords(visitsHistory).totalPages, 36);
});

test("Quick Restock previews exact cash/capacity and applies validated purchases atomically", () => {
  const state = createInitialGameState({ seed: "quick-restock", sessionId: "quick-restock" });
  const quantities = { P01: 2, P02: 1 };
  const preview = previewRestock(state, quantities);
  assert.equal(preview.ok, true);
  assert.equal(preview.totalCost, 10500);
  assert.equal(preview.remainingCash, 489500);
  assert.equal(preview.remainingCapacity, 97);

  const result = applyRestock(state, quantities);
  assert.equal(result.ok, true);
  assert.equal(result.transactions.length, 2);
  assert.equal(result.state.shop.cash, 489500);
  assert.equal(result.state.inventory.P01.quantityOnHand, 2);
  assert.equal(result.state.inventory.P02.quantityOnHand, 1);
  assert.equal(state.shop.cash, 500000);
  assert.equal(state.purchases.length, 0);

  const tooLarge = previewRestock(state, { P01: 101 });
  assert.equal(tooLarge.ok, false);
  assert.ok(tooLarge.remainingCapacity < 0);
  const rejected = applyRestock(state, { P01: 101 });
  assert.equal(rejected.ok, false);
  assert.equal(state.shop.cash, 500000);
  assert.equal(state.purchases.length, 0);
});

test("Quick Restock never exposes a partially applied batch if a later validated operation fails", () => {
  const state = createInitialGameState({ seed: "quick-restock-atomic", sessionId: "quick-restock-atomic" });
  state.purchases = [{ purchaseId: "quick-restock-atomic-purchase-3" }];
  const before = structuredClone(state);

  const result = applyRestock(state, { P01: 1, P02: 1 });
  assert.equal(result.ok, false);
  assert.match(result.error, /duplicate transaction ID/);
  assert.deepEqual(state, before);
  assert.equal(Object.hasOwn(result, "state"), false);
});
