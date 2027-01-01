# Data Model and Dictionary

Logical relational model for client-side JSON state; no database required. All monetary ledger values use integer satang unless noted. IDs are immutable strings. Day is an integer 1–30. Persist master config version and snapshot schema version. Derived fields must not become competing sources of truth.

## Relationships

```mermaid
erDiagram
    GAME_SESSION ||--|| SHOP_STATE : owns
    GAME_SESSION ||--o{ GAME_DAY : contains
    GAME_SESSION ||--o{ INVENTORY : maintains
    PRODUCT ||--o{ INVENTORY : identifies
    CUSTOMER_SEGMENT ||--o{ PRODUCT_PREFERENCE : assigns
    PRODUCT ||--o{ PRODUCT_PREFERENCE : defines
    EVENT ||--o{ GAME_DAY : affects
    GAME_DAY ||--o{ PURCHASE_TRANSACTION : records
    PRODUCT ||--o{ PURCHASE_TRANSACTION : references
    GAME_DAY ||--o{ CUSTOMER_VISIT : contains
    CUSTOMER_SEGMENT ||--o{ CUSTOMER_VISIT : classifies
    PRODUCT ||--o{ CUSTOMER_VISIT : requested
    CUSTOMER_VISIT ||--o| SALES_TRANSACTION : generates
    PRODUCT ||--o{ SALES_TRANSACTION : sold
    GAME_DAY ||--o{ EXPENSE_PAYMENT : records
    GAME_DAY ||--o{ SHOP_UPGRADE : purchased
    UPGRADE ||--o{ SHOP_UPGRADE : defines
    GAME_DAY ||--o| DAILY_SUMMARY : summarizes
```

## Master data

| Entity (grain) | Primary key | Fields and constraints |
|---|---|---|
| Product (one product) | productId | name:string, category:enum, unit:kg/L, baseCost:integer satang >0, marketPrice:integer satang >0 divisible by 100, wasteSavedGrams:integer ≥0 |
| CustomerSegment (one segment) | segmentId | name:string, mix:number [0,1], basePurchaseProbability:number [0,1], priceSensitivity:number ≥0, maxPriceRatio:number >0, maxUnitsPerVisit:integer ≥1 |
| ProductPreference (segment/product pair) | segmentId + productId | weight:number [0,1]; sum = 1 per segment |
| Event (one type including normal) | eventId | name:string, probability:number [0,1], visitorMultiplier:number >0, purchaseCostMultiplier:number >0, extraOperatingExpense:integer satang ≥0, optional customerMixOverride:map of segmentId to probability |
| Upgrade (one type) | upgradeId | name:string, cost:integer satang >0, effectType:capacity/visitors/purchaseProbability/operatingCost, effectValue:number |
| GameConfig (one version) | configVersion | initialCash, initialReputation, initialCapacity, baseOperatingCost, minVisitors, maxVisitors, visitorCap, durationDays, priceMinRatio, priceMaxRatio, scoringWeights, scoringTargets, rankThresholds, RNG algorithm version |

Exact master values live in GDD sections 4–10; normalize baht to satang when implementing config. Mix, event weights and preferences each sum to 1. Config is immutable for an existing run.

## State and transaction data

| Entity | Grain | Primary key |
|---|---|---|
| GameSession | One playthrough | sessionId |
| ShopState | One current state per session | sessionId |
| Inventory | One session/product | sessionId + productId |
| GameDay | One session/day | sessionId + day |
| PurchaseTransaction | One successful purchase action | purchaseId |
| CustomerVisit | One simulated visitor | visitId |
| SalesTransaction | One successful visit's sale | saleId |
| ExpensePayment | One settlement | paymentId |
| ShopUpgrade | One session/upgrade purchased | sessionId + upgradeId |
| DailySummary | One closed day (current closing summary may update until advancement) | sessionId + day |

### GameSession

| Field | Type | Constraint / meaning |
|---|---|---|
| sessionId | string | Unique |
| configVersion | string | Immutable for run |
| schemaVersion | integer | Compatible save schema |
| financeStartDay | integer | 1–31; first day with complete M04 accounting; 31 means no M04 day was played |
| createdAt | ISO timestamp | Session initialization |
| updatedAt | ISO timestamp | Last commit |
| initialSeed | string or integer | Deterministic replay seed |
| initialCapital | integer satang | 500000 by default |

### ShopState

| Field | Type | Constraint / meaning |
|---|---|---|
| sessionId | string FK | Session |
| currentDay | integer | 1–30 |
| phase | enum | planning / simulating (transient) / closing / finished |
| cash | integer satang | ≥0 |
| outstandingExpenses | integer satang | ≥0 |
| reputation | integer | 0–100 |
| storageCapacity | integer | Base plus active shelving; derivable |
| operatingCost | integer satang | Base minus active energy upgrade; excludes event |
| upgradeBookValue | integer satang | Sum purchased upgrade cost |
| randomState | object | Seeded generator state and algorithm version |
| activeEventId | string FK | Current event, persisted |
| revision | integer | Monotonic commit revision |

### Inventory

| Field | Type | Constraint / meaning |
|---|---|---|
| sessionId, productId | string FKs | Composite key |
| quantityOnHand | integer | ≥0 |
| inventoryValue | integer satang | ≥0, zero iff no quantity (positive costs) |
| averageUnitCost | derived number or null | inventoryValue / quantityOnHand; may be fractional satang; null if empty |
| sellingPrice | integer satang | Whole baht within allowed range |

### GameDay

| Field | Type | Meaning |
|---|---|---|
| sessionId, day | FK, integer | Composite key |
| eventId | string FK | Exactly one daily event |
| status | enum | planning / closed / finalized |
| openingCash, openingOutstanding, openingInventoryValue | integer satang | Snapshots before planning |
| openingInventory | map productId → quantity/value | Opening stock by product |
| openingReputation | integer | Demand uses opening rep |
| activeUpgradeIds | array string | Effects active that day |
| baseVisitors, visitorCount | integer or null | Set during simulation; absent while planning |
| eventApplied | object | Snapshot multipliers, mix, expense |

`openingInventory` includes an entry for every configured product, including products with zero quantity and zero value. This complete snapshot distinguishes an explicitly empty product balance from a missing or invalid product record and lets reconciliation compare each product without special cases. Day 1 is initialized with zeroed entries for all six products.

### PurchaseTransaction

| Field | Type | Meaning |
|---|---|---|
| purchaseId | string PK | Unique action |
| sessionId, day, productId | FKs | Source links |
| quantity | integer >0 | Units purchased |
| unitCost | integer satang | Event-adjusted supplier unit cost |
| purchaseCost | integer satang | quantity × unitCost |

### CustomerVisit

| Field | Type | Meaning |
|---|---|---|
| visitId | string PK | Unique in run |
| sessionId, day, segmentId, productId | FKs | Day, segment, preferred product |
| sequence | integer ≥1 | Stable order within day |
| outcome | enum | stockout / price_rejected / probability_rejected / purchased |
| priceRatio | number or null | Null if not evaluated |
| purchaseProbability | number or null | Null for zero stock; 0 for price rejection |
| requestedQuantity | integer or null | Drawn only on successful decision |
| soldQuantity | integer ≥0 | Zero unless purchased |
| unmetRequestedUnits | integer ≥0 | requestedQuantity minus soldQuantity if quantity drawn, otherwise 0 |

### SalesTransaction

| Field | Type | Meaning |
|---|---|---|
| saleId | string PK | Unique |
| sessionId, day, visitId, productId | FKs | visitId unique; successful visits only |
| quantity | integer >0 | Units sold |
| unitPrice | integer satang | Actual sale price |
| unitCost | derived number | Pre-sale average, possibly fractional satang |
| revenue | integer satang | Quantity × unitPrice |
| cogs | integer satang | Actual allocated COGS after rounding |
| wasteSavedGrams | integer ≥0 | Quantity × master estimate |

### ExpensePayment and ShopUpgrade

| Entity | Field | Type / meaning |
|---|---|---|
| ExpensePayment | paymentId | string PK |
| ExpensePayment | sessionId, day | FKs |
| ExpensePayment | source | sale_receipt / day_close |
| ExpensePayment | visitId | nullable FK; sale receipt only |
| ExpensePayment | amount | integer satang >0 |
| ShopUpgrade | sessionId, upgradeId | composite PK; no repeats |
| ShopUpgrade | purchasedDay | integer 1–29 |
| ShopUpgrade | effectiveDay | purchasedDay + 1 |
| ShopUpgrade | purchaseCost | integer satang; immutable snapshot |

### DailySummary

| Field | Type / definition |
|---|---|
| sessionId, day | composite PK |
| openingCash, closingCash | integer satang |
| openingOutstanding, outstandingExpenses | integer satang |
| purchaseCost, revenue, cogs, cashInflow, cashOutflow | integer satang |
| grossProfit, operatingProfit | signed integer satang |
| operatingExpenses, expensesPaid, upgradeCost | integer satang |
| openingInventoryValue, inventoryValue, upgradeBookValue | integer satang |
| netAssets | signed integer satang |
| visitors, buyingCustomers, stockoutVisits, unitsSold | nonnegative integers |
| unmetRequestedUnits, wasteSavedGrams | nonnegative integers |
| closingReputation | integer 0–100 |
| grossMargin, conversionRate, stockoutRate, roi | derived ratios; null for undefined denominators; ROI is null for legacy cutover saves with incomplete pre-M04 history |

Cumulative metrics are derived by summing daily transactions or summaries; final balance values are last-day snapshots, not sums.

Schema v2 adds `financeStartDay`. New games use Day 1. When migrating a v1 M03 save, preserve all recorded balances and transactions without retroactively applying expenses. A save in planning starts M04 accounting on its current, not-yet-simulated day; a save already in closing or finished starts on the following day (31 if already finished on Day 30). Completed pre-cutover days remain legacy history and are excluded from complete P&L and whole-run ROI; the UI must disclose this limitation. Migration is saved atomically before continuing.

## Integrity and persistence

- Validate every FK and unique key, enumerations, day bounds, probabilities, integer quantities and satang.
- One GameDay and DailySummary per day, with no skipped day; planning days lack a DailySummary. At most one sale per visit; sale day/product match visit.
- Completed purchases, visits, sales, expense payments and finalized summaries are immutable. During closing only the current summary is refreshed for upgrades. No duplicate simulation or state replay.
- Reconcile stock and inventory value per product, cash, outstanding expense and net assets (see BR20–21).
- Use one versioned localStorage snapshot; transient UI settings may be saved separately. Store active event/RNG state, preserve same-config runs and reject unknown save versions gracefully.
- Browser-local data is not backed up or synced. No personal data is collected. Reset requires confirmation and removes only this game's save.
