# Refill Shop Business Simulator — Portfolio Edition

A 30-day browser simulation of a neighborhood refill shop. Plan stock and prices, respond to daily events, serve customers, invest in upgrades, and reconcile the shop's financial and sustainability results.

> **Preserved portfolio baseline:** [`v0.6.1-portfolio-baseline`](https://github.com/paramita-pp/refill-shop-tycoon/tree/v0.6.1-portfolio-baseline), commit `26055cf`, contains M01–M06. M07 adds presentation-only customer animation and validation evidence; the current V1 candidate includes M07 without changing the approved economic parameters or scoring rules.

**Live demo:** GitHub Pages is not enabled or deployed yet. The candidate URL is [https://paramita-pp.github.io/refill-shop-tycoon/](https://paramita-pp.github.io/refill-shop-tycoon/) and is **not live or verified**. Deployment is prepared as a manual workflow pinned to the merged M07 game commit and requires owner approval and a GitHub Pages setting change.

## Project overview

Little Refill turns small-shop operations into a deterministic, turn-based business simulation. Each day, players make inventory and pricing decisions, then see how seeded customer demand, product availability, pricing, events, and expenses affect sales, cash, profit, reputation, and estimated packaging avoided. A 30-day report summarizes the run.

The project demonstrates end-to-end business simulation, data modeling, analytics engineering, and AI-assisted product development. Its economy and sustainability values are fictional gameplay parameters, not real supplier, market, or environmental measurements.

### Audience and educational objectives

Little Refill is intended for students, employees, data professionals, aspiring entrepreneurs, and small business owners who want a guided introduction to basic retail operations. It is a learning aid, not a financial forecast or substitute for business training.

| Topic | What the simulation demonstrates |
|---|---|
| Inventory management | Purchases use available cash and storage; sales reduce stock and carrying value. Stockouts represent unmet product demand. |
| Pricing and margins | Compare selling price, weighted-average unit cost, gross profit, and the demand trade-off from higher prices. |
| Customer demand | Seeded visits, customer segments, price sensitivity, events, and reputation affect simulated demand and sales. |
| Cash flow versus profit | Inventory purchases and upgrade spending use cash immediately, while COGS and operating expenses affect profit by accounting rules. |
| Expenses and liabilities | Expenses are recognized when incurred, even if cash is insufficient to pay them at once. |
| Capital expenditure | Upgrade purchases are recorded as assets rather than operating expenses and take effect the following day. |
| Business performance | Daily and cumulative reports connect immutable transactions to financial summaries and reconciliation checks. |
| Packaging estimate | Units sold are multiplied by synthetic packaging weights; the result is an illustrative estimate, not measured environmental impact. |

### Screenshots

The images show the same fixed-seed reference scenario after Day 1: buy 10 units of each product and open on Normal Day.

| Desktop — 1440 px | Mobile — 390 px |
|---|---|
| ![Little Refill desktop shop dashboard](docs/screenshots/shop-desktop.png) | ![Little Refill mobile shop dashboard](docs/screenshots/shop-mobile.png) |

### What the simulation includes

- 30 daily planning and closing cycles, seeded random events, and a persisted event revealed before planning.
- Six refill products, supplier purchasing, weighted-average inventory costing, customer visits and sales.
- Three customer segments, price-sensitive demand, stockouts, reputation, and estimated packaging avoided.
- Daily operating expenses, outstanding liabilities, four one-time capitalized upgrades, and a final report with score and achievement.
- Five responsive views: Shop, Inventory & Pricing, Finance, Upgrades, and History.
- Atomic Quick Restock preview, charts derived from saved financial summaries, and filtered/paginated transaction history.
- Browser save/restore and confirmed reset using `localStorage`; no account, backend, paid service, or external runtime dependency.
- M07, merged into `main` after the tagged portfolio baseline: product-anchored inventory indicators and presentation-only customer figures after closing, with saved-visit counts and reduced-motion support.

### Gameplay quick start

Start or resume a saved shop. Each morning, review the revealed event, prepare stock and prices in **Inventory & Pricing**, then choose **Open Shop** once. The day simulates immediately using the saved seed. Review customer outcomes, cash, profit, stock notes, and the estimated packaging metric; during closing, optional upgrades can be purchased on Days 1–29. Choose **Next day** to continue. After Day 30, review the final report. The game saves locally in the current browser profile.

```mermaid
flowchart TD
    A[New or resumed game] --> B[Planning: review event]
    B --> C[Buy stock and set prices]
    C --> D[Open shop once]
    D --> E[Seeded customer visits and sales]
    E --> F[Close: accrue expenses and reconcile]
    F --> G{Day 30?}
    G -->|No| H[Optional capitalized upgrade]
    H --> I[Next day and persisted event]
    I --> B
    G -->|Yes| J[Final report and score]
```

## System architecture

The browser UI delegates decisions to validated game operations. Deterministic simulation and finance calculations use versioned configuration and saved random state; committed state and transaction history are stored together in the browser.

```mermaid
flowchart LR
    Player --> UI["Vanilla JS interface"]
    UI --> Actions["Validated game actions"]
    Config["Versioned master data"] --> Actions
    Actions --> Inventory["Inventory and pricing"]
    Actions --> Simulation["Seeded events and sales"]
    Actions --> Finance["Finance and scoring"]
    Inventory --> State["Game state and transaction ledgers"]
    Simulation --> State
    Finance --> State
    State --> Save["Versioned localStorage snapshot"]
    State --> Views["Daily results, finance, history, final report"]
    Views --> UI
```

### Data model and transaction flow

The game stores one session, current shop and inventory state, a day snapshot for each played day, and append-only records for successful stock purchases, customer visits, sales, expense settlements, and upgrades. A daily summary aggregates a completed day; it remains refreshable for a closing-phase upgrade and is finalized when the player advances. Master products, customer segments, events, upgrades, and economic configuration are versioned and treated as the source for new runs.

```mermaid
flowchart TD
    Open["Opening balances and persisted event"] --> Plan["Validated stock and price decisions"]
    Plan --> Purchase["Purchase transactions"]
    Plan --> Visit["Seeded customer visits"]
    Visit --> Sale["Sales and allocated COGS"]
    Sale --> Settle["Settle existing expenses from receipts"]
    Purchase --> Close["Day-close expense accrual and settlement"]
    Settle --> Close
    Close --> Summary["Daily summary and reconciliation"]
    Summary --> Upgrade["Optional capitalized upgrade (Days 1–29)"]
    Upgrade --> Next["Next day snapshot and persisted RNG state"]
    Summary -->|Day 30| Report["Final report and score"]
```

The relational contracts and persisted field semantics are documented in the [data dictionary](docs/data-dictionary.md); the detailed account and inventory invariants are in [test cases](docs/test-cases.md).

## Business rules and metric definitions

The [business rules](docs/business-rules.md) are normative. In brief:

| Measure | Definition |
|---|---|
| Revenue | Sum of completed sale receipts; prices and quantities are snapshotted on each sale. |
| COGS | Cost allocated to sold inventory using weighted-average inventory value and the approved satang rounding rule. |
| Gross profit / margin | Revenue − COGS; gross profit ÷ revenue. Margin is N/A when revenue is zero. |
| Operating profit | Gross profit − operating expenses incurred. Expenses are recognized in full at close, even if unpaid. |
| Available cash | Opening cash + sales revenue − stock purchases − actual expense payments − upgrade purchases. |
| Inventory value | Remaining inventory carrying value after purchases and allocated COGS. |
| Outstanding expenses | Opening liability + expenses incurred − payments; purchases/upgrades are blocked while a liability remains. |
| Net assets | Cash + inventory value + capitalized upgrade book value − outstanding expenses. With complete financial history, reconciles to initial capital + cumulative operating profit. |
| ROI | (Net assets − initial capital) ÷ initial capital. Legacy saves with incomplete historical finance do not receive a validated whole-run score. |
| Packaging avoided | Estimated grams per unit × units sold. This is a game estimate, not measured environmental impact. |
| Final score | Approved weighted score for ROI, estimated packaging avoided, reputation, and purchased upgrades, rounded and ranked at documented thresholds. It is not a real-business performance measure. |

**Accounting and data quality:** daily and whole-run checks reconcile inventory quantities and value, cash, expense liabilities, profit, visit/sale counts, packaging estimates, assets, and cumulative metrics. Upgrade purchases are capital expenditure rather than operating expense. See REC01–REC10 in the [acceptance and test cases](docs/test-cases.md).

## Testing and verification

The tagged portfolio baseline has **56 automated regression tests**. The M07 changes merged into `main` add customer-animation and shop-scene tests, bringing the suite to **62 passing tests**, alongside deterministic full-run seeded-policy checks. Coverage includes RNG repeatability, phase and save/restore behavior, event persistence, inventory/pricing validation, finance and liabilities, score boundaries, Quick Restock atomicity, navigation/history models, and reconciliation invariants. `npm.cmd test` runs the full suite; [M07 balance evidence](docs/m07-balancing-report.md) documents the 400-run study and scene verification. The owner accepted the policy-specific results for V1; they do not prove universal or real-world profitability.

The reference browser scenario shown above produced Day 1 revenue of ฿1,720, COGS of ฿1,075, gross profit of ฿645, operating expenses of ฿80, operating profit of ฿565, closing cash of ฿4,340, inventory value of ฿1,225, and net assets of ฿5,565. It is a deterministic functional example, not evidence that the game economy is balanced.

Portfolio-preparation browser checks used a local static test server mounted at the GitHub Pages-style `/refill-shop-tycoon/` path. The path-prefixed page loaded its CSS, JavaScript modules, JSON configuration, and SVG assets; a new game and refresh/restore both worked. On the local reference gameplay run, Quick Restock previewed 10 units of each product (฿2,300 cost, ฿2,700 remaining cash, 40 storage spaces remaining) before confirmation. Day 1 then showed the expected ฿1,720 revenue and ฿565 operating profit. All five views navigated; Finance rendered its daily metrics and chart; Sales History showed 16 records across two pages; reloading preserved the closing state and event; confirmed Reset cleared the save and stayed cleared after reload.

The attached screenshots were captured in headless Chrome at 1440 × 1100 and 390 × 844. At those CSS viewport widths, document scroll width was 1,425 px and 390 px respectively, with no horizontal page overflow. These are local browser checks, not a deployed-site test: the candidate Pages URL currently returns HTTP 404 because Pages is not configured.

## Technology

- HTML, CSS, and vanilla JavaScript modules; no UI framework or runtime package dependencies.
- Deterministic seeded random number generation and integer-satang financial ledgers.
- Browser `localStorage` for a versioned save snapshot; no remote account or server-side game state.
- Node.js 20+ for the local static development server and automated `node:test` suite.
- Original temporary SVG illustrations. Production artwork, sound, and licensing decisions remain future work.

## Milestones and contribution model

| Milestone | Status |
|---|---|
| M01–M05: project state, inventory, simulation, finance, events/upgrades/scoring | Complete and merged |
| M06: responsive UI/UX and temporary original artwork | Complete and included in portfolio baseline |
| Portfolio release preparation | Documentation and deployment workflow prepared; Pages and GitHub Release await owner approval |
| M07: customer animation, seeded balance analysis, and technical testing | Merged into `main`; 62 tests and technical checks pass. Owner accepted the findings for V1 without changing the economy or score. Human playtesting, contrast audit, and broader browser checks remain outstanding release checks |
| M08: Release preparation and final documentation | In progress on `feature/m08-release-preparation`; deployment, publication, and repository settings remain owner-gated |

**Owner-led contributions:** product direction and approval, game design and business requirements, economic parameter decisions, validation/UAT, and UX/product decisions. **AI-assisted contributions:** code implementation, automated test development, browser verification, and documentation. Product scope, milestone gates, and publication decisions remain owner-controlled.

## Run locally

Requirements: Node.js 20 or newer and a modern browser. No dependency installation is required.

```powershell
npm.cmd run dev
```

Open <http://localhost:4173>. Choose **New game** to create a saved Day 1 planning state. Review the event, prepare inventory and prices, then choose **Open Shop** once to simulate the day. Review closing results and use **Next day** to continue. Upgrades can be bought during closing on Days 1–29 and activate the following day. After Day 30, review the final report or choose **Play Again**. **Reset** asks for confirmation and clears only this game's save.

Run all automated tests:

```powershell
npm.cmd test
```

On systems where `npm.cmd` is unavailable, use `npm run dev` and `npm test`.

To reproduce the M07 balance study and regenerate its CSV:

```powershell
npm.cmd run balance:m07
```

## GitHub Pages and release status

`.github/workflows/deploy-pages.yml` is designed for **manual dispatch only** and checks out the immutable M07 game commit `0852dc374ea9c4f3bda0d1717bc9ff23a60e0753`. It stages the static game files needed by the browser and does not deploy automatically on pushes. It excludes the local development server, tests, balance scripts, and other repository files. Relative module and asset paths support the GitHub Pages project subpath. The existing `v0.6.0-business-simulator` and `v0.6.1-portfolio-baseline` tags remain unchanged; the proposed `v1.0.0` tag has not been created.

**Not yet deployed:** the candidate URL above has not been verified live. After this preparation is reviewed and merged, the owner must set **Settings → Pages → Build and deployment → Source → GitHub Actions**, then manually dispatch the workflow. Only after a successful run and deployed browser check should the demo be described as live. Draft V1 notes are in [docs/release-notes-v1.md](docs/release-notes-v1.md); neither the `v1.0.0` tag nor a GitHub Release has been created.

## Known limitations and future work

- Economic parameters are synthetic; the 400-run, policy-specific study produced relatively high profitability and ROI for the tested policies. Score saturation is possible, and Energy Efficiency's direct operating-cost savings do not repay its purchase price within the 30-day run. The owner reviewed and accepted these limitations for the educational V1; no economic parameters or scoring rules were changed.
- Three-to-five first-time human playtests, a formal contrast audit, and Edge/Firefox/Safari compatibility checks remain outstanding release checks. These are not claimed as passed.
- Browser saves are local to one browser profile/device; there is no cloud backup or cross-device synchronization.
- Illustrations are temporary original SVGs, not production artwork. There is no sound or guided tutorial.
- Legacy saves with incomplete pre-finance history disclose the accounting gap; whole-run ROI and score are withheld rather than presented as validated.
- The game is an educational simulation, not a validated real-world business forecasting tool or commercial-ready product. No license is granted by this repository's documentation.

Future steps: review and merge M08; complete or explicitly accept the outstanding human, contrast, and browser checks; obtain owner approval for Pages settings, deployment, and publication; and pursue production artwork decisions.

## Design and project documents

| Document | Purpose |
|---|---|
| [Game design](docs/game-design-document.md) | Approved vision, scope, gameplay, economy and progression |
| [Business rules](docs/business-rules.md) | Normative formulas, state transitions, validations and timing |
| [Data dictionary](docs/data-dictionary.md) | Entity contracts, data types and accounting integrity |
| [UI wireframes](docs/ui-wireframes.md) | Screen, navigation and accessibility requirements |
| [Test cases](docs/test-cases.md) | Acceptance, reconciliation and balancing tests |
| [Development roadmap](docs/development-roadmap.md) | Milestones, deliverables and review gates |
| [M07 balancing report](docs/m07-balancing-report.md) | Seed policy, results, regression and browser evidence |
| [Changelog](CHANGELOG.md) | User-facing version history |
| [V1 release notes](docs/release-notes-v1.md) | Draft release text for the proposed V1.0.0 release |
| [Release checklist](docs/release-checklist.md) | Static deployment readiness, outstanding checks, and owner actions |
| [Portfolio walkthrough](docs/portfolio-walkthrough.md) | Suggested 5–10 minute English video plan |
| [Release notes draft](docs/release-notes-v0.6.1-portfolio-baseline.md) | Unpublished portfolio release text |
| [AGENTS.md](AGENTS.md) | Instructions for coding agents |

## Detailed milestone and UAT evidence

### M01 — Project setup and game state

The initial state follows BR01 and the GDD: Day 1 planning, ฿5,000 (500,000 satang), 100 capacity, reputation 50, zero debt, no upgrades, the normal event, and all six products at market price with zero stock and inventory value. Day 1's `openingInventory` explicitly contains all product IDs with zero quantity and value, matching the data dictionary; later day snapshots use the same complete-product convention.

Coverage in `tests/game-state.test.js` includes AC01, AC18, AC19–20, AC23–24, AC26, AC43, and AC47, plus phase-boundary, RNG persistence and save-failure checks. The dedicated M01 tests retain 9 cases. Browser smoke testing verified initialization, refresh/restore, cancelling reset, confirming reset, and persistence of reset after refresh. These checks do not replace a full-game browser/playability test.

M01 provided phase transitions as domain functions; M03 connected open-shop and next-day actions to the browser UI, and M06 reorganized that UI into five views. Save data is local to the browser and is not synced or backed up.

### M02 — Inventory and pricing

M02 coverage includes AC02–06, AC11, AC14, AC19, AC27, AC33, and REC01–03. Tests cover purchase validation and atomic rejection, price boundaries, event-adjusted supplier cost and satang rounding, weighted-average costing, COGS allocation, snapshot persistence, and invalid save state. `npm.cmd test` passed 19/19 tests on 2027-01-01, including all 9 M01 regressions. Browser UAT verified purchase, price adjustment, the below-cost warning, transaction history, refresh restoration, and reset.

Manual check: run `npm.cmd run dev`, open <http://localhost:4173>, click **New game**, buy 10 Rice and 5 Beans, and confirm cash is ฿4,475, stock is 15/100, and inventory value is ฿525. Set Rice price to ฿50 and verify unit gross profit ฿20; set it to ฿23 for the below-cost warning, then try ฿22. Try purchase quantities 0, -1, and 1.5; verify each is rejected. Try 85 Oats for insufficient cash and 86 Oats for capacity. Refresh to verify state/history, then confirm **Reset saved game** clears the run.

#### M02 UAT evidence

The owner supplied the initial results on 2027-01-01. The release-gate browser run rechecked all cases on that date; all 12 passed.

| UAT | Result | Observed outcome |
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

Release-gate browser checks also confirmed invalid quantities 0, -1, and 1.5 preserve cash/stock/history; insufficient-funds and capacity errors are distinct; refresh restores cash, inventory, price, and both purchase records; reset returns to the no-save initial screen. An invalid action clears any prior success message before showing its validation error.

### M03 — Customer and sales simulation

M03 coverage includes AC07–09, AC13, AC18, AC20, AC25–32, AC37, AC44, AC46, AC48, and REC02–03/REC06–07. `npm.cmd test` passed **32/32 tests** on 2027-01-01: all 19 existing M01/M02 regressions plus 13 M03 sales tests. The sales tests cover fixed-seed repeatability, event snapshots, customer/price decisions, stockouts, partial fills, reputation boundaries, transaction persistence, sale receipts, duplicate prevention, and per-product stock/value and cash reconciliation.

Browser smoke test on 2027-01-01: initialized a game and purchased 10 of each product (cash ฿2,700; stock 60/100; inventory value ฿2,300). Opening the shop produced 23 visitors, 16 buyers, 7 non-buyers, 69.6% conversion, 0% stockout, ฿1,720 revenue, ฿1,075 COGS, and 930 g estimated packaging avoided. Closing balances were cash ฿4,420, stock 32/100, inventory value ฿1,225, and reputation 51. Refresh restored the closing state and all 23 visits/16 sales; **Next day** advanced to Day 2 and selected Normal Day.

Manual check: run `npm.cmd run dev`, initialize a game, purchase stock, adjust a product price, then open the shop. Check visitor/buyer counts, conversion and stockout rates, product quantities, revenue, COGS, packaging estimate, reputation, and visit/sale histories. Refresh and verify closing state and histories restore; confirm **Open Shop** remains disabled and **Next day** advances once with a persisted event.

#### M03 UAT evidence

The owner-provided M03 UAT checklist was exercised in the browser on 2027-01-01. UAT09 also relies on the automated duplicate-simulation test: after closing, Open Shop is disabled and the domain rejects a repeated simulation.

| UAT | Result | Observed outcome |
|---|---|---|
| UAT01 Initial Stock Preparation | PASS | Bought 10 of each product: cash ฿2,700; storage 60/100; inventory value ฿2,300 |
| UAT02 Open Shop | PASS | 23 visitors; 16 buyers; revenue ฿1,720; COGS ฿1,075 |
| UAT03 Cash Reconciliation | PASS | Closing cash ฿4,420 before operating expenses |
| UAT04 Inventory Reconciliation | PASS | Inventory value ฿1,225; 32/100 units; no negative stock |
| UAT05 Customer Outcomes | PASS | 23 visits: 16 purchasing and 7 non-buying |
| UAT06 Sales History | PASS | 16 sales records; revenue ฿1,720; COGS ฿1,075 |
| UAT07 Environmental Impact | PASS | Estimated packaging avoided 930 g (0.93 kg) |
| UAT08 Reputation | PASS | Reputation increased to 51/100 |
| UAT09 Duplicate Prevention | PASS | Open Shop disabled at closing; domain test rejects duplicate simulation |
| UAT10 Save & Restore | PASS | Refresh restored Day 1 closing, cash ฿4,420, inventory 32/100 and ฿1,225, 23 visits and 16 sales |
| UAT11 Next Day | PASS | Advanced to Day 2 planning with Normal Day; refresh restored the phase and event |
| UAT12 Stockout Scenario | PASS | Empty-stock run: 23 visitors, 0 buyers, 100% stockout, ฿0 revenue, reputation 46 |
| UAT13 High Price Scenario | PASS | With all products stocked and priced at 1.6× market (within each product's legal price range), all 23 visits were price rejected; 0 buyers, 0% stockout, ฿0 revenue |

For UAT13, an initial Rice-only run did not produce any Rice requests with the fixed demo seed, so it could not establish price rejection. The recorded passing run stocked all six products to ensure every seeded product preference encountered stock, then priced each above the maximum price ratio for all customer segments. No economic parameters or simulation logic were changed for UAT.

M03 includes only the M04/M05 seams required by the approved rules: event selection/snapshots and visitor/customer-mix effects, plus paying existing outstanding expenses from sale receipts. M04 now adds daily expense accrual and close settlement. Maintenance expense is recorded in the event snapshot and charged at close. Upgrade purchasing, full event UX, and final scoring remain later milestones. No economic parameters were changed. A complete 30-day run, mobile/keyboard accessibility, and cross-browser compatibility have not been tested.

### M04 — Finance engine

M04 implements BR17–BR22: operating expenses are accrued once at day close using the day's event snapshot and active energy-upgrade ID, available cash settles liabilities without going negative, and immutable DailySummary records reconcile sales, purchases, payments, inventory, cash, liabilities, net assets, P&L, and cash flow. Sale receipts continue to pay existing liabilities before the close settlement. `npm.cmd test` passed **42/42 tests** on 2027-01-01, including the 32 M01–M03 regressions and ten finance/migration cases. Coverage includes AC10, AC12, AC21, AC36, AC45, and REC01–REC10 checks in the finance engine and save validation.

The verified fixed-seed reference run (buy 10 of each product, then open on Normal Day) reports revenue ฿1,720, COGS ฿1,075, gross profit ฿645, operating expenses ฿80, operating profit ฿565, closing cash ฿4,340, inventory value ฿1,225, outstanding expenses ฿0, net assets ฿5,565, and ROI 11.30%.

**M03 save compatibility:** schema v1 saves are migrated without changing existing balances or transaction history. Completed pre-cutover days remain legacy and are excluded from complete P&L and whole-run ROI; a save in planning begins M04 on that unplayed day, while a save already in closing begins M04 the next day. The Finance UI discloses the gap. Migration is persisted before play continues.

Manual check: run `npm.cmd run dev`, click **New game**, buy 10 of each product, and open the shop. Compare the Finance P&L, cash flow, assets/liabilities, transaction history, and trend table to the reference totals above. Refresh and verify the DailySummary and payment history do not duplicate; advance to Day 2, close it, and verify one new summary appears. For insufficient cash, start with cash below ฿80 before closing and verify cash stays at zero while the remainder becomes an outstanding expense. For Maintenance Issue, verify the expense is ฿230 (฿80 base + ฿150 event) and is paid or recorded as a liability according to available cash.

#### M04 UAT evidence — 2027-01-01

| ID | Test method | Expected result | Actual result | Result | Supporting evidence |
|---|---|---|---|---|---|
| UAT01 — Reference | Browser gameplay: fixed `m02-demo` seed; buy 10 of each product and open on Normal Day | Operating profit ฿565; cash ฿4,340; ROI 11.30% | Operating profit ฿565; cash ฿4,340; ROI 11.3% | PASS | Browser Finance panel and Day 1 trend; `tests/finance.test.js` reference assertions |
| UAT02 — Zero revenue | Browser gameplay: new game, empty inventory, Open Shop | Revenue ฿0; operating profit −฿80; closing cash ฿4,920; ROI −1.6%; gross margin N/A | 23 visitors; revenue ฿0; operating profit −฿80; cash ฿4,920; ROI −1.6%; gross margin N/A | PASS | Local browser status, Day 1 P&L, cash flow, balance sheet and trend |
| UAT03 — Insufficient cash | Controlled finance fixture: opening cash ฿30, no inventory or sales | Expenses ฿80; paid ฿30; outstanding ฿50; cash ฿0 | Expenses ฿80; day-close payment ฿30; outstanding ฿50; cash ฿0 | PASS | `tests/finance.test.js`, UAT03 fixture |
| UAT04 — Outstanding settlement | Controlled seeded fixture: one Beans sale for ฿70; opening debt ฿50 and cash ฿0 | Sale receipt pays ฿50 debt and leaves ฿20 before today's expenses | Receipt paid ฿50; cash was ฿20 before close; close then paid ฿20 toward today's ฿80 expense, leaving cash ฿0 and outstanding ฿60 | PASS | `tests/finance.test.js`, UAT04 fixed-seed fixture |
| UAT05 — Duplicate expense prevention | Automated duplicate-close, persistence and day-advance test | Reject repeat simulation; no duplicate expense payment or DailySummary | Repeat simulation rejected; one Day 1 summary and payment remained after save/reload and day advance | PASS | `tests/finance.test.js`, UAT05/BR18/BR22 |
| UAT06 — Cumulative finance | Browser gameplay: fixed-seed Day 1 reference run, advance to Normal Day 2, close | Cumulative revenue, COGS and profit equal daily sums; cash and inventory show latest balances | Revenue ฿2,750 = ฿1,720 + ฿1,030; COGS ฿1,740 = ฿1,075 + ฿665; operating profit ฿850 = ฿565 + ฿285; latest cash ฿5,290 and inventory ฿560 | PASS | Browser Day 1/Day 2 trend and cumulative P&L; `tests/finance.test.js`, UAT06/REC10 |
| UAT07 — Finance reconciliation | Browser reference scenario and controlled report assertion | Cash + inventory + upgrade value − outstanding = net assets | ฿4,340 + ฿1,225 + ฿0 − ฿0 = ฿5,565; report net assets ฿5,565 | PASS | Browser balance sheet and `tests/finance.test.js`, UAT07 |
| UAT08 — Maintenance event | Controlled event snapshot with ฿150 extra expense and no energy upgrade | Operating expenses ฿230 (฿80 + ฿150) | Expenses accrued and paid ฿230; closing cash ฿4,770 | PASS | `tests/finance.test.js`, UAT08 fixture |
| UAT09 — Legacy save migration | Browser reload of a controlled schema-v1 M03 save containing Day 1 transactions | Preserve balances/history; no retroactive expense; disclose incomplete historical finance | Migrated to schema v2 with finance starting Day 2; retained cash ฿4,420, inventory ฿1,225, 6 purchases and 16 sales; no Day 1 finance summary/payment added; UI disclosed the Day 1 legacy cutoff | PASS | Browser migration status/notice and persisted save; `tests/finance.test.js`, UAT09 fixture |
| UAT10 — Persistence | Automated save/reload comparison of finance summaries and payment history | Finance history and DailySummary persist without duplicates | Saved and restored summary/payment histories matched; no duplicate record after reload or advancing | PASS | `tests/finance.test.js`, UAT05/UAT10 persistence assertions |

UAT04 distinguishes settlement of prior debt from recognition of today's expenses: the receipt first pays the existing ฿50 liability, leaving ฿20 cash; close then applies that cash to the current ฿80 expense, carrying the unpaid ฿60 forward. UAT09's controlled legacy save was built from the fixed-seed Day 1 transaction history with only M04 close accounting removed, so migration was checked against non-empty purchase, visit, and sales ledgers. No economic parameters were changed.

### M05 — Events, upgrades and scoring

Completed and merged into `main` at `5e2bed0` (PR #5), using the approved event, upgrade, scoring and rank configuration without changing economic parameters. The shop reveals the persisted event before planning; upgrade purchases are one-time capital expenditures during closing on Days 1–29, require available cash and no outstanding expenses, and take effect the next day. Day 30 finalizes the run without allowing Day 31 or further purchases. The final report derives the score from the saved 30-day state and withholds the overall score and rank when legacy financial history is incomplete.

`npm.cmd test` passed **50/50 tests**, including all 42 previous regressions and eight M05 test groups. M05 coverage exercises AC15–16, AC22–23, AC35, AC37–42, and AC47; existing sales and finance tests continue to cover the M03 event and transaction behavior and the M04 accounting rules. New controlled tests cover capitalized purchase accounting and closing-summary refresh, same-day multiple upgrades, all four upgrades and next-day effects, duplicate/invalid/debt/cash/phase rejection, event descriptions and persistence, score clamping and every rank threshold boundary, and deterministic completion with a save/reload at every close and day transition.

Browser verification used an existing M03 closing save to test compatibility: purchased Extra Shelving for ฿800, confirmed cash ฿3,620 and upgrade book value ฿800, refreshed, then advanced to Day 2 with capacity 150 and the persisted Supplier Price Increase event. That run completed Day 30; the final report disclosed that finance starts on Day 2, showed 29 finance trend entries, and withheld the incomplete whole-run ROI, score and rank. **Play Again** prompted for confirmation and returned to a fresh Day 1 planning state with ฿5,000. A separate fresh-game browser run completed all 30 days with complete finance history and no stock: final ROI −48%, score 0 / 100, Learning Journey, and 30 trend entries. This verifies report rendering and scoring for an actual complete-history run, not economic balance.

Manual check: run `npm.cmd run dev`, choose **New game**, observe today's event and effect, prepare stock, and open the shop. During closing, purchase an available upgrade and verify cash/book value and that inventory capacity or other active effect changes only after **Next day**. Refresh while planning and closing to check event, phase and upgrade persistence. Complete all 30 days; verify final results, score breakdown and daily trends, then test **Play Again** with both confirmation and cancellation. Legacy saves must show the incomplete-finance notice and no validated overall score. Do not tune the economy during these checks.

Known M05 validation gaps: hands-on verification of every event's UI wording and playtesting/balancing were not completed at the M05 gate. M06 later smoke-tested mobile layout and history-tab keyboard navigation, but that is not a broad accessibility or cross-browser audit. The automated 30-day deterministic save/restore test covers a separate repeatable score path; it is not a balance simulation.

### M06 — UI/UX and artwork

Completed on `feature/m06-ui-ux-artwork`, merged into `main`, and included in the portfolio baseline without changing the domain engines, save schema, or approved economic parameters. The interface now separates Shop, Inventory & Pricing, Finance, Upgrades, and History into navigable views. Shop feedback, end-of-day results, upgrade availability, and the Day 30 report use saved game state. Original temporary SVG illustrations cover the interior, six products, three customer segments, four upgrades, and configured events.

Quick Restock previews purchase cost, remaining cash, and storage before confirmation. It applies the existing validated inventory operation to candidate states and saves only when the complete batch succeeds. History has five categories, newest-first ordering, day/product/segment filters, expandable details with reference IDs hidden by default, and 10 records per page. Finance charts use saved summaries and transactions; daily values are available on demand, while cumulative results preserve existing accounting calculations. No save migration was needed.

`npm.cmd test` passed **56/56 tests**: the 50-test M05 baseline plus six UI-model cases for navigation, history filtering, pagination, a 30-day-volume history fixture, and Quick Restock preview/atomicity.

Browser smoke evidence (local development server):

| Check | Method and observed result |
|---|---|
| Quick Restock | Bought 5 units of each product for ฿1,150; preview showed ฿3,850 cash and 70 storage spaces remaining. A 101-unit Rice proposal was rejected for exceeding capacity; confirmation stayed disabled and cash/stock were unchanged. |
| Event/save persistence | Normal Day remained selected after confirming stock and refreshing Day 1. The finished Day 30 Supplier Discount event also survived reload. |
| 30-day run | Opened all 30 days in a fresh seeded game; Day 30 finished with no Day 31 action. The saved run showed 404 visits, 17 sales, six purchases, and 30 finance summaries. This was a UI/persistence check, not an economy-balancing result. |
| History | The 30-day run displayed 404 visit records over 41 pages and 17 sales over two pages, with no more than 10 records rendered at once. Day/product filters narrowed sales; technical references appeared only after expanding details. |
| Navigation and mobile layout | All five views rendered at 360 CSS px with no horizontal page overflow. Keyboard arrows moved between history tabs while preserving focus. Reduced-motion styling was active under the browser preference. |
| Finance | Daily/cumulative controls and all four accessible trend charts rendered from the 30 daily summaries; cash inflow and outflow are charted separately. |

Presentation review can focus on the look and feel, shopkeeping flow, mobile usability, and whether the temporary illustrations support the intended cozy tone. Run `npm.cmd run dev`, then review the five views and complete a fresh game if desired. M06 did not include balancing or public release.

Known M06 limitations: the illustrations are original temporary SVG placeholders, not production artwork; sound and a tutorial are not included. The browser smoke pass exercised the deterministic Normal Day and Supplier Discount presentation, while all configured event descriptions and persistence have automated M05 coverage; it did not manually inspect every event in every view. A formal contrast audit and broad cross-browser playtest remain future work.

## Known limitations and design decisions

All economic values, probabilities and packaging weights are fictional gameplay parameters, not real supplier prices or measured environmental data. No sound files are included. The internal working brand is **Little Refill**; the repository and working project title remain Refill Shop Tycoon. Production art, final brand, and license are subject to owner approval. No license is granted by this documentation package.

| ID | Status | Decision |
|---|---|---|
| D01 | Proposed | Balanced experience, hand-drawn 2D, moderate complexity, sustainability + profit |
| D02 | Proposed | Starting cash ฿5,000, empty stock, 100 storage units, 50 reputation |
| D03 | Clarified | No negative cash; unpaid operating expenses accrue as liabilities |
| D04 | Clarified | Upgrades purchased after closing; usable next morning; no upgrades after Day 30 |
| D05 | Clarified | One product per visit; uniformly random requested quantity between 1 and segment maximum |
| D06 | Clarified | Prioritize overdue expenses at each cash receipt; allow opening even with debt |
| D07 | Reviewed | M07 tested four fixed policies across 400 seeded runs; findings were accepted for educational V1. Parameters remain synthetic and are not real-world validated. |
| D08 | Clarified | Integer satang ledger, seeded random generator, immutable completed-day records |
| D09 | Open | Final art, audio, accessibility playtest, brand and publishing license |

Decisions marked Clarified resolve ambiguities from the original GDD and are proposals for owner review, not externally validated facts.
