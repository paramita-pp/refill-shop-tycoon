# Agent instructions — Refill Shop Tycoon

## Current phase
The approved 30-day portfolio baseline (`v0.6.1-portfolio-baseline`, commit `26055cf`) includes M01–M06 and is merged into `main`; preserve its tags and immutable deployment target. M07 technical implementation and seeded validation are prepared for pull request review on `feature/m07-testing-balancing`. The owner accepted the documented policy-specific balance findings for the introductory educational V1 and directed that its economic parameters and scoring model remain unchanged. Keep 3–5 human playtests, formal contrast auditing, and untested Edge/Firefox/Safari compatibility documented as outstanding release checks. Proceed with M08 release preparation after M07 merges. Do not publish a release or change repository settings without explicit owner approval.

## Source of truth
- game-design-document.md: product scope and player experience.
- business-rules.md: normative calculations, state transitions, validations and timing.
- data-dictionary.md: entity contracts and accounting integrity.
- ui-wireframes.md: UI requirements; illustrative values are not live data.
- test-cases.md: functional and non-functional acceptance criteria.
- development-roadmap.md: milestone deliverables and review gates.

If documents disagree, stop and report the conflict; do not silently invent or change requirements. Business rules take precedence for calculations until a reviewed change updates all affected docs.

## Implementation workflow (after approval)
1. Propose small milestones with acceptance IDs and files to change.
2. Keep deterministic simulation, finance and inventory logic independent of UI.
3. Use vanilla JavaScript, HTML/CSS and localStorage. Avoid dependencies, backend, paid APIs, frameworks and scope expansion without approval.
4. Build pure domain functions and seeded tests before connecting UI. Use integer satang for monetary balances. Derive reports from immutable transactions.
5. Validate actions before mutation. Preserve atomic state/save boundaries; guard duplicate actions and day transitions.
6. Run relevant tests after each change. Report commands, results, failures and untested areas truthfully.
7. Never tune economy silently. Document config modifications, baseline comparisons, seed sets and balancing evidence.
8. Keep commits small and descriptive. Update documentation when approved requirements change.
9. Never include secrets, personal data, proprietary third-party assets, or unauthorized copyrighted material. Use original or appropriately licensed assets and record attribution.
10. Before release, test desktop/mobile, keyboard flow, save/resume, a full 30-day run and reconciliation invariants.

## Do not do
Do not add accounts, multiplayer, server storage, monetization, staff, farming, or production to V1. Do not add player-controlled movement or new gameplay effects to the customer animation. Do not claim balancing or browser tests passed unless executed. Do not publish or change repository visibility without owner consent.
