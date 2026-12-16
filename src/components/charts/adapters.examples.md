# Adapter examples (mart values)

Expected outputs of `adapters.ts` for real mart rows (`fresh-adventure-data/data/mart/*.csv`, fetched 2026-12-02).
These are hand-checkable cases until a test runner is approved (main #103); they become unit tests under `tests/unit/charts/` (CHART_INTERFACE §6).

## C1 `toMonthlyVolume` — 단감 F08 (`settlement_volume_monthly`)

58 rows for 2021-01–2025-12; 2021-06 and 2022-06 have no row (no trades).

| ym | `volume_kg` row | Point |
| --- | --- | --- |
| 2021-05 | 2120 | `{ value: 2.12, status: 'available' }` |
| 2021-06 | (none) | `{ value: 0, status: 'available', note: '거래 없음' }` |
| 2021-07 | 3140 | `{ value: 3.14, status: 'available' }` |
| 2022-05 | 1490 | `{ value: 1.49, status: 'available' }` |
| 2022-06 | (none) | `{ value: 0, status: 'available', note: '거래 없음' }` |
| 2022-07 | 707 | `{ value: 0.707, status: 'available' }` |

- 60 points; `unitLabel: '톤'`; `missingRanges(points)` = `[]` (no-trade months are 0, not missing).
- `meta`: `{ source: 'aT 공영도매시장 정산정보', period: { from: '2021-01', to: '2025-12' }, asOf: '2026-12-02' }`.
- Every other item has 60 rows, so no `거래 없음` points.

## C2 `toMonthlyPrice` (`kamis_wholesale_monthly`)

- 단감 F08, one variety `부유(00)`, unit `10kg`: one chart, `unitLabel: '원/10kg'`, series name `단감 부유(00)`, 71 points (2021-01–2026-11), 30 with a value. `priceDays` is set (one series), e.g. `priceDays['2025-11'] = 20`, `priceDays['2026-01'] = null`.
  `missingRanges(points)`: `2021-03~2021-09`, `2022-04~2022-09`, `2023-03~2023-09`, `2024-03~2024-09`, `2025-04~2025-08`, `2026-01~2026-09` (each + ` 데이터 없음`).
  `missingRanges(points, [10, 11, 12, 1, 2])` (단감 shipping months, the footnote to show, §5): only `2026-01~2026-09 데이터 없음`; the other five runs are off-season only.
- 사과 F04, `후지(05)` and `홍로(07)`, both `10kg`: one chart with two series (slots 0, 1), no `priceDays`. 2025-10: 후지 `{ value: null, status: 'na' }`, 홍로 `{ value: 73645, status: 'available', note: '조사 11일' }`.
- 배추 V01, four varieties, all `10kg(그물망 3포기)`: one chart, four series (slots 0–3), `unitLabel: '원/10kg(그물망 3포기)'`.
- `meta.notes`: `['시장 가격 ≠ 매입 원가']`.
- Two varieties with units `10kg` and `5kg` (synthetic): two props objects, `원/10kg` and `원/5kg`.

## C3 `toPriceIndexHeatmap` (`bs02_price_index_monthly`)

- All 16 items one by one: 384 cells, 90 `na` (`출하 기간 아님` 86, `조사 가격 없음` 4) — the BI04 count.
- 단감 F08 cells: 2025-12 `{ shippingMonth: true, status: 'available', indexPct: 87.1, naReason: null }`, 2026-01 `{ shippingMonth: true, status: 'na', indexPct: null, naReason: '조사 가격 없음' }`, 2025-03 `{ shippingMonth: false, status: 'na', naReason: '출하 기간 아님' }`.
- `[F08, F01]`: rows 단감 (slot 0), 딸기 (slot 1), 24 cells each, period 2024-12–2026-11, `breaks: [85, 95, 105, 115]`.

## C4 `toCompareBar`

- `growth_pct`, [딸기 F01, 고추 V08]: bars in that order; 딸기 `7.2`, evidence `sufficient`; 고추 `value: null, status: 'na'`, `naReason: '건고추는 도매시장 경유 거래가 적어(연 약 540톤) 시장 규모를 나타내지 못함'`, evidence `insufficient` (`insufficient_coverage`) on that bar only. `comparable: true` (both 2025-11–2026-10).
- `interest_growth_yoy_rel_pct` (screen name `지속 관심 (3개월)`), [사과 F04, 단감 F08]: 사과 `-14.1` with **no** evidence (MK01 `mk01_rel` partial, coverage 100, caution only → not shown, §5); 단감 `20.1`, evidence `sufficient`. Order kept although 단감 > 사과.
- `cv_pct`, [단감 F08, 포도 F05, 배추 V01]: 단감 `10.4` partial (coverage 80), 포도 `8.2` partial (coverage 100, BS02 caution; still shown as `근거 일부`, the MK01 exception does not apply), 배추 `28.5` no evidence passed.
- Same with 포도's `window_from` changed to 2024-11 (synthetic): `comparable: false`, caption period 2024-11–2026-11.

## C5 `toSeasonalityCalendar` (`/items` shipping season, `bs02_price_index_monthly`, MK02 `mk02_onset`)

- Price row (`calendar`): the last 12 rows of the 24 (2025-12 – 2026-11), placed by `month` 1–12, values as is. All 16 items: 192 cells, 46 `na` (`출하 기간 아님` 43, `조사 가격 없음` 3) — the BI04 count. `band`: `price = null`; `priceIndex` is not needed (pass `period` for the caption).
- Shipping months (`/items` `shipping_season`, start > end crosses the year end): 딸기 F01 `[12, 1, 2, 3, 4, 5]`, 감귤 F06 and 단감 F08 `[10, 11, 12, 1, 2]`, 수박 F02 `[5, 6, 7]`; the 7 year-round items all 12 months; 고추 V08 `status: 'na'`, `months: []`, `naReason: '건조·저장 품목이라 출하 시즌을 판단하지 않음 (공영도매시장 거래가 적음)'`.
- Interest start (base year 2026, Thursday of the ISO week; week of the month = ⌈day ÷ 7⌉):

| Item | `onset_week` | `onsetDate` | `onsetMonth` · `weekLabel` | `basis` |
| --- | --- | --- | --- | --- |
| 딸기 F01 | 43 | 2026-10-22 | 10 · `넷째 주` | shopping |
| 포도 F05 | 31 | 2026-07-30 | 7 · `다섯째 주` | shopping |
| 감귤 F06 | 40 | 2026-10-01 | 10 · `첫째 주` | shopping |
| 단감 F08 | 37 | 2026-09-10 | 9 · `둘째 주` | search |
| 마늘 V07 | 18 | 2026-04-30 | 4 · `다섯째 주` | search |

- 무 V03, 양파 V05: `{ status: 'na', naReason: '예년 시작 주가 일정하지 않음' }` (mart value); the row shows `INTEREST_NA_LABEL` (`해마다 시작하는 때가 달라요`), no hatching.
- No MK02 input (`/onset` failed, so the page passes none): `{ status: 'pending' }`, the interest row is not drawn.
- All 16 items from `/onset` (be #22, zip v4, base year 2026): 14 interest-start cells, 2 `na` rows (무, 양파) — the BI04 count (CHART_INTERFACE §6).

## Checked on 2026-12-10

`adapters.ts` run on the mart CSVs above (data main `ad1a0b5`, mart zip v2): C1 단감 60 points with 2 `거래 없음`; C3 384 cells, 90 `na` (86 + 4); C5 price rows 192 cells, 46 `na` (43 + 3); C4 cases as listed.
