# Refill Shop Tycoon

A cozy, turn-based browser game about running a small refill shop, balancing business performance with estimated packaging waste avoided.

**Status:** M01 and M02 are merged; M03 customer and sales simulation is implemented on `feature/m03-customer-sales` and awaiting owner review. V1 is not yet a complete playable game or playtested.
**Platform:** Desktop and mobile browsers.  
**Game length:** 30 simulated days, targeting 15–30 minutes per run.  
**Language:** English.  
**Stack:** HTML, CSS, vanilla JavaScript, browser localStorage; no backend.

## Design documents

| Document | Purpose |
|---|---|
| [Game design](docs/game-design-document.md) | Vision, scope, gameplay, economy and progression |
| [Business rules](docs/business-rules.md) | Normative formulas, state transitions and edge cases |
| [Data dictionary](docs/data-dictionary.md) | Entities, data types, keys and reconciliation |
| [UI wireframes](docs/ui-wireframes.md) | Screens, navigation and art direction |
| [Test cases](docs/test-cases.md) | Acceptance, reconciliation and balancing tests |
| [Development roadmap](docs/development-roadmap.md) | Milestones and release gates |
| [AGENTS.md](AGENTS.md) | Instructions for Codex and other coding agents |

## Run locally

The current branch implements inventory purchasing, price adjustment, and seeded daily customer/sales simulation. Full finance reporting and expense accrual, upgrades, scoring, and the complete event experience are not implemented.

Requirements:

- Node.js 20 or newer
- A modern browser

Start the static development server:

```powershell
npm run dev
```

If Windows blocks `npm.ps1` execution, use `npm.cmd run dev` instead. The test command can similarly use `npm.cmd test`.

Open <http://localhost:4173>. Initialize creates a saved Day 1 planning state; refresh restores the saved state. Purchase stock and adjust prices during planning, choose **Open Shop** to simulate the day once, then use **Next day** to continue. Reset saved game asks for confirmation and removes only this game's save.

Run automated tests:

```powershell
npm test
```

The repository has no package dependencies. The test runner uses Node's built-in `node:test` module.

## M01 review evidence

The initial state follows BR01 and the GDD: Day 1 planning, ฿5,000 (500,000 satang), 100 capacity, reputation 50, zero debt, no upgrades, the normal event, and all six products at market price with zero stock and zero inventory value. Day 1's `openingInventory` explicitly contains all product IDs with zero quantity and value, matching the data dictionary; later day snapshots use the same complete-product convention.

M01 coverage in `tests/game-state.test.js` includes AC01, AC18, AC19–20, AC23–24, AC26, AC43, and AC47, plus phase-boundary, RNG persistence, and save-failure checks. The dedicated M01 tests retain 9 cases; see M03 review evidence for the current full-suite result. A browser smoke test also verified initialization, refresh/restore, cancelling reset, confirming reset, and persistence of the reset after refresh. These checks do not replace a full-game browser/playability test.

M01 provided phase transitions as domain functions; M03 now wires the open-shop and next-day actions into the functional test UI. Save data is still local to the browser and is not synced or backed up.

## M02 review evidence

M02 coverage includes AC02–06, AC11, AC14, AC19, AC27, AC33, and REC01–03. Tests cover purchase validation and atomic rejection, price boundaries, event-adjusted supplier cost and satang rounding, weighted-average costing, COGS allocation, snapshot persistence, and invalid save state. `npm.cmd test` passed 19/19 tests on 2027-01-01, including all 9 M01 regressions. Browser UAT verified purchase, price adjustment, the below-cost warning, transaction history, refresh restoration, and reset.

Manual test: run `npm.cmd run dev`, open <http://localhost:4173>, click **New game**, buy 10 Rice and 5 Beans, and confirm cash is ฿4,475, stock is 15/100, and inventory value is ฿525. Set Rice price to ฿50 and verify unit gross profit ฿20; set it to ฿23 for the below-cost warning, then try ฿22. Try purchase quantities 0, -1, and 1.5; verify each is rejected. Try 85 Oats for insufficient cash and 86 Oats for capacity. Refresh to verify state/history, then confirm **Reset saved game** clears the run.

Known M02-era limitations are superseded by M03 for customer simulation. The page remains a functional test UI, not the finished game; full financial reporting, operating expense accrual and close settlement, upgrades, final scoring, the complete event experience, broad browser compatibility, and playtesting remain out of scope.

## M03 review evidence

M03 coverage includes AC07–09, AC13, AC18, AC20, AC25–32, AC37, AC44, AC46, AC48, and REC02–03/REC06–07. `npm.cmd test` passed **32/32 tests** on 2027-01-01: all 19 existing M01/M02 regressions plus 13 M03 sales tests. The sales tests cover fixed-seed repeatability, event snapshots, customer/price decisions, stockouts, partial fills, reputation boundaries, transaction persistence, sale receipts, duplicate prevention, and per-product stock/value and cash reconciliation.

Browser smoke test on 2027-01-01: initialized a game and purchased 10 of each product (cash ฿2,700; stock 60/100; inventory value ฿2,300). Opening the shop produced 23 visitors, 16 buyers, 7 non-buyers, 69.6% conversion, 0% stockout, ฿1,720 revenue, ฿1,075 COGS, and 930 g estimated packaging avoided. Closing balances were cash ฿4,420, stock 32/100, inventory value ฿1,225, and reputation 51. Refresh restored the closing state and all 23 visits/16 sales; Next day advanced to Day 2 and selected Normal Day.

Manual test: run `npm.cmd run dev`, initialize a game, purchase stock, adjust a product price, then open the shop. Check the visitor/buyer counts, conversion and stockout rates, product quantities, revenue, COGS, packaging estimate, reputation, and visit/sale histories. Refresh and verify closing state and histories restore; confirm Open Shop remains disabled and Next day advances once with a persisted event.

M03 intentionally includes only the M04/M05 seams needed by the approved rules: event selection/snapshots and visitor/customer-mix effects, plus paying existing outstanding expenses from sale receipts. Daily expense accrual and close-time settlement remain M04; maintenance expense is recorded in the event snapshot but not charged yet. Full event UX, upgrades, finance reporting and final scoring remain later milestones. No economic parameters were changed. A complete 30-day run, mobile/keyboard accessibility, and cross-browser compatibility have not been tested.

### M02 UAT evidence

Initial results were supplied by the owner on 2027-01-01. The release-gate browser run rechecked all cases on 2027-01-01; all 12 now pass.

| UAT | Result | Recorded expected outcome |
|---|---|---|
| UAT01 Initialize New Game | PASS | Cash ฿5,000; stock 0/100; inventory value ฿0 |
| UAT02 Purchase Rice | PASS | Buy 10 Rice; cash ฿4,700; Rice stock 10; inventory value ฿300 |
| UAT03 Purchase Beans | PASS | Cash ฿4,475; total stock 15/100; inventory value ฿525 |
| UAT04 Update Selling Price | PASS | Selling price ฿50; unit gross profit ฿20 |
| UAT05 Below-cost Warning | PASS | Accept price below cost; unit gross profit −฿7 with warning |
| UAT06 Invalid Selling Price | PASS | Reject invalid price; keep Rice price at ฿23 |
| UAT07 Invalid Purchase Quantity | PASS | Reject; cash and stock unchanged |
| UAT08 Insufficient Cash | PASS | Reject purchase with available cash ฿4,475 |
| UAT09 Storage Capacity | PASS | Reject purchase when only 85 storage units remain |
| UAT10 Purchase History | PASS | Exactly two successful transactions, totaling ฿525 |
| UAT11 Save & Restore | PASS | Restore cash ฿4,475; stock 15; inventory value ฿525; Rice price ฿23 |
| UAT12 Reset Game | PASS | Return to initial state and clear purchase history |

Release-gate browser checks also confirmed invalid quantities 0, -1, and 1.5 preserve cash/stock/history; insufficient-funds and capacity errors are distinct; refresh restores cash, inventory, price, and both purchase records; reset returns to the no-save initial screen. An invalid action now clears any prior success message before showing its validation error.

## Original design and limitations

All economic values, probabilities and packaging weights are fictional gameplay parameters, not real supplier prices or measured environmental data. No image assets or sound files are included. The internal working brand is **Little Refill**; the repository and working project title remain Refill Shop Tycoon. The final brand, art assets and license are subject to owner approval. No license is granted by this documentation package.

## Decision register

| ID | Status | Decision |
|---|---|---|
| D01 | Proposed | Balanced experience, hand-drawn 2D, moderate complexity, sustainability + profit |
| D02 | Proposed | Starting cash ฿5,000, empty stock, 100 storage units, 50 reputation |
| D03 | Clarified | No negative cash; unpaid operating expenses accrue as liabilities |
| D04 | Clarified | Upgrades purchased after closing; usable next morning; no upgrades after Day 30 |
| D05 | Clarified | One product per visit; uniformly random requested quantity between 1 and segment maximum |
| D06 | Clarified | Prioritize overdue expenses at each cash receipt; allow opening even with debt |
| D07 | Unvalidated | All demand, event, pricing, expense, upgrade and score parameters need balancing |
| D08 | Clarified | Integer satang ledger, seeded random generator, immutable completed-day records |
| D09 | Open | Final art, audio, accessibility playtest, brand and publishing license |

Decisions marked Clarified resolve ambiguities from the original GDD and are proposals for owner review, not externally validated facts.
