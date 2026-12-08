# Shared Context — fresh-adventure-fe

| Field | Value |
| --- | --- |
| Document | docs/SHARED_CONTEXT.md |
| Version | 0.4 |
| Status | PROPOSED |
| Source repository | [AI-Campus-1st/fresh-adventure](https://github.com/AI-Campus-1st/fresh-adventure) (`main`) |
| Source commit | `019bbadd023f8ce584c6a214ccbbc5e30d609841` (2026-12-08, after the TECHSTACK v0.4 approval, PR #57, and the MVP v0.5 canonical item labels, PR #62) |
| Synchronization date | 2026-12-08 |
| Synchronization status | Verified against the source commit above |
| Global context owner | 김한승 (updates by pull request, TEAM_ROLES §6) |
| Repository owner and local context owner | 지혜인 (TEAM_ROLES §6) |
| Approved by | Pending |
| Approval Date | Pending |

This repository is public. This snapshot contains no credentials, restricted data descriptions, or private repository internals (TEAM_ROLES §6).

## 1. Purpose and Authority

This file is a snapshot of approved shared project context for the frontend repository. It is not an independent authority (RULES §2.1).

- The main repository is canonical. If this snapshot conflicts with the source documents, follow the source documents and report the conflict.
- Definitions are linked, not copied. Read the linked section before relying on a rule.
- If a document you need is missing here, or the source has changed since the source commit, say so and ask for the context. Do not assume content from other repositories.

## 2. Authoritative References

Status is as of the source commit. Only `APPROVED` documents and recorded team decisions are a baseline. `PROPOSED` documents are not yet approved (RULES §2.2).

| Document | Path in main repository | Version | Status |
| --- | --- | --- | --- |
| PTS (product strategy) | `docs/planning/PTS.md` | 1.0 | APPROVED (2026-12-01) |
| TEAM_ROLES | `docs/planning/TEAM_ROLES.md` | 0.10 | APPROVED (2026-12-07) |
| Representative items | `docs/analytics/대표품목_16개_확정안.md` | — | Team decision record (확정) |
| DECISION_LOG | `docs/DECISION_LOG.md` | 0.9 | APPROVED (2026-12-07). D-001–D-008 APPROVED (D-005 as a team decision; D-002 placement amended by D-008) |
| RULES | `RULES.md` | 0.7 | APPROVED (2026-12-03) |
| Conventions (Git, secrets, data files, merge conditions) | `docs/conventions.md` | 0.4 | APPROVED (2026-12-07) |
| Proposal v5.2 (planning document) | `docs/proposal/proposal_v5.2.md` | 5.2 | APPROVED (2026-12-03, D-006) |
| Proposal v4.5 and earlier | `docs/proposal/` | — | Non-binding reference (D-006) |
| TECHSTACK | `docs/architecture/TECHSTACK.md` | 0.4 | APPROVED (2026-12-08). Proposed items only; [Open] items need their own approval (§7) |
| MVP | `docs/planning/MVP.md` | 0.5 | DRAFT. §2.1 is the single source for item English labels |
| BUSINESS_ANALYTICS (BS01–BS03) | `docs/analytics/BUSINESS_ANALYTICS.md` | 0.4 | DRAFT |
| MARKETING_ANALYTICS (MK01–MK04) | `docs/analytics/MARKETING_ANALYTICS.md` | 0.4 | DRAFT |
| Document index | `docs/README.md` | — | Versions and statuses of all documents |

Not yet created: PRD, DESIGN, API_SPEC. Locations follow D-002 as amended by D-008 (main repository `docs/CONTEXT_REGISTRY.md` §2).

## 3. Shared Constraints for This Repository

### 3.1 Product and Display Rules (APPROVED)

- The Sourcing Grade is a relative review priority, not a sales prediction or purchase recommendation. Show each grade with its evidence (indicators, values, sources, data period) and show N/A with its reason (PTS §8).
- Introduction Simulation results are calculations under user-entered assumptions. Never auto-fill simulation inputs from market prices, and keep simulation results separate from grades (PTS §7.4, §8.3, §12.2).
- Market prices are not purchase costs. Interest indices are not sales or market share (PTS §12.2).
- Missing data is shown as missing, never as 0.
- Do not claim business outcomes (PTS §2.4).
- Briefing principles (proposal v5.2 §4-2, D-006): keywords come only from the 16 representative items; the briefing, AI summary, and keywords are review signals, not purchase recommendations; the AI summary does not create numbers.
- Proposal v4.5 and earlier are non-binding (D-006). Their decisions and detailed rules apply only when adopted in an approved context document or recorded in DECISION_LOG.

### 3.2 Data on Screens (team decisions)

- Evaluation set: 16 representative items (D-005).
- Market size and growth are labeled as wholesale-market volume (D-005). 고추 market size and growth are shown as N/A with a reason (확정안 §4).
- Screen display rules recorded in 확정안 §4 apply: peak months (seasonal index of 120 or more), issue-week marks, garlic scope by indicator, and the "season-limited calculation" label for price volatility. Follow that section rather than restating the rules here.
- Display results received from the backend. Do not calculate or redefine authoritative results in the frontend.
- NAVER DataLab raw values are never displayed or bundled; only derived indicators.
- The `prototype/` folder uses synthetic data. Its numbers are not analytical results.

### 3.3 Ownership (TEAM_ROLES v0.10)

- Repository owner and local context owner: 지혜인 (TEAM_ROLES §6). Contributor: 김민지 (chart components).

### 3.4 Credentials and Engineering (conventions v0.4 and D-002, APPROVED)

- No keys, tokens, or credentials in browser-side code, public environment variables, or build artifacts. Call external services only through the backend.
- TECHSTACK v0.4 is APPROVED (2026-12-08). Proposed items may be installed and initialized in this repository: React with Vite (single-page app), TypeScript, Node.js 24 LTS with npm (`package-lock.json` committed; `.nvmrc` `24`, `package.json` `engines.node` `>=24 <25`), Apache ECharts (needed modules only), Docker build on a `node:24` image served by Nginx. The API base URL variable is `VITE_API_BASE_URL`; rename `API_BASE_URL` in `.env.example` (TECHSTACK §4.1, §4.7). `prototype/` stays a reference only. [Open] items are not installed or initialized until their own decision and approval (TECHSTACK §6, §7): frontend test tools (candidates Vitest, Playwright), code quality tools, frontend hosting.
- Branch, commit, and PR rules follow `docs/conventions.md` in the main repository.
- Merge conditions by RULES §4 level (conventions v0.4 §3): Level 1 low-risk documentation may be pushed to `main`; Level 2 in one's own repository is self-merged by the repository owner, and in another owner's repository needs that owner's verbal approval recorded in the PR; Level 3 needs GitHub Review → Approve by the repository owner (for the owner's own PR, by one related member). This repository's owner: 지혜인.
- Record a verbal approval only when the user explicitly confirms it was received; self-merge permission does not extend AI Git authorization.
- Document placement (D-002 as amended by D-008): detailed technical documents for this repository (DESIGN, USER_TEST (publishable materials)) are created in this repository's `docs/` when their phase begins. Shared contracts and common definitions (MVP, PRD, DATA_CONTRACT, API_SPEC, TECHSTACK, system-level ARCHITECTURE, ANALYTICS, TEST_PLAN) stay canonical in the main repository; reference them through this snapshot and its source commit, and follow the source if they differ.
- Item names: use the canonical labels in main repository `docs/planning/MVP.md` §2.1 (for example 배추 Cabbage, 대파 Korean leek) in documents, data files, code, and screens. Do not introduce other English names (main repository CLAUDE.md).

## 4. Pending Items That Affect This Repository

| Item | Where it will be decided |
| --- | --- |
| Routing approach (`src/app/` and `src/pages/`) | Repository owner (지혜인) |
| Frontend test and code quality tools | TECHSTACK §6 item 11 (each owner) |
| Frontend hosting | TECHSTACK §6 item 5 (deployment owner, R21) |
| Screen scope (P0/P1) and 12/18 demo scope | MVP, PRD |
| Grade presentation details, evidence-status labels | ANALYTICS, DESIGN |
| Response format and N/A representation | API_SPEC |

## 5. Known Discrepancies at the Source Commit

- `prototype/README.md` now cites PTS v1.0 (PR #5), but the prototype does not implement the Introduction Simulation (PTS v1.0 §7.2, MD-entered assumptions).
- `prototype/` candidates are processed-food product groups (for example, Greek yogurt). D-005 sets the evaluation set to the 16 fresh-produce representative items.
- The prototype briefing does not yet follow proposal v5.2 §4-2 (one-line AI summary, three keyword buttons in the question box, detailed briefing tab).
- MARKETING_ANALYTICS cites proposal v4.5 §4-1 for the briefing layout; its owner updates the citation to v5.2 §4-2 (D-006 follow-up).

The local context owner (지혜인) handles the prototype updates separately. The `CLAUDE.md` rule 7 wording was fixed in PR #4.

## Revision History

| Version | Date | Status at Revision | Description |
| --- | --- | --- | --- |
| 0.1 | 2026-12-02 | PROPOSED | Initial snapshot from main repository commit `10a05df` (issue AI-Campus-1st/fresh-adventure#15). |
| 0.2 | 2026-12-03 | PROPOSED | Synchronized to main repository commit `4f9134b` (PR #32): proposal v5.2 APPROVED and D-006; RULES, conventions, DECISION_LOG v0.7, D-001, D-002 APPROVED; BUSINESS_ANALYTICS and MARKETING_ANALYTICS drafts added; briefing principles and the non-binding status of proposal v4.5 added; resolved discrepancies removed. |
| 0.3 | 2026-12-07 | PROPOSED | Synchronized to main repository commit `afaa6dd` (PR #47): conventions v0.4, TEAM_ROLES v0.10, DECISION_LOG v0.9 (D-007, D-008) APPROVED; BUSINESS_ANALYTICS v0.2; repository owner, merge conditions by risk level, and D-008 document placement added. |
| 0.4 | 2026-12-08 | PROPOSED | Synchronized to main repository commit `019bbad`: TECHSTACK v0.4 APPROVED with the approved scope for this repository; MVP v0.5 (DRAFT) with the canonical item-label rule (§2.1, PR #62), BUSINESS_ANALYTICS v0.4, MARKETING_ANALYTICS v0.4; pending items updated (issue AI-Campus-1st/fresh-adventure#58). |
