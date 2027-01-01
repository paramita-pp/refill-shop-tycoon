# Refill Shop Tycoon

A cozy, turn-based browser game about running a small refill shop, balancing business performance with estimated packaging waste avoided.

**Status:** V1 design baseline (proposed; not yet implemented or playtested).  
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

This is the M01 project setup and game-state foundation. No later gameplay milestones are implemented.

Requirements:

- Node.js 20 or newer
- A modern browser

Start the static development server:

```powershell
npm run dev
```

If Windows blocks `npm.ps1` execution, use `npm.cmd run dev` instead. The test command can similarly use `npm.cmd test`.

Open <http://localhost:4173>. Use the Initialize game state button to create and save a valid M01 state in browser `localStorage`.

Run automated tests:

```powershell
npm test
```

The repository has no package dependencies. The test runner uses Node's built-in `node:test` module.

## Original design and limitations

All economic values, probabilities and packaging weights are fictional gameplay parameters, not real supplier prices or measured environmental data. No game source code, image assets, sound files, runtime or playable demo is included. The internal working brand is **Little Refill**; the repository and working project title remain Refill Shop Tycoon. The final brand, art assets and license are subject to owner approval. No license is granted by this documentation package.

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
