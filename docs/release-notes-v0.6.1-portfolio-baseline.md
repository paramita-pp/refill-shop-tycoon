# Refill Shop Business Simulator — Portfolio Edition

**Release draft for:** `v0.6.1-portfolio-baseline`

**Status:** Prepared, not published. Publish only after owner approval.

## Overview

The Refill Shop Business Simulator is a 30-day, browser-based business simulation about operating a neighborhood refill shop. It demonstrates product and business-rule modeling, deterministic game state, transaction-based reporting, financial reconciliation, automated data-quality checks, and AI-assisted product implementation.

## Implemented features

- Six products, three customer segments, seeded daily events, and 30-day progression.
- Inventory purchasing, pricing, weighted-average costing, sales, operating expenses, and liability settlement.
- Four capitalized shop upgrades, next-day effects, final performance report, score, and achievement.
- Five responsive views, Quick Restock preview, finance visualizations, and filtered/paginated transaction history.
- Browser save/restore and reset using localStorage, with no account, backend, or runtime package dependency.

## Testing evidence

- `npm.cmd test`: 56/56 automated regression tests passed on the portfolio baseline.
- Tests cover deterministic behavior, save/restore, inventory and finance rules, event persistence, scoring boundaries, UI models, and REC01–REC10 accounting/inventory invariants.
- The reference browser scenario (buy 10 units of each product, open on Normal Day) reports revenue ฿1,720, COGS ฿1,075, operating profit ฿565, closing cash ฿4,340, and net assets ฿5,565.
- The reference scenario is functional evidence only; it is not evidence that the game is balanced.

## Live demo

**Pending deployment verification.** The candidate GitHub Pages URL is <https://paramita-pp.github.io/refill-shop-tycoon/>. Do not describe it as live until the owner enables Pages, manually dispatches the baseline-pinned workflow, and verifies the deployed app.

## Known limitations

- All economic parameters are fictional and have not completed the planned M07 multi-seed balancing or broad player testing.
- Packaging avoided is an estimate based on configured gameplay weights, not measured environmental impact.
- Save data remains in the current browser profile and is not synchronized or backed up remotely.
- SVG illustrations are temporary original artwork; production art and formal accessibility/cross-browser reviews remain future work.
- Migrated saves with incomplete historical financial records disclose the gap and do not receive a fully validated whole-run score.
- This is a portfolio prototype, not a balanced commercial-ready game.
