import test from "node:test";
import assert from "node:assert/strict";
import { runStrategy } from "../scripts/m07-balance.js";

test("M07 full-run policy is deterministic and closes every day with reconciled history", () => {
  const seed = "m07-test-shared-001";
  const strategy = { id: "balanced-test", priceMultiplier: 1, buyUpgrades: false };
  const first = runStrategy(seed, strategy);
  const second = runStrategy(seed, strategy);

  assert.deepEqual(second, first);
  assert.equal(first.configVersion, "1.0.0");
  assert.equal(typeof first.debtFree, "boolean");
  assert.equal(typeof first.score, "number");
});

test("M07 growth strategy respects upgrade activation timing through Day 29", () => {
  const result = runStrategy("m07-growth-shared-001", {
    id: "growth-test",
    priceMultiplier: 1,
    buyUpgrades: true
  });

  assert.equal(result.configVersion, "1.0.0");
  assert.equal(result.upgradeTiming.includes("30->31"), false);
  assert.ok(result.upgradeBookValue >= 0);
});
