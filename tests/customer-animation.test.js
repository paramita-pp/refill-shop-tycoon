import test from "node:test";
import assert from "node:assert/strict";
import { getCustomerVisitGroups } from "../src/ui/customer-animation-model.js";

test("AC49: customer visit groups reflect only the completed day in stable segment order", () => {
  const visits = [
    { day: 2, segmentId: "C03" },
    { day: 1, segmentId: "C01" },
    { day: 2, segmentId: "C01" },
    { day: 2, segmentId: "C03" },
    { day: 2, segmentId: "C02" },
    { day: 3, segmentId: "C01" }
  ];
  const original = structuredClone(visits);

  assert.deepEqual(getCustomerVisitGroups(visits, 2), [
    { segmentId: "C01", name: "Budget Shopper", count: 1 },
    { segmentId: "C02", name: "Eco Enthusiast", count: 1 },
    { segmentId: "C03", name: "Convenience Shopper", count: 2 }
  ]);
  assert.deepEqual(visits, original);
});

test("AC49: no visitors produce no customer characters", () => {
  assert.deepEqual(getCustomerVisitGroups([], 1), []);
  assert.deepEqual(getCustomerVisitGroups([{ day: 1, segmentId: "C01" }], 2), []);
});
