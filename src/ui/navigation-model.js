export const APP_VIEWS = [
  { id: "shop", label: "Shop" },
  { id: "inventory", label: "Inventory & Pricing" },
  { id: "finance", label: "Finance" },
  { id: "upgrades", label: "Upgrades" },
  { id: "history", label: "History" }
];

const viewIds = new Set(APP_VIEWS.map((view) => view.id));

export function getViewFromHash(hash) {
  const viewId = String(hash || "").replace(/^#/, "");
  return viewIds.has(viewId) ? viewId : "shop";
}

export function getScreenState(gameState, requestedView) {
  const phase = gameState?.shop?.phase ?? null;
  const activeView = viewIds.has(requestedView) ? requestedView : "shop";

  return {
    activeView,
    phase,
    canOpenShop: phase === "planning",
    canAdvanceDay: phase === "closing",
    showDailyResults: phase === "closing" || phase === "finished",
    showFinalReport: phase === "finished"
  };
}
