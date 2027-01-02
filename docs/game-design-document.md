# Game Design Document — V1.0

**Status:** Approved V1 design baseline, 2027-01-01. Economic parameters remain unvalidated and no playtest results exist. See [Business Rules](business-rules.md) for normative mechanics.

## 1. Vision

> Build a small business. Reduce waste. Grow a greener community.

The player inherits a tiny neighborhood refill store and starts with ฿5,000. Over 30 days, they choose products, set prices, manage cash and stock, attract customers and invest in the shop. The goal is to build a financially viable, environmentally conscious business without real-time pressure.

| Attribute | Specification |
|---|---|
| Genre | Cozy business management simulation |
| Audience | Casual players, sustainability and small-business enthusiasts |
| Mode | Single player; turn-based; no timer |
| Platform | Browser, desktop and mobile |
| Play duration | Target 15–30 minutes per run |
| Language | English |
| Art | Warm hand-drawn 2D, cottagecore and minimal UI |
| Monetization | Free prototype; commercial model undecided |
| Persistence | Local browser auto-save, no accounts |

Design pillars: sustainability, business thinking, cozy experience and visible growth. Decisions should be interesting rather than spreadsheet-heavy: players see the shop and customer feedback as well as understandable numbers.

## 2. Scope

In scope: one shop; six products; three customer segments; purchase and pricing; daily simulated sales; profit, cash and liabilities; six random events plus normal days; four one-time upgrades; estimated packaging avoided; local save; a 30-day final report and restart; and presentation-only customer characters that move through the shop after a day's results are committed.

Out of scope: player-controlled character movement, real-time timers, multiplayer, employees, farming, crafting, production, shop expansion to multiple locations, e-commerce, payments, leaderboards, servers and real environmental impact certification.

## 3. Player experience

```mermaid
flowchart TD
    A[New or resumed game] --> B[Morning: review today's event]
    B --> C[Plan: buy stock and set prices]
    C --> D[Open shop]
    D --> E[Simulate customer visits and sales]
    E --> F[Close: review results and pay expenses]
    F --> G{Day 30?}
    G -->|No| H[Optional upgrades and save]
    H --> I[Next day]
    I --> B
    G -->|Yes| J[Final report and achievement]
    J --> K[Return to menu]
```

Each morning the game reveals the day's event. The player purchases stock and adjusts sale prices before opening. Opening simulates the entire day once. At closing, sales, unmet demand, expenses, debt, and reputation are summarized. Customer characters then provide a short visual representation of the day's actual customer-segment mix; this animation is decorative, does not delay the committed results, and does not change game state or random draws. Optional upgrades are available after closing Days 1–29 and take effect the next morning. The game always allows completion of Day 30, even if cash is exhausted. No premature game over.

First-run tutorial: explain buying a small assortment, prices vs demand, opening the shop, profit vs cash, and advancing a day. Provide concise contextual feedback and no mandatory long tutorial.

## 4. Initial economy

| Setting | Value |
|---|---:|
| Starting cash | ฿5,000 |
| Starting inventory | 0 |
| Shared capacity | 100 game units |
| Reputation | 50/100 |
| Daily base visitors | Uniform integer 15–25 |
| Visitor cap | 100/day |
| Daily base expenses | ฿80 (rent 40, water/electricity 20, maintenance 20) |
| Initial debt / upgrade asset value | ฿0 |
| Initial prices | Market prices |
| Number of days | 30 |

All values are synthetic and unbalanced. One game unit is either 1 kg or 1 L per product; capacity uses abstract unit slots, not physical mass or volume.

## 5. Products

| ID | Product | Category | Unit | Base cost (฿) | Market price (฿) | Packaging avoided (g/unit) |
|---|---|---|---|---:|---:|---:|
| P01 | Rice | Bulk food | kg | 30 | 45 | 15 |
| P02 | Beans | Bulk food | kg | 45 | 65 | 15 |
| P03 | Oats | Bulk food | kg | 55 | 80 | 20 |
| P04 | Liquid Soap | Personal care | L | 40 | 65 | 40 |
| P05 | Dishwashing Liquid | Household | L | 25 | 45 | 35 |
| P06 | Laundry Detergent | Household | L | 35 | 60 | 45 |

All products are available from Day 1. No spoilage or supplier lead time. Players can set whole-baht prices from 50% to 200% of market price (rounded inward). Stock purchases use integer quantities, weighted-average costing, and available cash/capacity.

## 6. Customers

| ID | Segment | Mix | Base purchase chance | Price sensitivity | Maximum price ratio | Max units/visit |
|---|---|---:|---:|---:|---:|---:|
| C01 | Budget Shopper | 45% | 80% | 1.6 | 1.15 | 2 |
| C02 | Eco Enthusiast | 30% | 85% | 0.6 | 1.50 | 3 |
| C03 | Convenience Shopper | 25% | 75% | 1.0 | 1.30 | 3 |

| Product | Budget | Eco | Convenience |
|---|---:|---:|---:|
| Rice | 30% | 10% | 15% |
| Beans | 20% | 15% | 10% |
| Oats | 5% | 20% | 10% |
| Liquid Soap | 10% | 25% | 15% |
| Dishwashing Liquid | 20% | 15% | 25% |
| Laundry Detergent | 15% | 15% | 25% |

Each visitor chooses exactly one desired product, checks stock and price, then may buy a randomly requested quantity. A high price raises margin but lowers demand. Convenience customers prefer household products through their preference weights; no independent convenience modifier in V1.

## 7. Financial and reputation mechanics

The ledger distinguishes revenue, COGS, gross profit, operating expenses, operating profit, cash, inventory carrying value, liabilities and upgrade asset value. Purchases reduce cash but do not immediately reduce profit; upgrades are capital expenditures with no depreciation within the 30-day game. No taxes, borrowing, interest, asset resale or salvage.

Reputation changes based on conversion and out-of-stock visits. Higher reputation increases future visitors. Detailed formula, debt settlement and rounding policy: [Business Rules](business-rules.md).

## 8. Daily events

| ID | Event | Probability | One-day effect |
|---|---|---:|---|
| E00 | Normal Day | 70% | None |
| E01 | Rainy Day | 7% | Visitors × 0.70 |
| E02 | Community Market | 6% | Visitors × 1.50 |
| E03 | Supplier Discount | 5% | Purchase cost × 0.85 |
| E04 | Supplier Price Increase | 5% | Purchase cost × 1.20 |
| E05 | Green Awareness Day | 4% | Mix: Budget 30%, Eco 50%, Convenience 20% |
| E06 | Maintenance Issue | 3% | Extra operating expense ฿150 |

Day 1 is always normal. Days 2–30 draw independently. Only one event is active; announce before planning, persist the result, expire after closing.

## 9. Upgrades

| ID | Upgrade | Cost (฿) | Effect |
|---|---|---:|---|
| U01 | Extra Shelving | 800 | Capacity +50 |
| U02 | Better Signage | 1,000 | Visitors × 1.15 |
| U03 | Refill Dispensers | 1,500 | Base purchase probability +0.05 (5 percentage points) |
| U04 | Energy Efficiency | 1,200 | Base daily expense −฿25 |

Each upgrade is purchased at most once, during closing on Days 1–29, only when cash covers it and no outstanding expenses exist. Effects begin the subsequent day. Visual changes should signal growth; do not require new stores or additional simulation systems.

The energy upgrade has a 48-day simple cash payback, longer than V1. Retain as provisional and explicitly evaluate whether it is strategically worthwhile; its book value remains in net assets, which may incentivize upgrades without cash payback.

## 10. Sustainability and final report

Estimated packaging avoided = sum of sold quantities multiplied by each product's synthetic grams saved. Show grams or kg with an explicit estimated label. Assume each sold unit avoids the corresponding conventional packaging; no lifecycle, CO2 or water claims.

Final report after Day 30 includes cumulative sales, COGS, operating profit, cash, inventory value, liabilities, upgrade book value, net assets, ROI, total visitors, conversion, stockout rate, estimated packaging avoided, final reputation, upgrades, daily trends and a short insight. Use actual simulated data.

| Dimension | Weight | Full-score target |
|---|---:|---|
| Financial | 40% | ROI 100% |
| Environment | 30% | 20 kg estimated packaging avoided |
| Reputation | 20% | 100/100 |
| Development | 10% | All four upgrades |

Ranks: Sustainable Tycoon (90+), Community Champion (75+), Growing Entrepreneur (50+), Small Shop Survivor (25+), Learning Journey (below 25). Score is bounded 0–100; see precise scoring rules.

## 11. Presentation and technical direction

See [UI Wireframes](ui-wireframes.md), [Data Dictionary](data-dictionary.md) and [Roadmap](development-roadmap.md). Keep domain engines separate from UI; use seeded randomness and local-only save state. No actual assets are supplied with this design.

## 12. Unvalidated balance and design review

Confirm player experience, visual direction, 30-day length, moderate difficulty, balanced profit/sustainability objective and engine-first development. All values above are starting hypotheses. Evaluate demand, price ceilings, customer mix, quantity distribution, inventory pressure, event variance, reputation feedback, cash starvation, upgrade payback/order, score thresholds, and actual play duration. Compare multiple strategies over shared seeds before adjusting the config. No simulation has yet been executed. Final brand, licensed art/audio and release platform remain open.
