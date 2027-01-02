# Development Roadmap

**Current status:** M06 UI/UX & Artwork is complete and included in `main` and the `v0.6.1-portfolio-baseline` tag. Portfolio preparation is merged; its Pages workflow remains pinned to that baseline. M07 technical implementation and seeded validation are prepared for pull request review on `feature/m07-testing-balancing`. The owner accepted the policy-specific baseline findings for the educational V1 and directed that economic parameters and scoring remain unchanged. Human playtesting, formal contrast auditing, and untested browser compatibility remain outstanding release checks. Continue M08 preparation after the M07 merge; Pages setup, deployment verification, and publication remain owner-gated. Estimates are provisional, excluding major art rework and approval delays.

| Milestone | Effort | Deliverable | Gate |
|---|---:|---|---|
| M00 Design approval | complete | V1 design approved | Owner approved |
| M01 Setup and state | complete | Static skeleton, config, seeded RNG, action/phase state, save contract | Merged into `main`; 9 M01 tests pass |
| M02 Inventory and price | complete; merged and approved | Purchases, price rules, weighted average, validations | AC02–06, AC11, AC14, AC19, AC27, AC33, REC01–03 |
| M03 Customer/sales | complete; merged | Seeded daily simulator, visit/sale ledger, partial event snapshots, sales UI | Merged into `main` at `7dc24fe`; 32 regression tests pass |
| M04 Finance | complete; merged and approved | Daily summaries, P&L, cash flow, debt settlement and reconciliation | AC10, AC12, AC21, AC34–36, AC45, REC01–10 (applicable); 42 regression tests pass |
| M05 Upgrades, events, score | complete; merged | Four upgrades, full event experience, final report and scoring UI | AC15–16, AC22–23, AC35, AC37–42, AC47; 50 regression tests pass |
| M06 UI and accessibility | complete; merged | Five responsive views, atomic Quick Restock, paginated history, finance visualizations, temporary original SVG art | NFR01, NFR03–04, NFR06–07, AC19; 56 regression tests and browser smoke checks pass |
| M07 Testing and balancing | prepared for pull request review | Customer animation, 100-seed × four-strategy study, 62 regression tests and browser checks | AC49–50 and REC01–10 technical evidence documented; human playtests, contrast audit, and Edge/Firefox/Safari checks remain release checks; owner accepted baseline findings without tuning |
| M08 Final Release | pending M07 merge | Baseline-pinned static deployment and final release preparation | Begin after M07 merge; owner enables Pages, dispatches workflow, verifies deployment, and approves any publication |

Total M01–M08: 24–36 hours. Suggested schedule: Week 1 domain engine and tests, Week 2 complete playable app, Week 3 balancing, visual polish and release. With a day job, time-box 8–12 hours/week; defer polish if necessary but not accounting integrity or required tests.

## Current and planned repository layout

```text
refill-shop-tycoon/
  README.md
  AGENTS.md
  docs/
    game-design-document.md
    business-rules.md
    data-dictionary.md
    ui-wireframes.md
    test-cases.md
    development-roadmap.md
  index.html
  package.json
  assets/
    images/
    characters/
    icons/
    audio/                (optional, future)
  src/
    main.js
    config/
      products.json
      customers.json
      events.json
      upgrades.json
      game-config.json
    engine/
      game-engine.js
      sales-engine.js
      inventory-engine.js  (M02)
      finance-engine.js
      event-engine.js
      scoring-engine.js
    state/
      game-state.js
      save-manager.js
    styles.css
  tests/
    game-state.test.js
    inventory-engine.test.js
    sales.test.js
    inventory.test.js
    finance.test.js
    scoring.test.js
    game-flow.test.js
```

The M01 foundation, M02 inventory/pricing engine, M03 sales simulation, M04 finance engine, M05 upgrades/events/scoring, and M06 responsive Little Refill experience are merged. M07 adds only the owner-approved presentation animation and validation/balancing evidence; it does not change mechanics or economy without a reviewed decision. Human playtesting and production artwork remain future work; M08 release readiness is prepared, with deployment and publication awaiting owner actions.

M03 includes the event snapshots and sale-receipt settlement required by BR11–BR18. M04 adds daily expense accrual and close settlement. M05 completes event presentation, upgrade purchasing/effects, and final scoring/reporting. M06 changes the presentation layer only; it retains the existing engines, save format, and economic configuration.

```mermaid
flowchart TD
    UI[HTML / CSS / UI] --> CTRL[Game controller / action validation]
    CTRL --> SALES[Sales and event engines]
    CTRL --> INV[Inventory engine]
    CTRL --> FIN[Finance and scoring]
    SALES --> INV
    SALES --> FIN
    INV --> STATE[State and transaction ledger]
    FIN --> STATE
    CTRL --> STATE
    CFG[Versioned master config] --> CTRL
    STATE --> SAVE[Versioned localStorage save]
```

Implementation: isolate deterministic domain functions from browser UI. Prefer native JS and a lightweight testing approach, with a static development server only if needed. No backend or external API. Validate each approved milestone with Node/browser tooling and retain seeded RNG behavior.

## Definition of Done

- [ ] Complete 30-day game with no unintended extra day.
- [ ] All 6 products, 3 customer segments, 6 events and 4 upgrades implemented.
- [ ] Purchase, price, inventory, sales, profit, cash, debt and packaging metrics reconcile.
- [ ] Save/resume, event persistence and duplicate-action protection work.
- [ ] Final report, score and restart work.
- [ ] AC, REC and NFR tests pass; report command/output and known gaps.
- [ ] Seeded balancing comparison recorded; owner reviews config and thresholds.
- [ ] 3–5 actual playtesters; document usability, difficulty and playtime.
- [ ] Keyboard and responsive design verified.
- [ ] Original/authorized assets with attribution, privacy and licensing reviewed.
- [ ] README with launch/build instructions and release notes updated.
- [ ] Owner approves publication and repository visibility.

## Version control

Suggested commits: `docs: add initial V1 game design baseline`, `feat: implement validated inventory actions`, `test: cover accounting reconciliation`. Keep design changes explicit. Review one milestone at a time. For playtests, use a private/local preview first. Publish later to a static hosting service or itch.io HTML game upload only after approval, using the then-current platform instructions.

## Remaining design and balancing work

The owner approved the V1 design and implementation. README D07–D09 and GDD section 12 retain unvalidated economic parameters and open brand/art/accessibility/publishing decisions for later review. Do not tune the economy or expand scope silently.
