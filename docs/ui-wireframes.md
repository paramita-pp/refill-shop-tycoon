# UI/UX Wireframes — V1

These approved text wireframes remain the UI requirements reference; monetary and KPI examples are illustrative, not live data. M06 now implements the five-view browser interface using real saved state. Its illustrations are original temporary SVG assets; production artwork has not been supplied. See the M06 evidence in `../README.md` for implemented behavior and validation.

## Visual language

| Token | Value |
|---|---|
| Sage (primary) | #718A62 |
| Forest (text) | #354B36 |
| Cream (background) | #FAF7EE |
| Wood (surfaces) | #D9C5A7 |
| Amber (accent) | #D9A66D |
| Typography | Nunito headings, Inter body; system fallback |
| Style | Cozy hand-drawn 2D, wooden shelves, reusable glass jars, plants and natural light |

Use forest text on cream; verify contrast for other combinations, especially white on sage. Do not rely on red/green alone. Prefer a darker primary-action shade if needed for accessible contrast. Use original or licensed illustrations; avoid decorative badges, duplicate headings and dense dashboards. Prototype may use text placeholders until original artwork is available.

## Navigation

```mermaid
flowchart TD
    A[Main menu] --> B[New game / first-run tutorial]
    A --> C[Continue]
    B --> D[Shop dashboard]
    C --> D
    C --> G[Daily results if closing]
    C --> H[Final report if finished]
    D <--> E[Inventory and pricing]
    D <--> F[Finance]
    D --> K[Upgrades: preview only in planning]
    D --> S[Open shop / simulation]
    S --> G
    G --> F
    G --> U[Upgrades: purchase Days 1–29]
    U --> G
    G -->|Next day| D
    G -->|Day 30 completed| H
    H --> A
```

Resume routes according to saved phase; do not allow planning actions in closing. Completed report opens after Day 30 without another Next Day action.

## UI01 — Main menu / UI02 — Tutorial

```text
+----------------------------------------+
| LITTLE REFILL                          |
| [Original storefront illustration]     |
| [New Game]     [Continue]              |
| [How to Play]                          |
+----------------------------------------+
```

Continue disabled if no compatible save. New Game with an existing run opens a confirmation. Tutorial explains buy stock, set prices, open shop, review and next day; skippable. Sound setting is optional only if audio is later implemented; not a V1 requirement.

## UI03 — Shop (planning)

```text
+--------------------------------------------------+
| Little Refill                  Day 08 / 30 [Menu]|
| Cash ฿4,850 | Reputation 62/100 | Est. waste 3.2kg|
| [Original cozy shop illustration]                |
| Today's event: Rainy Day                         |
| Expect 30% fewer visitors                        |
| Storage [===========           ] 50 / 100         |
| [Inventory & Pricing]        [Open Shop]         |
| Shop       Inventory       Finance       Upgrades |
+--------------------------------------------------+
```

Show outstanding expenses when >0; distinguish them from cash. Event details and supplier price visible before buying. Opening with empty stock triggers an informative confirmation, not a block. Show phase and day; avoid implying a countdown. Upgrade art can change as effects activate.

## UI04 / UI05 — Inventory & Pricing

```text
+--------------------------------------------------+
| Inventory & Pricing                  Cash ฿4,850 |
| Space: 50 / 100                                  |
| Product      Stock  Supplier  Avg cost  Sell      |
| Rice           10      ฿30      ฿30     [45] [Buy]|
| Beans           8      ฿45      ฿45     [65] [Buy]|
| Oats            6      ฿55      ฿55     [80] [Buy]|
| Liquid Soap    10      ฿40      ฿40     [65] [Buy]|
| Dishwashing     8      ฿25      ฿25     [45] [Buy]|
| Detergent       8      ฿35      ฿35     [60] [Buy]|
| [Back to Shop]                                   |
+--------------------------------------------------+
```

Purchase dialog: product, quantity (integer input/stepper), today's supplier price, total cost, remaining cash/capacity; confirmed action only. Validation is inline and descriptive. Price control: allowed min/max, reference price and unit margin based on average cost (N/A if no stock), optional demand estimate by segment. Below-cost warning uses average cost when stocked, supplier cost when empty, clearly labeled. Estimate is not a guarantee; no RNG draws. Disable purchase if debt, insufficient funds, or wrong phase; read-only stock/prices after close.

Mobile: stack products into cards, keep Buy and price controls close to labels, no horizontal page overflow.

## UI06 — Simulating

```text
+----------------------------------------+
| Shop is open...                        |
| [Customer illustration / progress]     |
| Serving today's visitors               |
+----------------------------------------+
```

No gameplay choices during simulation. Open Shop is disabled immediately; display progress only if needed, respect reduced motion, and avoid artificial delays. The deterministic simulation commits immediately. After a successful commit, animate one original customer character for each customer segment that visited, moving across the shop illustration; show the actual visit count for each segment in an accessible text equivalent. The animation is presentation-only, does not represent every visitor individually, and never delays results or consumes random draws. Under reduced-motion preference, show the same characters and counts statically. If simulation fails, show error and retain last committed state; never duplicate records.

## UI07 — Daily results

```text
+----------------------------------------+
| Day 08 Complete                        |
| Visitors 16       Buyers 12            |
| Revenue ฿760     Profit ฿210           |
| Conversion 75%   Stockout rate 0%      |
| Cash / Inventory value / Outstanding   |
| Product | Units sold | Stock left      |
| Estimated packaging avoided +X kg     |
| Customer mix [animated segment figures and counts] |
| [Contextual insight]                   |
| [Finance] [Upgrades]    [Next Day]     |
+----------------------------------------+
```

Use dynamic insight from actual results (stockouts, weak margin, best seller); don't imply unavailable causal certainty. Show incurred expenses and actual cash payments separately if debt exists. After upgrades refresh cash and asset values. On Day 30 transition to report, not Next Day.

The customer figures are derived from recorded visits for the completed day, one figure per segment with at least one visit. They move across the shop scene only as a visual summary; counts remain visible and accurate if motion is reduced or unavailable.

## UI08 — Finance

```text
+----------------------------------------+
| Business Performance                   |
| Revenue | COGS | Operating Profit      |
| [Daily profit and cash trends]         |
| P&L: Revenue - COGS - Expenses         |
| Cash: Opening + Sales - Purchases      |
|       - Expenses paid - Upgrades       |
| Assets: Cash + Stock + Upgrade value   |
|         - Outstanding expenses         |
| Net assets | ROI                       |
+----------------------------------------+
```

Day and cumulative view. Chart axes and units visible. Include text equivalents to chart data. Closing summaries use actual ledger; during planning label current cash and purchases separately from past finalized-day reporting. N/A for zero denominator.

## UI09 — Upgrades

```text
+----------------------------------------+
| Grow Your Shop                         |
| Extra Shelving   +50 space     ฿800    |
| Better Signage   +15% visits   ฿1,000  |
| Dispensers       +5pp chance   ฿1,500  |
| Energy Savings   -฿25/day     ฿1,200  |
| [Buy / Owned / Available after close]  |
+----------------------------------------+
```

Show cost, effect and activation day. Confirm before purchase. Show why blocked (phase, debt, cash, already owned). Planning preview only; no purchase for Day 30.

## UI10 — Final report

```text
+----------------------------------------+
| Your First 30 Days                     |
| COMMUNITY CHAMPION  | Score 78/100     |
| Revenue | Operating profit | Cash      |
| Inventory | Upgrade value | Debt       |
| Net Assets | ROI | Reputation          |
| Est. packaging avoided | Upgrades      |
| [Daily trend chart]                    |
| [Score breakdown + journey insights]   |
| [Play Again]           [Main Menu]     |
+----------------------------------------+
```

Display four score components, achievement and honest insight based on the actual run. Play Again confirms overwriting saved game. Low-score players still receive a complete report and encouragement.

## Interaction and accessibility

- Responsive at 360px and above; test desktop and mobile. Consistent visible labels, readable text and focus states.
- Keyboard navigable controls, logical tab sequence, semantic form labels and error messages; focus results heading after simulation.
- Buttons have real actions and clear disabled explanations. Announce updates with appropriate live status text, avoid relying on color, and respect prefers-reduced-motion.
- Keep navigation and cash/day status available where practical; no mandatory animation or timers.
