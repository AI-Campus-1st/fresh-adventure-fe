# fresh-adventure — Interactive Concept Prototype

| Field | Value |
| --- | --- |
| Status | **Concept Prototype — Synthetic Data Only** (not a PRD, not an approved MVP) |
| Conceptual basis | Built on the PTS v0.3 draft (revision 2, 2026-11-30). The strategy baseline is now PTS v1.0 (`APPROVED` 2026-12-01, Intelligent Sourcing), which keeps the same product concept; the section numbers cited below are unchanged. |
| Date | 2026-11-30 |
| Scope | Isolated UI prototype for team discussion, concept validation, proposal presentation, and MVP scoping |
| Location | `fresh-adventure-fe/prototype/` (independent of the provisional `src/` skeleton) |

## 1. Open the Prototype

**Team access (GitHub Pages):** https://ai-campus-1st.github.io/fresh-adventure-fe/prototype/
(available after this folder is merged into `main` and GitHub Pages is enabled for `main` / root in the repository settings).

**Run locally:** no install, build, server, API key, or network access is required.

1. Open `prototype/index.html` in a modern browser (Chrome, Edge, Safari, Firefox).
2. The prototype uses plain `<script>` tags and hash routing (`#/ai`, `#/explorer`, …), so it works from `file://`.

Optional static server (only if your browser restricts `file://`):

```bash
cd prototype
python3 -m http.server 8000   # then open http://localhost:8000
```

## 2. Files

| File | Responsibility |
| --- | --- |
| `index.html` | App shell: disclosure banner, sidebar navigation, main container |
| `styles.css` | Design tokens (emerald primary, slate neutrals), layout, components, responsive and print rules |
| `mock-data.js` | **Single authoritative synthetic dataset** (`window.FA_DATA`): candidates, monthly series, indicators, grades, sources, documents |
| `charts.js` | Dependency-free SVG line and bar charts with hover tooltips (`window.FACharts`) |
| `app.js` | Read-only data helpers, deterministic sourcing engine (simulated AI), report builder, screens, router |

No external libraries, fonts, CDNs, storage APIs, or network requests are used.

## 3. Screen and Feature Inventory

| # | Route | Screen | Key interactions |
| --- | --- | --- | --- |
| 01 | `#/ai` (default) | AI Sourcing Assistant + Sourcing Briefing | **Sourcing Briefing** (4 review signals: interest momentum, upcoming season Dec–Feb, growth + interest, evidence gaps; each with 12-month sparklines and a "run this signal" query), natural-language request, optional category / minimum grade / N/A toggle, 4 suggested queries, 6-step simulated progress, structured interpretation, candidate cards with evidence and documents, N/A explanation, add to comparison, generate report, out-of-scope and unsupported-request handling |
| 02 | `#/explorer` | Product Explorer | Search, category / grade / market-growth / interest / price-stability filters, column sorting (missing values always last), multi-select (max 4) with compare bar, data-freshness indicator, row → detail |
| 03 | `#/intel/:id` | Product Intelligence | Header (grade, period, coverage, evidence status, limitations), Business Analytics, Marketing Analytics, Sourcing Grade explanation (or N/A reasons), simulated AI interpretation, **research history & evidence** (reports that included the candidate and its rank, evidence trace table: value → source → period → source status → citing reports, evidence gaps), supporting documents |
| 04 | `#/compare` | Candidate Comparison | 2–4 candidates, add/remove, comparison table, interest overlay chart, growth / interest-growth / volatility bars, incompatibility warnings (missing data shown as "데이터 없음", never 0), **research-history rows** (report appearances, best rank, linked evidence, evidence gaps) and a **report × candidate rank matrix** |
| 05 | `#/reports/:id` | Sourcing Reports | Five saved sample reports plus session-generated reports, 9-section report, candidate navigation, copy as text (Markdown-style), print / save as PDF |
| 06 | `#/sources/:id` | Data Sources | Candidate source metadata (type, period, frequency, coverage, status, limitations), source → candidate inspection, synthetic document list |
| — | `#/help` | Help | Prototype disclosure, grade meanings and non-meanings, interpretation limits, supported request types |

## 4. Primary User Journey

0. **Brief** — The MD opens `AI 소싱` and scans this week's review signals in the Sourcing Briefing.
1. **Ask** — The MD runs a signal (`이 신호로 리서치`) or enters a sourcing request.
2. **Watch the workflow** — Six simulated steps: interpret intent → identify categories → retrieve indicators → retrieve documents → compare → generate result.
3. **Review the shortlist** — Up to four candidates, each with its stored grade, intent-specific evidence lines, source tags, and documents. N/A candidates are listed separately with reasons.
4. **Drill down** — `상세 분석` opens Product Intelligence for business, marketing, grade, AI interpretation, and research history / evidence trace.
5. **Compare** — Add candidates (or `상위 후보 비교`) and review indicators plus how each candidate ranked across past research reports.
6. **Report** — `이 결과로 리포트 생성` produces a 9-section attributed report that can be copied or printed.
7. **Decide (human)** — The prototype stops at evidence. Supplier contact, purchase orders, and the final introduction decision stay with the MD.

## 5. Simulated AI Behavior

- Rule-based and deterministic: the same request always yields the same result. No LLM, RAG, vector store, or external API.
- **Intents** (keyword rules): consumer-interest growth, interest momentum, market growth, price stability, seasonality (next 3 months: Dec–Feb).
- **Filters**: categories (유제품, 냉동식품, 건강간식, 음료, 간편식, 건조식품), attributes (건강, 고단백, 저당, 가공식품, 대체유, 과일), and candidate names.
- **Ordering** uses existing indicator values only. It never computes or alters grades (PTS v1.0 §7.4, §8.3-5).
- **Out of scope** (PTS v1.0 §7.3, §12.1): purchase orders, sales/volume forecasting, quantities/inventory, margin/cost (the PTS v1.0 Introduction Simulation, §7.2, is not implemented in this prototype), supplier negotiation, ad execution, final introduction decisions → explicit refusal message.
- **Unsupported** requests (no recognizable sourcing condition, or empty input) → explicit "exceeds the prototype's simulated capabilities" message.
- Every AI surface carries a visible "시뮬레이션" label.

## 6. Mock Data Assumptions

- 10 illustrative candidates (C01–C10) at product-group level, not SKUs. They are **not** selected MVP categories or real sourcing recommendations.
- Common observation period: **2024-11 to 2026-10 (24 months)**; data as of 2026-10; last updated 2026-11-28 (all synthetic).
- Units: market size in 100M KRW per month (synthetic), interest as a relative index 0–100 shared across all candidates, price in KRW/100 g (synthetic market average selling price).
- Values are static literals produced once by a seeded generator (the generator is not shipped). Nothing is randomized at runtime.
- Indicator definitions used for display:
  - Market growth = last 12 months vs. previous 12 months.
  - Interest growth = last 3 months vs. the same 3 months a year earlier; momentum = last 3 vs. previous 3 months.
  - Price volatility = coefficient of variation of monthly price (missing months excluded).
  - Seasonal index = monthly ratio to a log-linear trend (100 = trend level); strength = (max − min) / 100.
  - Data coverage = available monthly points / 72 (three series × 24 months).
- **Illustrative grading only**: sub-scores are percentile ranks among the 9 graded candidates; `compositeExample` is their plain mean; grades are assigned by rank (1 S, 3 A, 2 B, 2 C, 1 D). This is **not** an approved formula, weighting, threshold, or number of levels.
- **N/A example**: C10 귀리 음료 — no price data, 7 months of interest data, 12 months of market data → no grade, with reasons shown.
- **Partial evidence examples**: C07 has a two-month price gap (2026-01–02); C02, C05, C07, C09 lack a market-report-type document.
- Data sources (KOSIS, FIS, NAVER DataLab, KAMIS, 한국소비자원 참가격, 식품안전나라) are **candidate sources, not integrations**. No value originates from them, and usage rights are not assumed (PTS v1.0 §11.2).
- All documents are fictional and labeled "가상".
- Five saved sample reports (RPT-SAMPLE-1…5, 2026-11-24 to 2026-11-28) are generated at load time by the same engine, so research history is never hand-entered. Reports generated during the session are added in memory.
- Sourcing Briefing signals are fixed selection rules over existing indicators (top momentum, top upcoming seasonal index, growth ≥ 10% and interest growth ≥ 15%, any evidence gap). Thresholds are briefing examples, not grade criteria.
- Research-history rank = position in a report's shortlist under that report's ordering rule; it is distinct from the Sourcing Grade. N/A candidates are counted as "appeared as N/A".

## 7. Screen-to-Workstream Mapping

Contributor names are intentionally absent from the UI. This mapping documents how each professional workstream is represented.

| Workstream | Owner | Where it appears in the prototype |
| --- | --- | --- |
| Analytics & AI | 김한승 | Sourcing Grade explanation and N/A governance (03), evidence trace and research history (03, 04), AI Sourcing workflow, intent interpretation, tool-style indicator retrieval, document retrieval simulation (01), AI interpretation (03), automated report generation (05) |
| Data Engineering & BI | 김민지 | Centralized dataset and data coverage / evidence status / missing-data handling (all), freshness indicator (02), evidence-gap detection and source status (01 briefing, 03, 04), comparison with incompatibility warnings and report × candidate matrix (04), chart components and sparklines (01, 03, 04), Data Sources transparency (06) |
| Business Strategy & Analytics | 이선진 | Briefing "growth + interest" signal (01); Business Analytics section: market size, market growth, price trend, price volatility, market environment (03); business rows in comparison and reports (04, 05) |
| Marketing Analytics & Product Experience | 지혜인 | Briefing momentum and upcoming-season signals (01); Marketing Analytics section: interest, interest growth, momentum, seasonality, emerging keywords (03); overall IA, navigation, UX flow, responsive layout (all) |

## 8. Validation Results (2026-11-30, revision 2)

Revision 2 (Overview removed; Sourcing Briefing and research history added) was re-validated with the same suites plus:

| Check | Result |
| --- | --- |
| Navigation shows 5 main + 2 supporting items; legacy `#/overview` falls back to AI Sourcing | Pass |
| Briefing signals render from data; 3 signal queries run (momentum / season / growth + interest orderings) | Pass |
| Generated report immediately appears in research history (6 reports) | Pass |
| Product Intelligence history tiles for S candidate (C03) and N/A candidate (C10) | Pass |
| Comparison history rows and report × candidate matrix | Pass |
| Consistency suite: 22 report rows vs. data, all candidates' tiles and explorer rows | 0 mismatches |
| Console errors / external requests / 390 px overflow | None |

Revision 1 results:

Performed with headless Chromium (Playwright) against `file://`:

| Check | Result |
| --- | --- |
| Local execution from `file://`, no server | Pass |
| Navigation across all routes | Pass |
| 4 suggested queries → shortlist + N/A section | Pass |
| Unsupported request, empty request, out-of-scope request (`발주 수량`) | Correct messages |
| Explorer: grade filter, price "데이터 없음" filter, search, sort (asc/desc), 4-item selection limit | Pass |
| Comparison with N/A candidate shows warning and "데이터 없음" bars | Pass |
| Report generation (9 sections), copy-to-clipboard, sample reports | Pass (print dialog not exercised headlessly) |
| Grade/indicator consistency: Explorer rows and Product Intelligence tiles vs. `FA_DATA` for all 10 candidates; report grades vs. data; comparison grades | 0 mismatches |
| Determinism (same request twice) | Identical |
| Chart hover tooltip | Pass |
| Browser console errors / page errors / non-`file://` requests | None |
| Responsive (390 px width): no horizontal page overflow on any route | Pass (tables scroll inside their container) |
| Secret scan (`api key`, `token`, `password`, `fetch`, storage APIs, external URLs) | None (only the SVG namespace URI) |

Not verified: real browsers other than Chromium, screen-reader behavior, actual print output, dark mode (not implemented).

## 9. Limitations and Known Issues

- Keyword-rule interpretation is brittle; paraphrases outside the keyword lists are reported as unsupported.
- Charts are light-mode only and do not provide a data-table toggle (values are available in adjacent tables/tiles).
- The sticky section navigation on Product Intelligence assumes a one-line disclosure banner; on narrow desktop widths the banner wraps and may slightly overlap.
- Session-generated reports and comparison selections are in memory and reset on page reload (by design; no storage).
- The "today" used for the seasonal window (Dec–Feb) is fixed to the prototype date.
- Sub-score ranking among only 9 candidates is coarse; it is presentation scaffolding, not methodology.
- Research history is session-only: samples are regenerated on load and new reports disappear on reload. A real product needs per-user persistence.
- Because N/A candidates match broad queries, they appear in many reports as "N/A"; history tiles separate ranked vs. N/A appearances.
- The FE repository's `docs/SHARED_CONTEXT.md` does not yet exist (D-002 follow-up); this prototype does not create it.

## 10. Recommended Next Steps (MVP / PRD)

1. Run DATA_FEASIBILITY first: confirm evaluation unit, candidate categories, and provider terms (DA1–DA4) before any screen is promoted to MVP scope.
2. Use this prototype in an early PV1 walkthrough with MDs or proxy users; record which screens are actually used (B1–B3 discovery interviews are out of scope under PTS v1.0 §16.4).
3. Decide MVP screen scope — validate with MDs whether the Sourcing Briefing is used as a daily starting point; consider keeping Data Sources as a panel.
4. Define the analytical specification (indicators, normalization, levels, thresholds) and V2–V4 tests; replace illustrative sub-scores.
5. Define the AI tool interface (which Product Intelligence functions the assistant may call) and V6–V7 evaluation sets.
6. Approve TECHSTACK before porting any of this to `src/`; treat this folder as disposable reference.
