import gameConfig from "../config/game-config.json" with { type: "json" };
import upgrades from "../config/upgrades.json" with { type: "json" };
import { getFinanceReport } from "./finance-engine.js";

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function getRank(score) {
  const thresholds = gameConfig.rankThresholds;
  if (score >= thresholds.sustainableTycoon) {
    return "Sustainable Tycoon";
  }
  if (score >= thresholds.communityChampion) {
    return "Community Champion";
  }
  if (score >= thresholds.growingEntrepreneur) {
    return "Growing Entrepreneur";
  }
  if (score >= thresholds.smallShopSurvivor) {
    return "Small Shop Survivor";
  }
  return "Learning Journey";
}

export function calculateFinalScore({
  roi,
  packagingAvoidedGrams,
  reputation,
  upgradeCount,
  financeHistoryComplete
}) {
  if (
    !(roi === null || Number.isFinite(roi)) ||
    !Number.isSafeInteger(packagingAvoidedGrams) ||
    packagingAvoidedGrams < 0 ||
    !Number.isInteger(reputation) ||
    reputation < 0 ||
    reputation > 100 ||
    !Number.isInteger(upgradeCount) ||
    upgradeCount < 0 ||
    upgradeCount > upgrades.length
  ) {
    return { ok: false, error: "Final score inputs are invalid." };
  }
  const weights = gameConfig.scoringWeights;
  const targets = gameConfig.scoringTargets;
  const financial = roi === null || !financeHistoryComplete
    ? null
    : weights.financial * clamp(roi / targets.roi, 0, 1);
  const environment = weights.environment *
    clamp(packagingAvoidedGrams / targets.wasteGrams, 0, 1);
  const reputationPoints = weights.reputation *
    clamp(reputation / targets.reputation, 0, 1);
  const development = weights.development *
    clamp(upgradeCount / targets.upgrades, 0, 1);
  if (financial === null) {
    return {
      ok: true,
      available: false,
      score: null,
      rank: null,
      breakdown: {
        financial: null,
        environment,
        reputation: reputationPoints,
        development
      }
    };
  }
  const score = Math.round(financial + environment + reputationPoints + development);
  return {
    ok: true,
    available: true,
    score,
    rank: getRank(score),
    breakdown: {
      financial,
      environment,
      reputation: reputationPoints,
      development
    }
  };
}

export function getFinalReport(state) {
  if (
    !state?.shop ||
    !Array.isArray(state.days) ||
    !Array.isArray(state.sales) ||
    !Array.isArray(state.visits) ||
    !Array.isArray(state.ownedUpgrades) ||
    state.days.length !== gameConfig.durationDays ||
    state.days.some((day, index) =>
      !day ||
      day.day !== index + 1 ||
      !Number.isSafeInteger(day.visitorCount) ||
      day.visitorCount < 0
    ) ||
    state.sales.some((sale) =>
      !sale ||
      !Number.isSafeInteger(sale.wasteSavedGrams) ||
      sale.wasteSavedGrams < 0
    ) ||
    state.visits.some((visit) => !visit || typeof visit.outcome !== "string") ||
    !Number.isInteger(state.shop.reputation) ||
    state.shop.reputation < 0 ||
    state.shop.reputation > 100 ||
    state.shop.phase !== "finished" ||
    state.shop.currentDay !== gameConfig.durationDays ||
    state.days?.[gameConfig.durationDays - 1]?.status !== "finalized"
  ) {
    return null;
  }
  const finance = getFinanceReport(state);
  if (!finance) {
    return null;
  }
  const totalVisitors = state.days.reduce((total, day) => {
    if (total === null) {
      return null;
    }
    const visitors = day.visitorCount ?? 0;
    return Number.isSafeInteger(visitors) && visitors >= 0 && Number.isSafeInteger(total + visitors)
      ? total + visitors
      : null;
  }, 0);
  const buyingCustomers = state.visits.filter((visit) => visit.outcome === "purchased").length;
  const stockoutVisits = state.visits.filter((visit) => visit.outcome === "stockout").length;
  const packagingAvoidedGrams = state.sales.reduce((total, sale) => {
    if (total === null || !sale) {
      return null;
    }
    return Number.isSafeInteger(sale.wasteSavedGrams) &&
      sale.wasteSavedGrams >= 0 &&
      Number.isSafeInteger(total + sale.wasteSavedGrams)
      ? total + sale.wasteSavedGrams
      : null;
  }, 0);
  if (
    !Number.isSafeInteger(totalVisitors) ||
    !Number.isSafeInteger(packagingAvoidedGrams)
  ) {
    return null;
  }
  const score = calculateFinalScore({
    roi: finance.roi,
    packagingAvoidedGrams,
    reputation: state.shop.reputation,
    upgradeCount: state.ownedUpgrades.length,
    financeHistoryComplete: finance.historyComplete &&
      finance.summaries.length === gameConfig.durationDays
  });
  if (!score.ok) {
    return null;
  }
  return {
    finance,
    totalVisitors,
    buyingCustomers,
    conversionRate: totalVisitors === 0 ? null : buyingCustomers / totalVisitors,
    stockoutRate: totalVisitors === 0 ? null : stockoutVisits / totalVisitors,
    packagingAvoidedGrams,
    reputation: state.shop.reputation,
    upgrades: state.ownedUpgrades.map((purchase) => ({
      ...purchase,
      name: upgrades.find((upgrade) => upgrade.upgradeId === purchase.upgradeId)?.name
    })),
    score,
    dailyTrend: finance.summaries.map((summary) => ({
      ...summary,
      eventId: state.days[summary.day - 1]?.eventId
    })),
    financeHistoryComplete: finance.historyComplete &&
      finance.summaries.length === gameConfig.durationDays,
    financeStartDay: finance.financeStartDay
  };
}
