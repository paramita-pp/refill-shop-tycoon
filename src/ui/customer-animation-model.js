import customers from "../config/customers.json" with { type: "json" };

export function getCustomerVisitGroups(visits, day) {
  const counts = new Map(customers.segments.map((segment) => [segment.segmentId, 0]));
  for (const visit of visits) {
    if (visit.day !== day || !counts.has(visit.segmentId)) {
      continue;
    }
    counts.set(visit.segmentId, counts.get(visit.segmentId) + 1);
  }
  return customers.segments
    .map((segment) => ({
      segmentId: segment.segmentId,
      name: segment.name,
      count: counts.get(segment.segmentId)
    }))
    .filter((group) => group.count > 0);
}
