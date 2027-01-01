# Business Rules — V1

Normative proposed implementation rules. Values are fictional; see [GDD](game-design-document.md) for master tables. BR IDs link to [test cases](test-cases.md).

## Phase and transactional rules

- **BR01** Initialize a single active session at Day 1, planning, cash 500000 satang, no stock, no debt, reputation 50, capacity 100, market prices, no upgrades, and a persisted RNG seed/state.
- **BR02** Planning allows purchases and price changes; Open Shop is allowed even with no stock or cash. After successful simulation transition to closing or finished on Day 30. No repeat opening, purchase or price edit during closing/finished. Never create Day 31.
- **BR03** After closing Days 1–29 allow upgrades, then Next Day; activate previously purchased upgrades at the start of the next day, generate and persist one event, snapshot opening cash/debt/stock, reset transient day fields. Day 30 calculates final report after expenses and reputation updates with no upgrade purchase.
- **BR04** Validate phase, identifiers, quantities, price bounds, funds and capacity before mutation. Reject invalid actions without modifying game state, RNG or ledger. Use an action lock and atomic committed state replacement; one completed simulation per day even under rapid double click.
- **BR05** Save on successful purchases, price changes, upgrades, complete day simulation, initialization and next-day transition. Persist a single versioned snapshot, including RNG state, active event, ledger and phase. No partial committed simulation; on interruption restore prior durable state and rerun deterministically if still planning. If save fails, display an error and do not claim durable progress. For malformed/unsupported saves, prompt restart or recovery; never silently discard.

```mermaid
stateDiagram-v2
    [*] --> Planning
    Planning --> Planning: Purchase or price edit
    Planning --> Simulating: Open Shop once
    Simulating --> Closing: Commit results on Days 1–29
    Simulating --> Finished: Commit results on Day 30
    Closing --> Closing: Optional upgrade
    Closing --> Planning: Next Day
    Finished --> [*]: Return to menu
```

## Money and inventory

- **BR06** Use integer satang for monetary fields; display THB with two decimals where necessary. Round positive fractional satang half up. Do not round intermediate ratios unless explicitly required.
- **BR07** Purchase quantity must be a positive safe integer. Supplier unit cost = round(base cost in satang × active purchase multiplier); purchase total = quantity × unit cost. Check total inventory units + quantity ≤ current capacity. Require sufficient cash and no outstanding expenses. Deduct cash and increase quantity and value immediately; record purchase transaction.
- **BR08** Selling price must be an integer baht within [ceil(0.5 × market price THB), floor(2 × market price THB)]. Convert to satang. Below-cost prices are allowed with a warning, not automatically prevented.
- **BR09** Weighted-average unit cost = inventory value / quantity (derived, not rounded for ledger calculation). On sale, COGS = round(inventory value × sold quantity / current quantity); if sold quantity equals remaining quantity, allocate entire remaining value. Update stock and value simultaneously. When quantity is 0, value must be 0; average cost is null. No negative stock/value.
- **BR10** Sale revenue = sold quantity × price snapshot. Immediate cash receipt; allocate COGS by BR09. Store actual sale-time price, allocated total COGS and cost snapshot. Never recompute historic transactions using today's prices.

Example: buy 10 Rice at ฿30, 10 at ฿40 → 20 units, ฿700 value, ฿35 average. Sell 5 at ฿45 → revenue ฿225, COGS ฿175, remaining 15 units valued ฿525.

## Sales engine

- **BR11** Use seeded pseudorandom draws (uniform [0,1)); select a documented reproducible RNG algorithm in implementation. Use stable product/segment/event ID order for weighted draws. No draws from UI previews or validation. Day 1 event is E00 without an event draw; Days 2–30 select by event weights once and persist. Event applies only to that day.
- **BR12** Draw base visitors B as uniform integer 15–25 inclusive. Reputation factor R = 0.5 + reputation/100. Upgrade multiplier U = 1.15 if signage active, otherwise 1. Event multiplier E from day event or 1. Visitors = clamp(round(B × R × U × E), 0, 100).
- **BR13** For each visitor, draw one segment using active mix and one desired product using preference weights. If stock is zero, record a stockout visit and no purchase. Partial fill does not count as a stockout visit in V1; track unmet requested units separately.
- **BR14** Compute r = selling price / market price. Effective base probability = clamp(segment base + 0.05 if dispenser active, otherwise segment base, 0, 1). If r exceeds segment maximum, reject purchase; otherwise P = clamp(effective base × (1 − sensitivity × (r − 1)), 0, 1). Draw uniform random; buy if draw < P. Equality at max ratio is allowed. If rejected for price/random, classify no-purchase separately from stockout.
- **BR15** For successful purchase, draw requested quantity uniformly from 1 to segment max inclusive. Sold quantity = min(requested, available stock). Record one sale per successful visit and update state immediately. Record partial unmet units on visit. Settle previously outstanding expenses from the revenue before the next visit. No shopping basket with multiple product types.
- **BR16** At closing compute conversion = buying visits / visitors; stockout rate = zero-stock visits / visitors. If no visits, rates displayed N/A and no reputation change. Otherwise conversion ≥70%: +2; 40% ≤ conversion <70%: +1; <40%: −2. Stockout rate >30% adds −2. Events in V1 do not directly change reputation. Clamp final reputation to [0,100]; tomorrow uses updated value.

```mermaid
flowchart TD
    A[Draw segment and preferred product] --> B{Stock available?}
    B -->|No| C[Stockout visit]
    B -->|Yes| D{Price within segment ceiling?}
    D -->|No| E[Price rejection]
    D -->|Yes| F[Calculate probability and draw]
    F --> G{Buys?}
    G -->|No| H[No-purchase visit]
    G -->|Yes| I[Draw quantity and cap by stock]
    I --> J[Record sale, reduce stock, settle overdue debt]
    C --> K[Next visitor or close]
    E --> K
    H --> K
    J --> K
```

## Finance and liabilities

- **BR17** Operating expense = base ฿80 − ฿25 if energy upgrade active + event expense (฿150 for E06). Revenue is recognized at sale; COGS expensed at sale; operating expenses recognized in full at close even if unpaid.
- **BR18** Settle outstanding expenses with available cash at each sales receipt using min(cash, outstanding); at closing accrue today's expenses to outstanding and settle again with available cash. Record each settlement. Cash never negative; outstanding never negative. Debt blocks purchases and upgrades but not pricing or opening shop. Normal gameplay maintains cash × outstanding = 0 after settlement. No outside financing.
- **BR19** Daily and cumulative metrics: revenue = sum sale revenue; COGS = sum allocated COGS; gross profit = revenue − COGS; gross margin = gross profit / revenue (N/A if revenue zero); operating profit = gross profit − incurred operating expenses. Cash flow is based on actual collections and payments, not accrual profit.
- **BR20** Daily closing cash = opening cash + revenue − purchase cost − expenses paid (including prior-day debt payments) − upgrade cost. Closing outstanding = opening outstanding + incurred expenses − expenses paid. Closing inventory value = opening inventory value + purchase cost − COGS. Closing inventory quantity per product = opening quantity + purchased quantity − sold quantity.
- **BR21** Upgrade costs are capitalized, with book value equal to accumulated purchase price, no depreciation/resale. Net assets = cash + inventory value + upgrade book value − outstanding. ROI (ratio) = (net assets − initial capital) / initial capital; display as percent. Net assets must equal initial capital + cumulative operating profit, given these simplified rules. Upgrade purchases reduce cash but not profit or net assets immediately.
- **BR22** Closing results initially reflect post-sales/pre-upgrade finances. If an upgrade is purchased during closing, refresh the current day's closing summary and save atomically; freeze daily summary when Next Day is committed. Completed sales/purchases/settlements never change. Final day has no upgrade phase.
- **BR23** Buy one upgrade once on Days 1–29 in closing only, sufficient cash, no debt. Record cost and effective day = purchase day + 1; book value is recognized on purchase. Future effects are permanent and non-stacking for the same upgrade.

Example: start ฿5,000; buy 20 Rice at ฿30 (฿600); sell 12 at ฿45 (฿540); COGS ฿360, expenses ฿80. Profit ฿100, cash ฿4,860, inventory ฿240, net assets ฿5,100. Profitable despite declining cash.

## Sustainability and score

- **BR24** Packaging avoided grams = sum(quantity sold × product grams/unit). Store integer grams; convert to kg for display. Do not count purchases, waste from operations or rejected sales. Example: 20 Soap ×40 + 30 Rice ×15 = 1,250 g = 1.25 kg.
- **BR25** At Day 30 completion use end-of-day state. Score = round(40 × clamp(ROI ratio / 1.0, 0, 1) + 30 × clamp(grams / 20000, 0, 1) + 20 × reputation/100 + 10 × purchased upgrades/4). Rank the rounded score using thresholds 90,75,50,25. No extra score for having negative cash (not possible); negative ROI contributes zero financial points. Score is not a real business performance measure.

## Open balancing questions

All parameter choices need testing. In particular: 48-day energy payback; upgrade book-value and score incentives; high-price cutoff cliffs; base demand and stockout-driven negative reputation; potential no-stock/no-cash soft lock (completion remains allowed); 20 kg environmental target; 100% ROI target; score thresholds; 15–30 minute target with 30 turns. Changing any formula requires updating tests, config version and docs.
