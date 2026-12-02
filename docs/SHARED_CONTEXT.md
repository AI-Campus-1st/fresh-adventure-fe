# Shared Context — fresh-adventure-fe

| Field | Value |
| --- | --- |
| Document | docs/SHARED_CONTEXT.md |
| Version | 0.1 |
| Status | PROPOSED |
| Source repository | [AI-Campus-1st/fresh-adventure](https://github.com/AI-Campus-1st/fresh-adventure) (`main`) |
| Source commit | `ed1e43aaf23be70b029d4189f115634f6c043568` (2026-12-02) |
| Synchronization date | 2026-12-02 |
| Synchronization status | Verified against the source commit above |
| Global context owner | 김한승 (updates by pull request, TEAM_ROLES §6) |
| Local context owner | 지혜인 (reviews) |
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
| TEAM_ROLES | `docs/planning/TEAM_ROLES.md` | 0.8 | APPROVED (2026-12-02). v0.9 is PROPOSED (no assignment changes) |
| Representative items | `docs/analytics/대표품목_16개_확정안.md` | — | Team decision record (확정) |
| DECISION_LOG D-003, D-004, D-005 | `docs/DECISION_LOG.md` | 0.5 | APPROVED |
| DECISION_LOG D-001, D-002 | `docs/DECISION_LOG.md` | 0.5 | PROPOSED |
| RULES | `RULES.md` | 0.7 | PROPOSED |
| Conventions | `docs/conventions.md` | 0.3 | PROPOSED |
| Proposal v4.3 (screens; proposal only) | `docs/proposal/proposal_v4.3.md` | 4.3 | Proposal, not approved. v4.4 is in review (PR #10) |

Not yet created: TECHSTACK, MVP, PRD, DESIGN, API_SPEC.

## 3. Shared Constraints for This Repository

### 3.1 Product and Display Rules (APPROVED)

- The Sourcing Grade is a relative review priority, not a sales prediction or purchase recommendation. Show each grade with its evidence (indicators, values, sources, data period) and show N/A with its reason (PTS §8).
- Introduction Simulation results are calculations under user-entered assumptions. Never auto-fill simulation inputs from market prices, and keep simulation results separate from grades (PTS §7.4, §8.3, §12.2).
- Market prices are not purchase costs. Interest indices are not sales or market share (PTS §12.2).
- Missing data is shown as missing, never as 0.
- Do not claim business outcomes (PTS §2.4).

### 3.2 Data on Screens (team decisions)

- Evaluation set: 16 representative items (D-005).
- Market size and growth are labeled as wholesale-market volume (D-005). 고추 market size and growth are shown as N/A with a reason (확정안 §4).
- Screen display rules recorded in 확정안 §4 apply: peak months (seasonal index of 120 or more), issue-week marks, garlic scope by indicator, and the "season-limited calculation" label for price volatility. Follow that section rather than restating the rules here.
- Display results received from the backend. Do not calculate or redefine authoritative results in the frontend.
- NAVER DataLab raw values are never displayed or bundled; only derived indicators.
- The `prototype/` folder uses synthetic data. Its numbers are not analytical results.

### 3.3 Ownership (TEAM_ROLES v0.8)

- Repository lead and local context owner: 지혜인. Contributor: 김민지 (chart components).

### 3.4 Credentials and Engineering (conventions v0.3 and D-002, PROPOSED)

- No keys, tokens, or credentials in browser-side code, public environment variables, or build artifacts. Call external services only through the backend.
- `src/` is provisional until TECHSTACK is approved. Do not install dependencies or initialize frameworks before approval.
- Branch, commit, and PR rules follow `docs/conventions.md` in the main repository.

## 4. Pending Items That Affect This Repository

| Item | Where it will be decided |
| --- | --- |
| Framework and routing | TECHSTACK |
| Screen scope (P0/P1) and 12/18 demo scope | MVP, PRD |
| Grade presentation details, evidence-status labels | ANALYTICS, DESIGN |
| Response format and N/A representation | API_SPEC |
| Approval of RULES, conventions, D-001, D-002 | Project lead |

## 5. Known Discrepancies at the Source Commit

- This repository's `CLAUDE.md` (rule 7) refers to "Golden Time in PTS §8". PTS v1.0 §8 defines the Sourcing Grade instead.
- `prototype/` follows PTS v0.2/v0.3 and treats margin and cost questions as out of scope. PTS v1.0 §7.2 includes the Introduction Simulation (MD-entered assumptions).
- `prototype/` candidates are processed-food product groups (for example, Greek yogurt). D-005 sets the evaluation set to the 16 fresh-produce representative items.

The local context owner (지혜인) handles the `CLAUDE.md` and prototype updates separately.

## Revision History

| Version | Date | Status at Revision | Description |
| --- | --- | --- | --- |
| 0.1 | 2026-12-02 | PROPOSED | Initial snapshot from main repository commit `ed1e43a` (issue AI-Campus-1st/fresh-adventure#15). |
