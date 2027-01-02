import test from "node:test";
import assert from "node:assert/strict";
import products from "../src/config/products.json" with { type: "json" };
import { getShopInventoryIndicators } from "../src/ui/shop-scene-model.js";

test("shop stock indicators stay attached to product IDs and their scene positions", () => {
  const inventory = Object.fromEntries(products.map((product, index) => [
    product.productId,
    { quantityOnHand: index + 2 }
  ]));
  const originalInventory = structuredClone(inventory);
  const markers = getShopInventoryIndicators([...products].reverse(), inventory);
  const byProductId = new Map(markers.map((marker) => [marker.productId, marker]));

  assert.deepEqual(products.map((product) => byProductId.get(product.productId)?.quantity), [2, 3, 4, 5, 6, 7]);
  assert.deepEqual(inventory, originalInventory);
  assert.deepEqual(
    products.map((product) => {
      const { left, top } = byProductId.get(product.productId);
      return [product.productId, left, top];
    }),
    [
      ["P01", 38.75, 41.5],
      ["P02", 46, 41.5],
      ["P03", 54.2, 41.5],
      ["P04", 62.5, 41.5],
      ["P05", 70.9, 41.5],
      ["P06", 40.4, 67.5]
    ]
  );
});

test("shop stock indicators remain available before a game starts", () => {
  const markers = getShopInventoryIndicators(products, null);

  assert.equal(markers.length, products.length);
  assert.ok(markers.every((marker) => marker.quantity === null));
});
