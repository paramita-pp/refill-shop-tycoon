# Refill Shop Tycoon

A cozy, turn-based browser game about running a small refill shop, balancing business performance with estimated packaging waste avoided.

**Status:** M01 project setup and game-state foundation implemented; V1 is not yet a playable game or playtested.
**Platform:** Desktop and mobile browsers.  
**Game length:** 30 simulated days, targeting 15–30 minutes per run.  
**Language:** English.  
**Stack:** HTML, CSS, vanilla JavaScript, browser localStorage; no backend.

## Design documents

| Document | Purpose |
|---|---|
| [Game design](docs/game-design-document.md) | Vision, scope, gameplay, economy and progression |
| [Business rules](docs/business-rules.md) | Normative formulas, state transitions and edge cases |
| [Data dictionary](docs/data-dictionary.md) | Entities, data types, keys and reconciliation |
| [UI wireframes](docs/ui-wireframes.md) | Screens, navigation and art direction |
| [Test cases](docs/test-cases.md) | Acceptance, reconciliation and balancing tests |
| [Development roadmap](docs/development-roadmap.md) | Milestones and release gates |
| [AGENTS.md](AGENTS.md) | Instructions for Codex and other coding agents |

## Run locally

This is the M01 project setup and game-state foundation. Inventory purchasing, pricing, sales simulation, finance, upgrades, scoring, and the complete game UI are not implemented.

Requirements:

- Node.js 20 or newer
- A modern browser

Start the static development server:

```powershell
npm run dev
```

If Windows blocks `npm.ps1` execution, use `npm.cmd run dev` instead. The test command can similarly use `npm.cmd test`.

Open <http://localhost:4173>. Initialize creates a saved Day 1 planning state; refresh restores the saved state. Reset saved game asks for confirmation and removes only this game's save. The page displays the M01 state as JSON for setup verification.

Run automated tests:

```powershell
npm test
```

The repository has no package dependencies. The test runner uses Node's built-in `node:test` module.

## M01 review evidence

The initial state follows BR01 and the GDD: Day 1 planning, ฿5,000 (500,000 satang), 100 capacity, reputation 50, zero debt, no upgrades, the normal event, and all six products at market price with zero stock and zero inventory value. Day 1's `openingInventory` explicitly contains all product IDs with zero quantity and value, matching the data dictionary; later day snapshots use the same complete-product convention.

M01 coverage in `tests/game-state.test.js` includes AC01, AC18, AC19–20, AC23–24, AC26, AC43, and AC47, plus phase-boundary, RNG persistence, and save-failure checks. Run with `npm test` (`npm.cmd test` on Windows if PowerShell blocks the npm script shim). Latest recorded result: 9/9 passing. A browser smoke test also verified initialization, refresh/restore, cancelling reset, confirming reset, and persistence of the reset after refresh. These checks do not replace a full-game browser/playability test.

Known M01 limitations: phase transitions are domain functions and are not yet a complete interactive game loop; no purchase, sales, finance, upgrade, or final-report behavior exists. Save data is local to the browser and is not synced or backed up. AC02–17, AC21–22, AC25, AC27–42, AC44–46, AC48, REC01–10, and NFR01–08 remain unverified/out of M01 scope.

## Original design and limitations

All economic values, probabilities and packaging weights are fictional gameplay parameters, not real supplier prices or measured environmental data. No image assets or sound files are included. The internal working brand is **Little Refill**; the repository and working project title remain Refill Shop Tycoon. The final brand, art assets and license are subject to owner approval. No license is granted by this documentation package.

## Decision register

| ID | Status | Decision |
|---|---|---|
| D01 | Proposed | Balanced experience, hand-drawn 2D, moderate complexity, sustainability + profit |
| D02 | Proposed | Starting cash ฿5,000, empty stock, 100 storage units, 50 reputation |
| D03 | Clarified | No negative cash; unpaid operating expenses accrue as liabilities |
| D04 | Clarified | Upgrades purchased after closing; usable next morning; no upgrades after Day 30 |
| D05 | Clarified | One product per visit; uniformly random requested quantity between 1 and segment maximum |
| D06 | Clarified | Prioritize overdue expenses at each cash receipt; allow opening even with debt |
| D07 | Unvalidated | All demand, event, pricing, expense, upgrade and score parameters need balancing |
| D08 | Clarified | Integer satang ledger, seeded random generator, immutable completed-day records |
| D09 | Open | Final art, audio, accessibility playtest, brand and publishing license |

Decisions marked Clarified resolve ambiguities from the original GDD and are proposals for owner review, not externally validated facts.
