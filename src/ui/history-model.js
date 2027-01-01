import customers from "../config/customers.json" with { type: "json" };
import products from "../config/products.json" with { type: "json" };
import upgrades from "../config/upgrades.json" with { type: "json" };

const productNames = new Map(products.map((product) => [product.productId, product.name]));
const segmentNames = new Map(customers.segments.map((segment) => [segment.segmentId, segment.name]));
const upgradeNames = new Map(upgrades.map((upgrade) => [upgrade.upgradeId, upgrade.name]));

export const HISTORY_TABS = [
  { id: "sales", label: "Sales" },
  { id: "purchases", label: "Purchases" },
  { id: "visits", label: "Customer visits" },
  { id: "payments", label: "Expense payments" },
  { id: "upgrades", label: "Upgrades" }
];

function orderedRecords(records, category) {
  return records.map((record, index) => ({
    ...record,
    category,
    order: index
  })).sort((left, right) =>
    right.day - left.day ||
    (right.sequence ?? right.order) - (left.sequence ?? left.order)
  );
}

export function getHistoryRecords(state, category) {
  if (!state) {
    return [];
  }
  if (category === "sales") {
    const visitsById = new Map((state.visits || []).map((visit) => [visit.visitId, visit]));
    return orderedRecords((state.sales || []).map((sale) => {
      const visit = visitsById.get(sale.visitId);
      return {
        ...sale,
        segmentId: visit?.segmentId ?? null,
        headline: `${productNames.get(sale.productId) || sale.productId} · ${sale.quantity} units`,
        details: [
          ["Customer segment", segmentNames.get(visit?.segmentId) || "Not recorded"],
          ["Unit price", sale.unitPrice],
          ["Revenue", sale.revenue],
          ["Cost of goods sold", sale.cogs],
          ["Estimated packaging avoided", `${sale.wasteSavedGrams} g`]
        ],
        technicalId: sale.saleId,
        sequence: visit?.sequence
      };
    }), category);
  }
  if (category === "purchases") {
    return orderedRecords((state.purchases || []).map((purchase) => ({
      ...purchase,
      headline: `${productNames.get(purchase.productId) || purchase.productId} · ${purchase.quantity} units`,
      details: [
        ["Quantity", purchase.quantity],
        ["Unit cost", purchase.unitCost],
        ["Purchase total", purchase.purchaseCost]
      ],
      technicalId: purchase.purchaseId
    })), category);
  }
  if (category === "visits") {
    return orderedRecords((state.visits || []).map((visit) => ({
      ...visit,
      headline: `${segmentNames.get(visit.segmentId) || visit.segmentId} · ${productNames.get(visit.productId) || visit.productId}`,
      details: [
        ["Outcome", visit.outcome.replaceAll("_", " ")],
        ["Requested quantity", visit.requestedQuantity ?? "Not requested"],
        ["Sold quantity", visit.soldQuantity],
        ["Unmet units", visit.unmetRequestedUnits]
      ],
      technicalId: visit.visitId
    })), category);
  }
  if (category === "payments") {
    return orderedRecords((state.expensePayments || []).map((payment) => ({
      ...payment,
      headline: payment.source === "sale_receipt" ? "Payment from sale receipt" : "Closing expense payment",
      details: [
        ["Payment source", payment.source.replaceAll("_", " ")],
        ["Amount paid", payment.amount],
        ...(payment.visitId ? [["Related customer visit", payment.visitId]] : [])
      ],
      technicalId: payment.paymentId
    })), category);
  }
  if (category === "upgrades") {
    return orderedRecords((state.ownedUpgrades || []).map((purchase) => ({
      ...purchase,
      day: purchase.purchasedDay,
      headline: upgradeNames.get(purchase.upgradeId) || purchase.upgradeId,
      details: [
        ["Purchase price", purchase.purchaseCost],
        ["Activation day", purchase.effectiveDay]
      ],
      technicalId: `${purchase.sessionId}-${purchase.upgradeId}`
    })), category);
  }
  return [];
}

export function filterHistoryRecords(records, filters = {}) {
  const selectedDay = filters.day === undefined || filters.day === "" || filters.day === "all"
    ? null
    : Number(filters.day);
  return records.filter((record) =>
    (selectedDay === null || record.day === selectedDay) &&
    (!filters.productId || record.productId === filters.productId) &&
    (!filters.segmentId || record.segmentId === filters.segmentId)
  );
}

export function paginateRecords(records, requestedPage = 1, pageSize = 10) {
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 10;
  const totalPages = Math.max(1, Math.ceil(records.length / size));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.min(totalPages, Math.max(1, requestedPage))
    : 1;
  const start = (page - 1) * size;
  return {
    items: records.slice(start, start + size),
    page,
    pageSize: size,
    totalPages,
    totalRecords: records.length
  };
}
