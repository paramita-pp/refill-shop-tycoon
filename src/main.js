import products from "./config/products.json" with { type: "json" };
import {
  getInventoryTotals,
  getPriceBounds,
  getSupplierUnitCost,
  getUnitEconomics,
  purchaseInventory,
  setSellingPrice
} from "./engine/inventory-engine.js";
import { createInitialGameState } from "./state/game-state.js";
import { loadSnapshot, resetGame, saveSnapshot } from "./state/save-manager.js";

const storage = window.localStorage;
const productList = document.querySelector("#product-list");
const purchaseHistory = document.querySelector("#purchase-history");
const status = document.querySelector("#app-status");
const validationMessage = document.querySelector("#validation-message");
const purchaseBlockMessage = document.querySelector("#purchase-block-message");
const stateElements = {
  day: document.querySelector("#current-day"),
  phase: document.querySelector("#current-phase"),
  cash: document.querySelector("#available-cash"),
  outstanding: document.querySelector("#outstanding-expenses"),
  storage: document.querySelector("#storage-usage"),
  inventoryValue: document.querySelector("#inventory-value")
};
let state = null;

function formatBaht(satang) {
  if (!Number.isFinite(satang)) {
    return "N/A";
  }
  const decimals = Number.isInteger(satang) ? 2 : 4;
  return `฿${(satang / 100).toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(satang) ? 2 : 4,
    maximumFractionDigits: decimals
  })}`;
}

function showValidation(message) {
  status.textContent = "";
  validationMessage.textContent = message;
}

function clearValidation() {
  validationMessage.textContent = "";
}

function persistCandidate(candidate, successMessage) {
  const result = saveSnapshot(storage, candidate);
  if (!result.ok) {
    showValidation(result.error);
    return false;
  }
  state = candidate;
  clearValidation();
  status.textContent = successMessage;
  render();
  return true;
}

function renderProduct(product) {
  const item = state?.inventory?.[product.productId] || {
    quantityOnHand: 0,
    inventoryValue: 0,
    sellingPrice: product.marketPrice
  };
  const supplierCost = state
    ? getSupplierUnitCost(state, product.productId)
    : product.baseCost;
  const economics = state ? getUnitEconomics(state, product.productId) : null;
  const averageCost = item.quantityOnHand > 0
    ? item.inventoryValue / item.quantityOnHand
    : null;
  const costBasis = state ? supplierCost : product.baseCost;
  const unitGrossProfit = economics?.unitGrossProfit
    ?? (Number.isFinite(costBasis) ? item.sellingPrice - costBasis : null);
  const belowCost = economics?.belowCost ?? (Number.isFinite(unitGrossProfit) && unitGrossProfit < 0);
  const bounds = getPriceBounds(product.productId);
  const locked = !state || state.shop.phase !== "planning";
  const purchasesBlockedByDebt = state?.shop.outstandingExpenses > 0;

  return `
    <article class="product-card">
      <h3>${product.name}</h3>
      <p class="product-meta">${product.productId} · ${product.category} · sold by ${product.unit}</p>
      <dl class="product-facts">
        <dt>Available quantity</dt><dd>${item.quantityOnHand} ${product.unit}</dd>
        <dt>Supplier cost</dt><dd>${formatBaht(supplierCost)}</dd>
        <dt>Weighted average cost</dt><dd>${averageCost === null ? "N/A" : formatBaht(averageCost)}</dd>
        <dt>Selling price</dt><dd>${formatBaht(item.sellingPrice)}</dd>
        <dt>Unit gross profit</dt><dd>${formatBaht(unitGrossProfit)}</dd>
      </dl>
      ${belowCost
        ? `<p class="below-cost">Below cost warning: this price is allowed, but unit gross profit is negative.</p>`
        : `<p class="cost-warning-note">Cost comparison uses ${averageCost === null ? "current supplier cost" : "weighted average inventory cost"}.</p>`}
      <div class="product-actions">
        <label for="quantity-${product.productId}">Purchase quantity
          <input id="quantity-${product.productId}" data-quantity-for="${product.productId}" type="number" min="1" step="1" value="1" ${locked || purchasesBlockedByDebt ? "disabled" : ""}>
        </label>
        <button type="button" data-action="buy" data-product-id="${product.productId}" ${locked || purchasesBlockedByDebt ? "disabled" : ""}>Buy</button>
        <p class="price-guidance">Allowed price: ฿${bounds.minBaht}–฿${bounds.maxBaht}</p>
        <label for="price-${product.productId}">Selling price (whole baht)
          <input id="price-${product.productId}" data-price-for="${product.productId}" type="number" min="${bounds.minBaht}" max="${bounds.maxBaht}" step="1" value="${item.sellingPrice / 100}" ${locked ? "disabled" : ""}>
        </label>
        <button type="button" data-action="price" data-product-id="${product.productId}" ${locked ? "disabled" : ""}>Update price</button>
      </div>
    </article>
  `;
}

function renderHistory() {
  const transactions = state?.purchases || [];
  purchaseHistory.replaceChildren();
  if (transactions.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "empty-history";
    cell.colSpan = 6;
    cell.textContent = "No purchases recorded.";
    row.append(cell);
    purchaseHistory.append(row);
    return;
  }

  for (const transaction of transactions) {
    const product = products.find((entry) => entry.productId === transaction.productId);
    const row = document.createElement("tr");
    const values = [
      transaction.day,
      product?.name || transaction.productId,
      transaction.quantity,
      formatBaht(transaction.unitCost),
      formatBaht(transaction.purchaseCost),
      transaction.purchaseId
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    purchaseHistory.append(row);
  }
}

function render() {
  const inventoryTotals = state ? getInventoryTotals(state) : { quantity: 0, inventoryValue: 0 };
  stateElements.day.textContent = state ? `${state.shop.currentDay} / 30` : "—";
  stateElements.phase.textContent = state ? state.shop.phase : "—";
  stateElements.cash.textContent = state ? formatBaht(state.shop.cash) : "—";
  stateElements.outstanding.textContent = state ? formatBaht(state.shop.outstandingExpenses) : "—";
  stateElements.storage.textContent = state
    ? `${inventoryTotals.quantity} / ${state.shop.storageCapacity} units`
    : `0 / 100 units`;
  stateElements.inventoryValue.textContent = formatBaht(inventoryTotals.inventoryValue);
  productList.innerHTML = products.map(renderProduct).join("");
  renderHistory();

  if (!state) {
    purchaseBlockMessage.textContent = "Initialize a new game to enable inventory and price actions.";
  } else if (state.shop.phase !== "planning") {
    purchaseBlockMessage.textContent = "Inventory purchasing and price changes are locked outside planning.";
  } else if (state.shop.outstandingExpenses > 0) {
    purchaseBlockMessage.textContent = `Purchases are blocked while ${formatBaht(state.shop.outstandingExpenses)} in expenses remain outstanding. Price changes are still available.`;
  } else {
    purchaseBlockMessage.textContent = "";
  }
}

function startNewGame() {
  const existing = loadSnapshot(storage);
  if (existing.ok && !window.confirm("Replace the existing saved game with a new game?")) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }
  if (!existing.ok && existing.error !== "No save found." && !window.confirm(
    `The existing save could not be loaded (${existing.error}). Replace it with a new game?`
  )) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }

  const initialState = createInitialGameState({ seed: "m02-demo" });
  persistCandidate(initialState, "New game initialized and saved (Day 1, planning).");
}

document.querySelector("#new-game").addEventListener("click", startNewGame);

document.querySelector("#reset-game").addEventListener("click", () => {
  const confirmed = window.confirm("Delete this game's saved state? This cannot be undone.");
  const result = resetGame(storage, { confirmed });
  if (!result.ok) {
    showValidation(result.error);
    return;
  }
  if (result.cancelled) {
    status.textContent = "Reset cancelled. The existing save was kept.";
    return;
  }
  state = null;
  clearValidation();
  status.textContent = "Saved game reset. Initialize a new game state to continue.";
  render();
});

productList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !state) {
    return;
  }

  const productId = button.dataset.productId;
  if (button.dataset.action === "buy") {
    const quantityInput = productList.querySelector(`[data-quantity-for="${productId}"]`);
    const result = purchaseInventory(state, productId, Number(quantityInput.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    const transaction = result.transaction;
    persistCandidate(
      result.state,
      `Purchased ${transaction.quantity} ${getProductLabel(productId)} for ${formatBaht(transaction.purchaseCost)}.`
    );
    return;
  }

  if (button.dataset.action === "price") {
    const priceInput = productList.querySelector(`[data-price-for="${productId}"]`);
    const result = setSellingPrice(state, productId, Number(priceInput.value));
    if (!result.ok) {
      showValidation(result.error);
      return;
    }
    persistCandidate(result.state, `Selling price updated for ${getProductLabel(productId)}.`);
  }
});

function getProductLabel(productId) {
  return products.find((product) => product.productId === productId)?.name || productId;
}

const loaded = loadSnapshot(storage);
if (loaded.ok) {
  state = loaded.state;
  status.textContent = `Saved game restored: Day ${state.shop.currentDay}, ${state.shop.phase}.`;
} else if (loaded.error === "No save found.") {
  status.textContent = "M02 inventory and pricing is ready. Initialize a game to begin.";
} else {
  status.textContent = `Save could not be restored: ${loaded.error}`;
}
render();
