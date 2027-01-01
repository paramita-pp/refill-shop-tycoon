import gameConfig from "../config/game-config.json" with { type: "json" };
import upgrades from "../config/upgrades.json" with { type: "json" };
import { includeUpgradePurchaseInSummary } from "./finance-engine.js";

function invalid(error) {
  return { ok: false, error };
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function activeUpgradeRecords(ownedUpgrades, day) {
  if (!Array.isArray(ownedUpgrades)) {
    return [];
  }
  const activeIds = new Set(
    ownedUpgrades
      .filter((record) => record.effectiveDay <= day)
      .map((record) => record.upgradeId)
  );
  return upgrades.filter((upgrade) => activeIds.has(upgrade.upgradeId));
}

export function getActiveUpgradeIds(ownedUpgrades, day) {
  return activeUpgradeRecords(ownedUpgrades, day).map((upgrade) => upgrade.upgradeId);
}

export function getStorageCapacity(ownedUpgrades, day) {
  const shelving = activeUpgradeRecords(ownedUpgrades, day)
    .filter((upgrade) => upgrade.effectType === "capacity")
    .reduce((total, upgrade) => total + upgrade.effectValue, 0);
  return gameConfig.initialCapacity + shelving;
}

export function getOperatingCost(ownedUpgrades, day) {
  const reduction = activeUpgradeRecords(ownedUpgrades, day)
    .filter((upgrade) => upgrade.effectType === "operatingCost")
    .reduce((total, upgrade) => total + upgrade.effectValue, 0);
  return gameConfig.baseOperatingCost - reduction;
}

export function describeUpgradeEffect(upgrade) {
  if (!upgrade) {
    return "Unknown upgrade effect.";
  }
  switch (upgrade.effectType) {
    case "capacity":
      return `Adds ${upgrade.effectValue} storage units starting the next day.`;
    case "visitors":
      return `Increases visitors by ${Math.round((upgrade.effectValue - 1) * 100)}% starting the next day.`;
    case "purchaseProbability":
      return `Adds ${Math.round(upgrade.effectValue * 100)} percentage points to purchase probability starting the next day.`;
    case "operatingCost":
      return `Reduces daily base operating expense by ฿${(upgrade.effectValue / 100).toFixed(2)} starting the next day.`;
    default:
      return "Unknown upgrade effect.";
  }
}

export function purchaseUpgrade(state, upgradeId) {
  if (
    !state?.shop ||
    typeof state.sessionId !== "string" ||
    !Array.isArray(state.days) ||
    !Array.isArray(state.ownedUpgrades) ||
    !Array.isArray(state.dailySummaries)
  ) {
    return invalid("Game state is malformed.");
  }
  if (state.shop.phase !== "closing") {
    return invalid("Upgrades can only be purchased during closing.");
  }
  if (
    !Number.isInteger(state.shop.currentDay) ||
    state.shop.currentDay < 1 ||
    state.shop.currentDay >= gameConfig.durationDays
  ) {
    return invalid("Upgrades cannot be purchased after Day 29.");
  }
  if (
    !Number.isSafeInteger(state.shop.revision) ||
    state.shop.revision < 0 ||
    state.shop.revision === Number.MAX_SAFE_INTEGER
  ) {
    return invalid("Shop revision is invalid.");
  }
  const day = state.days[state.shop.currentDay - 1];
  if (!day || day.day !== state.shop.currentDay || day.status !== "closed") {
    return invalid("The current day is not eligible for an upgrade purchase.");
  }
  const upgrade = upgrades.find((entry) => entry.upgradeId === upgradeId);
  if (!upgrade) {
    return invalid("Select a valid upgrade.");
  }
  if (state.ownedUpgrades.some((entry) => entry?.upgradeId === upgradeId)) {
    return invalid("This upgrade has already been purchased.");
  }
  const knownUpgrades = new Map(upgrades.map((entry) => [entry.upgradeId, entry]));
  const ownedIds = new Set();
  let recordedBookValue = 0;
  for (const purchase of state.ownedUpgrades) {
    const recordedUpgrade = purchase && knownUpgrades.get(purchase.upgradeId);
    if (
      !purchase ||
      !recordedUpgrade ||
      ownedIds.has(purchase.upgradeId) ||
      purchase.purchaseCost !== recordedUpgrade.cost ||
      !Number.isSafeInteger(recordedBookValue + purchase.purchaseCost)
    ) {
      return invalid("Upgrade history is invalid.");
    }
    ownedIds.add(purchase.upgradeId);
    recordedBookValue += purchase.purchaseCost;
  }
  if (!Number.isSafeInteger(state.shop.cash) || state.shop.cash < 0) {
    return invalid("Available cash is invalid.");
  }
  if (!Number.isSafeInteger(state.shop.outstandingExpenses) || state.shop.outstandingExpenses < 0) {
    return invalid("Outstanding expenses are invalid.");
  }
  if (state.shop.outstandingExpenses > 0) {
    return invalid("Upgrades are unavailable while outstanding expenses remain.");
  }
  if (state.shop.cash < upgrade.cost) {
    return invalid("Insufficient cash for this upgrade.");
  }
  if (
    !Number.isSafeInteger(state.shop.upgradeBookValue) ||
    state.shop.upgradeBookValue < 0 ||
    !Number.isSafeInteger(state.shop.upgradeBookValue + upgrade.cost) ||
    state.shop.upgradeBookValue !== recordedBookValue
  ) {
    return invalid("Upgrade book value does not reconcile with purchase history.");
  }
  const financeSummary = state.dailySummaries?.find((summary) => summary.day === state.shop.currentDay);
  if (
    !Number.isInteger(state.financeStartDay) ||
    (state.shop.currentDay >= state.financeStartDay && !financeSummary)
  ) {
    return invalid("The current day has no financial summary to refresh.");
  }

  const next = cloneState(state);
  const purchase = {
    sessionId: state.sessionId,
    upgradeId,
    purchasedDay: state.shop.currentDay,
    effectiveDay: state.shop.currentDay + 1,
    purchaseCost: upgrade.cost
  };
  next.shop.cash -= upgrade.cost;
  next.shop.upgradeBookValue += upgrade.cost;
  next.shop.revision += 1;
  next.updatedAt = new Date().toISOString();
  next.ownedUpgrades.push(purchase);

  if (financeSummary) {
    const refreshed = includeUpgradePurchaseInSummary(next, upgrade.cost);
    if (!refreshed.ok) {
      return refreshed;
    }
  }
  return { ok: true, state: next, purchase, upgrade };
}
