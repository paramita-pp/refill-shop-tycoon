# Little Refill — V1 Educational Business Simulator

**Suggested release tag:** `v1.0.0`
**Status:** Draft for owner review. No tag or GitHub Release has been created.

## About this release

Little Refill is a 30-day, browser-based educational simulation about the fundamentals of operating a small refill shop. It is designed for students, employees, data professionals, aspiring entrepreneurs, and small business owners who want to explore how inventory, prices, demand, cash, expenses, and investment interact.

## What is included

- Six products, three customer segments, daily seeded events, and a 30-day playthrough.
- Validated inventory purchasing, selling-price decisions, weighted-average inventory costing, customer visit and sales ledgers, expenses, liabilities, and financial reconciliation.
- Four capitalized one-time upgrades that activate the following day.
- Shop, Inventory & Pricing, Finance, Upgrades, and History views; Quick Restock preview; filtered and paginated transaction history.
- Daily summaries and a final report with financial results, score breakdown, achievements, and estimated packaging avoided.
- Presentation-only customer figures after daily simulation, with visit counts, reduced-motion support, and no effect on game state or random draws.
- Versioned browser-local save/restore using `localStorage`; no account, backend, or runtime package dependency.

## Educational framing

The simulation makes business concepts visible through play: inventory value and stockouts, price and margin trade-offs, simulated customer demand, accrual profit versus cash movement, unpaid operating expenses, capital expenditure, and daily/cumulative performance analysis. Packaging avoided uses fictional per-unit weights and is an estimate, not an environmental measurement.

## Verification evidence

- `npm.cmd test`: 62/62 automated tests passed on the M07 baseline and again on the M08 candidate after documentation and deployment-workflow changes.
- M07 executed 400 30-day runs: 100 shared seeds for each of four fixed policies, with daily reconciliation and save/restore checks. All runs completed and were profitable with positive closing cash under the study's specific simulated demand and restocking policy.
- A consolidated M07 browser verification covered the shop scene, customer animation lifecycle, refresh, reduced motion, desktop/mobile layouts, and Day 30 completion.
- The M08 local static-path smoke verified all five views, Quick Restock, finance/history, a simulated day, save/restore, reduced motion, and 360/1440 px layouts with no app console or network errors. This was not a deployed-site test.
- The static Pages workflow is manually dispatched, stages only browser-required files, and is pinned to the immutable merged M07 game commit. The website has not been deployed or verified live.

## Known limitations

- All prices, demand, probabilities, operating costs, upgrades, and packaging weights are synthetic. This is not a real-world business forecasting tool.
- The 400-run results depend on four fixed policies and one documented restocking heuristic; they do not prove universal profitability. The tested runs had relatively high profitability and ROI.
- Score saturation is possible for the tested policies. Energy Efficiency's direct operating-cost savings do not repay its purchase price within the 30-day run.
- First-time human playtesting (3–5 people), a formal color-contrast audit, and current Edge, Firefox, and Safari checks remain outstanding release checks.
- Saves are local to one browser profile/device. Temporary original SVG artwork is used; production art and sound are not included.
- Legacy saves with incomplete financial history disclose that limitation and do not receive a fully validated whole-run score.

## Demo and publication

Candidate URL: <https://paramita-pp.github.io/refill-shop-tycoon/>. It is not a verified live demo; GitHub Pages configuration and deployment remain owner actions. Publish this draft only after the owner reviews the open release checks and explicitly approves publication. Do not overwrite or recreate the existing portfolio tags.
