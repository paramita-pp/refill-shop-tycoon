# Agent instructions — Refill Shop Tycoon

## Current phase
The V1 design is approved. M01 and M02 are merged into `main`. M02 has owner approval. The current authorized milestone is M03 (Customer & Sales Simulation), on `feature/m03-customer-sales`. Implement only M03; stop for owner review before beginning M04.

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
Do not add accounts, multiplayer, server storage, monetization, staff, farming, production, or character movement to V1. Do not claim balancing or browser tests passed unless executed. Do not publish or change repository visibility without owner consent.
