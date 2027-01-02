# Acceptance Criteria and Test Cases

**Status:** Acceptance criteria for V1. M01–M06 automated coverage and execution evidence are tracked in [README](../README.md); M07 customer-animation, shop-scene, and seeded-study evidence is in the [M07 report](./m07-balancing-report.md). Criteria without documented execution remain unrun. All acceptance checks must pass before release. Use seeded RNG or controlled draws for deterministic tests. Currency examples are THB; assertions use integer satang.

## Functional acceptance

| ID | Rule | Scenario / setup | Expected |
|---|---|---|---|
| AC01 | BR01 | New game | Day 1 planning, cash ฿5,000, stock 0, capacity 100, reputation 50, no debt/upgrades, market prices, normal event |
| AC02 | BR07 | Day 1 buy Rice 10 | Cash ฿4,700, quantity 10, value ฿300, one purchase |
| AC03 | BR04,07 | Cash ฿100; buy Rice 10 | Rejected, no state/ledger/RNG change |
| AC04 | BR07 | Space remaining 2; buy 3 | Rejected, no mutation |
| AC05 | BR08 | Set Rice price −1, NaN, or fractional baht | Rejected |
| AC06 | BR08 | Rice price 22 or 91 | Rejected; 23 and 90 accepted |
| AC07 | BR13 | Visitor wants out-of-stock item | Stockout visit, no sale |
| AC08 | BR15 | Successful buyer requests 3, stock 2 | Sell 2, stock 0, unmet units 1; no zero-stock visit |
| AC09 | BR09,10 | Sell Rice 5 at ฿45, cost ฿30 | Revenue ฿225, COGS ฿150, gross profit ฿75 |
| AC10 | BR17,19 | Gross profit ฿75, base OPEX ฿80 | Operating profit −฿5 |
| AC11 | BR09 | Buy 10 at ฿30 and 10 at ฿40; sell 5 | Avg cost ฿35, COGS ฿175, stock 15/value ฿525 |
| AC12 | BR19 | Zero revenue | Margin N/A; operating profit = −expenses |
| AC13 | BR12 | B=20, rep=50, no signage, rain | 14 visitors |
| AC14 | BR07,11 | Supplier discount, buy Rice 10 | Unit cost ฿25.50, total ฿255 |
| AC15 | BR23 | Buy shelving after Day 1 close | Cash −฿800; book value +฿800; capacity stays 100 today, becomes 150 Day 2 |
| AC16 | BR23 | Try same upgrade again | Rejected, unchanged |
| AC17 | BR24 | Sell 10 Liquid Soap | 400 g packaging avoided |
| AC18 | BR02,04 | Double-click Open Shop | Exactly one simulation and summary |
| AC19 | BR05 | Refresh after buying/edit price | Restore last committed inventory, cash, prices, event/RNG |
| AC20 | BR05 | Refresh after successful close | Resume closing, no duplicated sales |
| AC21 | BR18 | Cash ฿30, no revenue, expense ฿80 | Pay ฿30, outstanding ฿50, cash 0, profit −฿80 |
| AC22 | BR25 | Complete Day 30 | Finished, final report from actual state |
| AC23 | BR02,03 | Request Next Day after finish | No Day 31; unchanged |
| AC24 | BR05 | Reset existing save | Cancel preserves; confirm clears save and restarts when requested |
| AC25 | BR16 | Rep 99, conversion 80%, no stockouts | Final 100; rep 1 and penalty −4 returns 0 |
| AC26 | BR11 | Same seed, config, actions | Same events, visits, outcome, totals (exclude timestamps/IDs) |

## Additional boundary and integrity checks

| ID | Rule | Scenario | Expected |
|---|---|---|---|
| AC27 | BR07 | Buy 0, −1, 1.5, invalid product, nonfinite input | Rejected atomically |
| AC28 | BR14 | Budget at market price | P=0.8; at ratio 1.15 P=0.608; above 1.15 P=0 |
| AC29 | BR14 | Eco at market price with dispenser | P=0.90; max ratio still 1.50 |
| AC30 | BR12 | B25, rep100, signage, market | round(25×1.5×1.15×1.5)=65; cap 100 under injected extreme inputs |
| AC31 | BR16 | Conversion exactly 40%, exactly 70%; stockout exactly 30% | +1, +2 respectively; no stockout penalty at exactly 30% |
| AC32 | BR16 | Zero visitors via controlled fixture | Ratios N/A, reputation unchanged |
| AC33 | BR09 | Stock 3, value 100 satang; sell 1 three times | COGS allocations 33,34,33 (sum 100), quantity/value 0 |
| AC34 | BR18 | Start cash 0/debt ฿50; sell goods worth ฿70 | Pay overdue ฿50; cash ฿20 before today's close; ledger payment recorded |
| AC35 | BR18,23 | Attempt buy/upgrade while debt exists | Rejected; pricing/open shop remain possible when planning |
| AC36 | BR17 | Maintenance event, energy active | Expense ฿205 (80−25+150), incurred fully |
| AC37 | BR11 | Day 1, repeated refresh; Day 2 draw | E00 Day 1; same persisted Day 2 event after refresh; no repeat draw |
| AC38 | BR23 | Upgrade in planning or after Day 30 | Rejected |
| AC39 | BR21,22 | Purchase upgrade after close | Profit/net assets unchanged; cash falls, upgrade asset rises; summary updated then finalized |
| AC40 | BR25 | ROI ratio .6, waste 18.5kg, rep88, upgrades 3 | Score round(24+27.75+17.6+7.5)=77, Community Champion |
| AC41 | BR25 | ROI negative, waste 0, rep0, upgrades0 | Score 0, Learning Journey |
| AC42 | BR25 | ROI ≥1, waste ≥20kg, rep100, upgrades4 | Score 100; Sustainable Tycoon |
| AC43 | BR05 | Inject malformed snapshot or save failure | Explain issue; no silent reset/success claim; recover last durable state if possible |
| AC44 | BR04,05 | Refresh/interruption before simulation commit | No partial day recorded; deterministic retry from original RNG/state |
| AC45 | BR03,18 | Zero cash and inventory, debt outstanding | Can open and proceed through Day 30 without borrowing |
| AC46 | BR10 | Change price after previous day | Prior sale prices/revenue/COGS unchanged |
| AC47 | BR11,13 | Validate config probability distributions | All normal mixes/preferences and event weights sum to 1; E05 mix sums to 1 |
| AC48 | BR04 | Invalid action between simulation phases | Rejected without changing ledger or state |
| AC49 | UI06–07 | Complete a day with visits from multiple segments, then with no visitors | Show one original animated character per segment actually represented and its actual count; show none for zero visits. The animation is non-blocking, does not change game state/RNG, and becomes static under reduced-motion preference. |
| AC50 | UI06, AC49 | View the shop during planning, customer animation, closing, and finished phases; refresh or advance during animation | Shop interior remains visible, and all six stock counts stay attached to their product positions and reflect saved inventory. Normal-motion customer figures are removed when their animations finish; phase changes and refresh restore the scene without changing simulation state. Reduced-motion mode retains static figures. |

## Reconciliation tests (each day and whole run)

| ID | Assertion |
|---|---|
| REC01 | Per product: opening qty + purchases − sales = closing qty ≥0 |
| REC02 | Per product: opening value + purchase cost − allocated COGS = closing value ≥0 |
| REC03 | Opening cash + sale revenue − purchases − actual expense payments − upgrade costs = closing cash ≥0 |
| REC04 | Opening outstanding + incurred expenses − actual expense payments = closing outstanding ≥0 |
| REC05 | Revenue − COGS = gross profit; gross profit − incurred expenses = operating profit |
| REC06 | Sum sale revenue/COGS/packaging grams/quantity equals daily summary fields |
| REC07 | Buying visits + non-buying visits = visitors; sales count = buying visits; stockouts are subset of non-buying visits |
| REC08 | Closing net assets = cash + stock value + upgrade book value − outstanding = initial capital + cumulative operating profit |
| REC09 | No duplicate IDs, orphan dimensions, skipped days or >1 sale per visit |
| REC10 | Final additive metrics equal sum of daily summaries; balances equal Day 30 snapshots |

Example full-day fixture: initial cash ฿5,000, buy 20 Rice ×฿30, sell 12 ×฿45, base expense ฿80. Revenue ฿540, COGS ฿360, profit ฿100, cash ฿4,860, stock 8, value ฿240, net assets ฿5,100.

## Non-functional and UX acceptance

| ID | Requirement | Verification |
|---|---|---|
| NFR01 | Responsive from 360px width | Inspect 360, 768 and desktop widths; no page overflow or clipped controls |
| NFR02 | Simulate 100 visits in ≤1 s on documented test machine | Repeat benchmark excluding intentional UI animation; record device/browser and elapsed time |
| NFR03 | Accessible keyboard flow | Complete core day loop without mouse; visible focus and semantic labels; verify contrast and reduced motion |
| NFR04 | New user can open shop within 3 minutes | Observe first-time playtesters; record task time and errors |
| NFR05 | Browser compatibility | Current tested Chrome, Edge, Firefox, Safari; record versions and limitations |
| NFR06 | Privacy / offline-capable core | No personal data, backend or paid API; game usable after assets load without external requests for core logic |
| NFR07 | Persistence | Close/reopen tab, refresh planning/closing/finished, verify saved state and reset confirmation |
| NFR08 | Full game | Complete 30 days with at least three varied strategies; verify report and restart |

## Balancing protocol (baseline performed)

The M07 baseline used config `1.0.0`, 100 shared seeds (`m07-shared-001` through `m07-shared-100`), 30 days, and four strategies: low-price 0.90×, balanced 1.00×, premium 1.25×, and growth 1.00× plus eligible upgrades. The exact stock target, cash reserve, allocation/tie-breaking, rounding, upgrade order, reconciliation, and percentile policy are recorded in the [M07 report](./m07-balancing-report.md). Do not label these strategies optimal.

The study captured per run: seed, strategy, config, revenue, profit, closing cash, debt, inventory value, ROI, total estimated packaging avoided, conversion, stockout, reputation, upgrade timing and score. The summary and P10/median/P90 comparisons are in the [M07 report](./m07-balancing-report.md), and raw rows are in the [results CSV](./m07-balancing-results.csv). All 400 runs completed with daily reconciliation checks. The owner accepted the policy-specific findings for the educational V1 and directed that economic parameters and scoring remain unchanged. Human playtests, formal contrast auditing, and Edge/Firefox/Safari compatibility remain outstanding release checks.

The study is descriptive for the documented policies and does not establish universal or real-world profitability. Disclose score saturation, simplified simulated profitability, Energy Efficiency's direct-payback gap, and strategy-specific results as documented in the [M07 report](./m07-balancing-report.md). Do not tune the approved economy or score model for V1. Conduct 3–5 first-time playtests and record task time, confusion, perceived fun, and difficulty as an outstanding release check.

## Release evidence

For each test record ID, date, build/commit, input/seed, expected, actual, pass/fail and screenshot/log link if appropriate. Unexecuted tests must remain marked Not Run. M04–M06 evidence is recorded in [README](../README.md), and M07 evidence is in the [M07 report](./m07-balancing-report.md); remaining unexecuted release checks remain Not Run.
