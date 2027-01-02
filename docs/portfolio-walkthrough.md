# Portfolio Walkthrough — Little Refill

## Suggested English video title

**From Business Rules to a 30-Day Refill Shop Simulator | Analytics Engineering Portfolio**

## Video description

Little Refill is a browser-based, 30-day business simulation built as an analytics engineering portfolio project. This walkthrough explores the player experience, deterministic simulation, transaction-ledger data model, financial reconciliation, automated tests, and the collaboration model behind an AI-assisted implementation.

The game's prices, probabilities, and packaging values are fictional. A 400-run, four-policy seeded baseline study is documented, but it does not establish real-world profitability or universal strategy performance. First-time human playtesting, a formal contrast audit, and broad cross-browser checks remain outstanding. The project is an educational simulation, not a commercial-ready game or validated forecasting tool.

## Walkthrough script (about 7 minutes)

### 0:00–0:40 — Introduction

“This is Little Refill, a small-shop simulation designed around a practical business question: how do daily decisions about inventory, pricing, demand, and investment flow through to cash, profit, and a final performance report? The game runs entirely in the browser and gives the player 30 simulated days to operate one neighborhood refill shop.”

### 0:40–1:25 — Business problem and product scope

“The challenge was to turn a set of product and customer assumptions into a complete, understandable operating cycle. Each day starts with an event and planning, continues with seeded customer visits and sales, and ends with expenses, settlement, reputation, and a summary. The packaging metric is explicitly an estimate; the project does not claim measured environmental impact.”

Show the shop overview, current phase, event card, cash, reputation, storage, and Day 1 results.

### 1:25–2:20 — Inventory and decision-making

“Inventory is not just a list of stock counts. A purchase changes cash and inventory carrying value; a sale reduces units and allocates cost of goods sold using weighted-average costing. Quick Restock lets the player preview cost, remaining cash, and capacity before confirming one validated batch.”

Open Inventory & Pricing. Show product cards, a Quick Restock preview, and the confirmation. Point out that selling prices and unit gross profit inform the decision without replacing the underlying business rules.

### 2:20–3:20 — Events, customers, and deterministic simulation

“The simulation uses a saved random seed and state, so the same starting conditions and actions can be replayed. Events are selected once and persisted before planning. Each visitor has a customer segment and a preferred product; availability and price influence whether they buy. The complete visit and sale history supports both player feedback and auditability.”

Show the selected event and a visit or sales history view. Explain that a repeatable scenario is useful for debugging and comparison, but determinism alone does not demonstrate that the economy is balanced.

### 3:20–4:35 — Finance and reconciliation

“The finance view distinguishes profit from cash. Purchasing inventory and upgrades uses cash immediately, but inventory purchases are not operating expenses and upgrades are capitalized. Operating expenses are recognized in full at closing, even when some amount remains unpaid. This is why the daily summary carries both cash and liabilities.”

Open Finance. Show daily/cumulative views and at least one trend. Explain the core reconciliation: net assets equal cash plus inventory value plus upgrade book value less outstanding expenses. Under these simplified rules, net assets also reconcile to initial capital plus cumulative operating profit.

### 4:35–5:20 — History and data quality

“Detailed records live in a dedicated history view, with filters and pagination so a long playthrough does not turn the shop screen into a giant ledger. The transaction records are the source for reports, while daily summaries provide a compact day-level view. Automated reconciliation tests check inventory, cash, debt, sales, and summary totals.”

Show one history tab, filter, pagination, and expandable details. Mention that migrated legacy saves disclose the missing historical finance instead of presenting a whole-run score as fully validated.

### 5:20–6:20 — Architecture and automated testing

“The app uses vanilla JavaScript modules, HTML, and CSS. Validated game actions connect the UI to the simulation, inventory, finance, and scoring logic. A versioned localStorage snapshot preserves state and random-generator progress. There is no backend, account system, or runtime dependency.”

Show the architecture diagram or source tree, then show `npm.cmd test` passing. Describe representative test coverage: deterministic replay, atomic validations, save migration, day transitions, scoring boundaries, and accounting reconciliation.

### 6:20–7:10 — Collaboration, limitations, and close

“The owner led the product direction, game requirements, economic decisions, validation, and UX choices. AI assistance was used for implementation, test development, browser checks, and documentation. The owner retained approval over scope and release decisions.”

“This is an educational simulation with fictional parameters. A shared-seed study explored four fixed policies, and its limits are documented; it is not a forecast of real-world profitability. First-time human playtesting, a formal contrast audit, and broad browser validation remain open. The illustrations are temporary, saves stay in the local browser, and no commercial-readiness claim is made. The project demonstrates how product rules, state, transactions, and analytics can come together in a complete playable workflow.”

## Recommended screen-recording sequence

1. Start on the title/project overview and briefly establish the 30-day business problem.
2. Show the Shop dashboard, event, current cash, reputation, storage, and daily result.
3. Open Inventory & Pricing and preview a valid Quick Restock batch before confirming it.
4. Open Finance and explain daily versus cumulative values, one trend chart, and reconciliation.
5. Open History, apply a filter, change pages, and expand a transaction detail.
6. Show Upgrades or the Day 30 report if available in the prepared recording save.
7. Switch to the architecture diagram/source tree and the automated test command/result.
8. End on the known limitations, owner/AI contribution split, and future M07 review gate.

## Concepts to highlight

- **Business modeling:** translating product, customer, event, and upgrade rules into a playable daily loop.
- **Transaction grain:** one purchase action, one visitor, one successful sale per buying visit, one expense payment, and one daily summary.
- **Analytics engineering:** deriving reports from saved transactions and summaries rather than inventing chart data.
- **Accounting integrity:** weighted-average COGS, accrued expenses, actual cash settlement, capitalized upgrades, and balance-sheet reconciliation.
- **Determinism and data quality:** persisted seeded RNG, reproducible scenarios, atomic invalid-action behavior, and daily/whole-run REC checks.
- **Human/AI collaboration:** owner-led requirements and product decisions separated from AI-assisted code, tests, and documentation.
- **Responsible claims:** synthetic economy parameters, policy-specific 400-run evidence, score saturation, simplified profitability, estimated packaging avoided, incomplete legacy history, and outstanding usability/accessibility/browser checks are clearly disclosed.
