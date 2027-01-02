// Percentages align product IDs with jars in the 1200x480 shop illustration.
const inventoryIndicatorPositions = new Map([
  ["P01", { left: 38.75, top: 41.5 }],
  ["P02", { left: 46, top: 41.5 }],
  ["P03", { left: 54.2, top: 41.5 }],
  ["P04", { left: 62.5, top: 41.5 }],
  ["P05", { left: 70.9, top: 41.5 }],
  ["P06", { left: 40.4, top: 67.5 }]
]);

export function getShopInventoryIndicators(products, inventory) {
  return products.flatMap((product) => {
    const position = inventoryIndicatorPositions.get(product.productId);
    if (!position) {
      return [];
    }
    return [{
      productId: product.productId,
      name: product.name,
      quantity: inventory?.[product.productId]?.quantityOnHand ?? null,
      ...position
    }];
  });
}
