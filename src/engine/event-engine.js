import events from "../config/events.json" with { type: "json" };
import customers from "../config/customers.json" with { type: "json" };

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

export function describeEventEffects(event) {
  if (!event) {
    return "Event details are unavailable.";
  }
  const effects = [];
  if (event.visitorMultiplier !== 1) {
    const change = Math.round((event.visitorMultiplier - 1) * 100);
    effects.push(`Visitors ${change > 0 ? "+" : ""}${change}% today`);
  }
  if (event.purchaseCostMultiplier !== 1) {
    const change = Math.round((event.purchaseCostMultiplier - 1) * 100);
    effects.push(`Supplier costs ${change > 0 ? "+" : ""}${change}% today`);
  }
  if (event.customerMixOverride) {
    const mix = customers.segments.map((segment) => {
      const percent = Math.round(event.customerMixOverride[segment.segmentId] * 100);
      return `${segment.name} ${percent}%`;
    });
    effects.push(`Customer mix: ${mix.join(", ")}`);
  }
  if (event.extraOperatingExpense > 0) {
    effects.push(`Adds ฿${(event.extraOperatingExpense / 100).toFixed(2)} operating expense at close`);
  }
  return effects.length > 0 ? effects.join(" · ") : "No special effects today.";
}
