# V1 Release Preparation Checklist

**Suggested tag:** `v1.0.0`

**Release title:** *Little Refill — V1 Educational Business Simulator*
**Status:** Prepared for owner review; not published or deployed.

## Baseline and scope

- [x] M07 merged to `main`; M08 branch is based on the merged M07 commit.
- [x] Preserve the 30-day duration, approved business rules, economic parameters, score model, deterministic RNG, save compatibility, and customer animation behavior.
- [x] Preserve `v0.6.0-business-simulator` and `v0.6.1-portfolio-baseline`; no `v1.0.0` tag has been created.
- [x] Document the M07 limitations and owner acceptance in the [balancing report](m07-balancing-report.md).

## Static deployment readiness

- [x] No production build is required; the browser application is static HTML, CSS, ES modules, JSON configuration, and SVG.
- [x] Relative module and asset references support the GitHub Pages project subpath.
- [x] The manually dispatched workflow checks out the immutable merged M07 game commit `0852dc374ea9c4f3bda0d1717bc9ff23a60e0753`.
- [x] Workflow staging includes only `index.html`, `src/main.js`, `src/styles.css`, runtime config/engine/state/UI modules, and `assets/`; it excludes the dev server, test suite, balance script, and documentation.
- [ ] Owner selects **Settings → Pages → Build and deployment → Source → GitHub Actions**.
- [ ] After owner approval and merge of M08, owner manually dispatches the workflow and verifies its pinned checkout and successful deployment.
- [ ] Verify the deployed project-subpath URL and browser save/restore; only then call the demo live.

The workflow has not yet been executed by GitHub Actions. A local static-path smoke server verified the same project subpath and runtime allowlist; it is not evidence that Pages is configured or deployed.

## Automated and browser verification

- [x] Pre-change `npm.cmd test`: 62/62 passed on the M07 baseline.
- [x] Re-run `npm.cmd test` after M08 documentation/workflow changes: 62/62 passed.
- [x] Consolidated browser smoke test on the project-subpath candidate: assets/modules load; all five views render; Quick Restock previewed ฿230 and confirmed six purchases; a day simulated; refresh preserved the saved closing state; Finance displayed nine metrics/six charts; History displayed five tabs and five sales records.
- [x] Normal-motion customer figures were removed after animation; reduced-motion kept all three figures static. Desktop/mobile widths 1440/360 px had document widths 1425/345 px. No app console errors, page errors, failed requests, or unexpected external origins were observed.
- [x] Local Markdown file/image links checked across 14 Markdown files; no missing targets. Static assets returned expected content types. `git diff --check` passed.
- [ ] Owner performs post-deployment browser verification before deployment is considered complete.

## Outstanding release checks — not passed

- [ ] 3–5 first-time human playtests for clarity, usability, enjoyment, and perceived difficulty.
- [ ] Formal color-contrast audit.
- [ ] Compatibility checks in current Microsoft Edge, Firefox, and Safari. Only Chromium 150 has been exercised for the documented browser checks.

These are real outstanding validation items, not automated checks. Do not mark them passed or present the simulation as commercially ready or empirically validated. If the owner elects to publish before they are completed, explicitly record that release decision and the accepted risks.

## Publication — owner approval required

- [ ] Owner reviews [V1 release notes](release-notes-v1.md), changelog, limitations, and outstanding checks.
- [ ] Owner approves creation and pushing of `v1.0.0`. Do not create it as part of this preparation.
- [ ] Owner approves GitHub Release publication.
- [ ] Owner approves enabling/configuring Pages and publishing the site.
- [ ] Verify release tag points to the reviewed M08 merge commit; never move or overwrite existing tags.

## Prepared release materials

- [README](../README.md): project overview, educational objectives, gameplay, architecture, metrics, testing, setup, and limitations.
- [CHANGELOG](../CHANGELOG.md): user-facing milestone history.
- [Release notes](release-notes-v1.md): proposed V1 announcement.
- [Deployment workflow](../.github/workflows/deploy-pages.yml): manual and immutably pinned static deployment.
