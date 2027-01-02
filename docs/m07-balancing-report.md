# M07 Testing & Balancing Report

## Status and scope

M07 implementation and technical checks are complete on `feature/m07-testing-balancing`, based on `4dfa979`, and are prepared for pull request review. The owner approved presentation-only moving customer characters and reviewed the balance findings, accepting them for V1 as an introductory educational business simulator. The owner directed that existing economic parameters and scoring rules remain unchanged. The animation uses the existing original customer-segment SVGs, appears after committed daily results, displays actual segment counts in accessible text, is removed when its animation finishes, and becomes static under reduced-motion preference.

No approved economic configuration values, score weights, thresholds, or business rules were changed. The seed study below describes results under specific policies; it is not a claim that the game is commercially balanced or that every strategy or play style is profitable.

## Reproducible balance study

Run from the repository root with `npm.cmd run balance:m07`. It writes one row per run to [m07-balancing-results.csv](./m07-balancing-results.csv) and prints percentile summaries.

| Study parameter | Value |
|---|---|
| Configuration | `1.0.0` |
| Shared initial seeds | `m07-shared-001` through `m07-shared-100` |
| Strategies | 4 strategies × 100 seeds = 400 runs |
| Duration | 30 days per run; 12,000 simulated day closes |
| Reconciliation and persistence | REC01–08 asserted each day; each daily closing snapshot saved and restored before continuing; whole-run completion and balances checked under REC09–10 |
| Percentiles | Linear interpolation over sorted runs; median is P50 |

Each day uses the same deterministic inventory policy:

- Target 20 units per product, constrained by available storage and cash.
- Retain ฿500 (50,000 satang) as a cash reserve.
- Skip restocking while expenses are outstanding.
- Prioritize products by previous-day stockouts, descending; break ties by configured product order. Allocate one unit per product in repeated rounds until the target, cash, or storage limit is reached.
- Set each price to the strategy multiplier times market price, rounded to the nearest whole baht and clamped to approved price bounds.
- For the growth strategy only, attempt upgrades after closing Days 1–29 in ascending cost, then upgrade-ID order, only when debt-free and at least the ฿500 reserve remains. Upgrade effects continue to follow the approved next-day activation rule.

| Strategy | Price policy | Upgrade policy |
|---|---:|---|
| Low-price | 0.90× market | None |
| Balanced | 1.00× market | None |
| Premium | 1.25× market | None |
| Growth | 1.00× market | Buy affordable upgrades under the fixed policy above |

The same initial seed is used across strategies; later random draws can diverge as sales outcomes consume different numbers of draws. The seed, configuration version, accounting metrics, score, upgrade timing, and run outcomes are retained in the CSV.

## Outcome distributions

The following values are P10 / median / P90. Monetary values are THB, ROI is a percentage, and packaging avoided is an estimate.

| Strategy | Revenue | Operating profit | Closing cash | ROI | Score |
|---|---:|---:|---:|---:|---:|
| Low-price | 59,239.70 / 62,482.50 / 66,969.80 | 14,997.70 / 16,173.53 / 17,679.58 | 17,760.88 / 19,001.38 / 20,405.63 | 299.95% / 323.47% / 353.59% | 90 / 90 / 90 |
| Balanced | 58,824.50 / 62,732.50 / 67,466.00 | 19,027.15 / 20,386.41 / 22,041.17 | 21,340.38 / 23,037.25 / 24,863.20 | 380.54% / 407.73% / 440.82% | 90 / 90 / 90 |
| Premium | 24,752.40 / 28,930.50 / 33,485.40 | 9,535.54 / 11,682.91 / 13,970.79 | 11,108.88 / 13,090.13 / 15,638.10 | 190.71% / 233.66% / 279.42% | 58 / 62.5 / 68 |
| Growth | 69,642.50 / 75,490.00 / 81,255.50 | 23,484.11 / 25,720.37 / 27,696.93 | 21,058.25 / 23,604.25 / 25,712.55 | 469.68% / 514.41% / 553.94% | 100 / 100 / 100 |

| Strategy | Conversion % P10 / median / P90 | Stockout % P10 / median / P90 | Packaging P10 / median / P90 | Reputation P10 / median / P90 | Upgrades | Profitable runs | Debt / cash-depletion runs | Achievement |
|---|---|---|---|---|---:|---:|---|---|
| Low-price | 85.05 / 86.79 / 88.20 | 1.15 / 2.28 / 3.57 | 32.31 / 34.07 / 36.63 kg | 100 / 100 / 100 | 0 | 100/100 | 0 / 0 | Sustainable Tycoon: 100/100 |
| Balanced | 76.76 / 79.00 / 80.71 | 0.68 / 1.49 / 2.89 | 29.39 / 31.10 / 33.30 kg | 100 / 100 / 100 | 0 | 100/100 | 0 / 0 | Sustainable Tycoon: 100/100 |
| Premium | 33.19 / 36.21 / 39.30 | 0.00 / 0.19 / 1.32 | 9.77 / 11.78 / 13.76 kg | 17 / 23 / 35.1 | 0 | 100/100 | 0 / 0 | Growing Entrepreneur: 100/100 |
| Growth | 81.71 / 83.17 / 84.81 | 0.69 / 1.74 / 2.80 | 34.35 / 37.68 / 40.11 kg | 100 / 100 / 100 | 4 | 100/100 | 0 / 0 | Sustainable Tycoon: 100/100 |

Rates in the conversion and stockout columns are percentages.

All runs reconciled and finished Day 30. No run ended in debt or with a zero closing cash balance. The growth strategy bought all four upgrades in all 100 seeds: Extra Shelving on Day 1; Better Signage on Days 1–3; Energy Efficiency on Days 1–3; and Refill Dispensers on Days 2–6.

In paired growth-versus-balanced comparisons, growth produced higher revenue, operating profit, ROI, conversion, and score in all 100 seeds, and higher packaging avoided in 99/100. Balanced had a lower stockout rate in 59/100 seeds and higher closing cash in 43/100; reputation tied in 99/100, with balanced higher once. This indicates meaningful trade-offs, but the growth policy dominates several headline outcomes in this tested policy/seed set.

The minimum/maximum operating-profit runs are retained in the CSV; the seeds were low-price `m07-shared-032` / `m07-shared-006`, balanced `m07-shared-043` / `m07-shared-030`, premium `m07-shared-018` / `m07-shared-054`, and growth `m07-shared-043` / `m07-shared-097`.

## Accepted V1 limitations; no tuning performed

- **Score saturation:** Every low-price and balanced run scored 90, while every growth run scored 100. All 300 reached the Sustainable Tycoon achievement. The approved ROI component target was reached in every run; low-price and balanced also met the packaging and reputation targets. Consequently, the current score has limited ability to distinguish those policies. The owner accepts this limitation for the educational V1 and has directed that the scoring model remain unchanged.
- **Strategy-specific results:** Growth exceeded balanced on revenue, operating profit, ROI, conversion, and score for every paired seed, but stockout and closing-cash comparisons were mixed. This fixed-policy comparison does not establish that growth is universally best or that other valid play styles produce similar results.
- **Simplified profitability:** All 400 tested runs were profitable, debt-free, and ended with positive cash under the same simulated demand model and documented restocking heuristics. This is not a stress test of arbitrary player decisions, real supplier/customer behavior, or real-world business profitability.
- Premium pricing reduced median conversion to 36.21%, median reputation to 23, and median packaging avoided to 11.78 kg; it remained profitable in this study.
- **Upgrade payback:** Energy Efficiency costs ฿1,200 and saves ฿25 per active day. Even if purchased after Day 1, its maximum direct saving through Day 30 is ฿725; it does not recover its purchase cost from operating-cost reduction alone during this run. Any other gameplay value is separate from this direct-payback calculation.

These are disclosed V1 limitations, not proposed parameter changes. The owner reviewed and accepted the findings for the introductory educational simulator. Preserve the approved economy and scoring model; any later revision requires a separately approved product decision and evidence.

## Regression and browser verification

- `npm.cmd test`: 62/62 passed (56 existing regression tests and 6 M07 tests).
- AC49: unit tests cover stable segment grouping, day filtering, empty visits, and non-mutation. Browser checks confirmed that saved visit counts match the figures and accessible text after refresh; reduced motion removes movement while retaining static characters and counts.
- AC50: unit tests verify all six saved quantities remain keyed to fixed product anchors without mutating inventory. Browser checks confirmed the shop illustration and stock indicators in planning, closing, and finished phases; normal-motion figures were removed after animation, refreshing a closing save replayed the figures, and advancing during animation cleared them. Under reduced motion, refresh retained static figures. The 30-day finished report remained visible.
- Asset diagnosis: the original browser page at `localhost:4173` returned the SVG sprite with status 200 but `Content-Type: application/octet-stream`, preventing external SVG `<use>` symbols from rendering. The relative asset URL resolves correctly, and the checked-in `src/dev-server.js` maps `.svg` to `image/svg+xml`. A test server on port 4174 returned status 200 with the correct MIME type and rendered the full scene. The stale listener on 4173 was restarted; it now returns `image/svg+xml` and the provided page renders the shop interior. CSS explicitly layers the illustration, inventory markers, and customer animation without covering the scene.
- Product inventory indicators are rendered from saved inventory by product ID at stable positions. After reloading a saved closing state, the serialized save remained byte-for-byte unchanged through animation cleanup. No simulation results, RNG, accounting, or inventory logic was changed.
- Browser Quick Restock smoke test on a fresh game: previewed 10 units of each product for ฿2,300, ฿2,700 remaining cash, and 40 remaining capacity; confirmation produced six purchase records and 60/100 stock.
- Browser full-run smoke test continued a saved Day 4 closing state through Day 30: finished with 30 summaries, no Day 31 action, and a final report that remained available after refresh. Play Again confirmation reset to Day 1 planning. The automated study independently completed 400 fresh 30-day runs.
- Responsive checks at 360, 768, and 1440 CSS pixels found no horizontal page overflow. The rendering fix was rechecked at 360 px mobile and 1440 px desktop; measured document widths were 345/360 px and 1425/1440 px. Keyboard activation advanced the day and opened the shop; keyboard focus remained visible. Tested browser: Chromium 150 in the VS Code-integrated browser.
- NFR02: ten browser-engine trials of 100 visits each measured 11.15 ms median and 17.2 ms maximum for `simulateDailySales`, below the 1-second limit. Fixture setup used a controlled visitor multiplier only to exercise the 100-visitor cap; no game configuration or saved player state was changed. Test machine: Windows 11 Home, AMD Ryzen 5 Microsoft Surface (R) Edition.

## Remaining limitations and next steps

- **Outstanding release checks:** NFR04's 3–5 first-time human playtests have not been performed; automated and agent-run checks cannot establish whether the game is easy to understand, enjoyable, or appropriately challenging. This is especially important given the owner's separate usability feedback.
- **Outstanding release checks:** NFR05 was checked only in Chromium 150, not current Edge, Firefox, or Safari. A formal color-contrast audit also remains outstanding. Do not mark these checks complete without performing them.
- No gameplay or economic values were changed. The seed study evaluates one fixed stocking heuristic and four price/upgrade policies; its results are not universal strategy guarantees.
- M08 release preparation is to proceed after M07 is merged. GitHub Pages settings, deployment, release publication, and any change to repository visibility remain separate owner-gated actions.
