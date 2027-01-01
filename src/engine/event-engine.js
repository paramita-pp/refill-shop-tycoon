import events from "../config/events.json" with { type: "json" };

export function drawDailyEvent(rng) {
  const totalWeight = events.reduce((sum, event) => sum + event.probability, 0);
  if (Math.abs(totalWeight - 1) > 1e-12) {
    return { ok: false, error: "Daily event probabilities must sum to 1." };
  }

  const draw = rng.next().value;
  let cumulativeWeight = 0;
  for (const event of events) {
    cumulativeWeight += event.probability;
    if (draw < cumulativeWeight) {
      return { ok: true, event };
    }
  }
  return { ok: true, event: events[events.length - 1] };
}

export function snapshotEvent(event) {
  return {
    visitorMultiplier: event.visitorMultiplier,
    purchaseCostMultiplier: event.purchaseCostMultiplier,
    extraOperatingExpense: event.extraOperatingExpense,
    ...(event.customerMixOverride
      ? { customerMixOverride: { ...event.customerMixOverride } }
      : {})
  };
}
