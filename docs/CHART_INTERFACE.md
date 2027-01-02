# Chart Component Interface (V02)

| Field | Value |
| --- | --- |
| Document | CHART_INTERFACE |
| Version | 0.14 |
| Status | DRAFT |
| Document Owner | 김민지 |
| Reviewer | 지혜인 (페이지 통합, J08b) |
| Repository | `fresh-adventure-fe` |
| Path | `docs/CHART_INTERFACE.md` |
| Last Updated | 2026-12-31 |

차트 컴포넌트(김민지)와 페이지(지혜인) 사이의 props 약속입니다(TEAM_ROLES §7.4, ROADMAP V02). 모양 규칙(색·축·툴팁·결측 표시 모양)은 [DESIGN](DESIGN.md) §7·§8을 따르고 여기서 다시 정하지 않습니다. 필드 이름은 API_SPEC v0.2(main #94)와 DATA_SPEC §5·§7(data)을 그대로 씁니다.

## 1. 경계

| 김민지 (차트) | 지혜인 (페이지) |
| --- | --- |
| `src/components/charts/` 컴포넌트, ECharts 테마(DESIGN §8 → 테마) | 페이지 배치, 라우팅, 탭, 로딩·오류 화면 |
| **어댑터** `src/components/charts/adapters.ts`: API 응답 → 차트 props (단위·결측·기간 변환을 한 곳에서, 확인 fe #20) | API 호출(`src/services/api/`), 어댑터 호출, 결과를 차트에 넘김 |
| N/A·근거 부족을 차트 안·바로 아래에서 어떻게 보일지 (BI03) | 차트 밖 안내(warn 박스, [근거 보기] 문구) 배치 |
| BI04 대사 검증: 차트 값 = 마트 값 | 사용성·화면 검증 |

- 페이지는 API 응답을 직접 차트 props로 바꾸지 않고 어댑터를 거칩니다. 값 변환이 한 곳에만 있어야 BI04로 검증할 수 있습니다.
- 차트는 값을 다시 계산하지 않습니다(API_SPEC §1 Missing values: 마트 값 그대로). 화면 단위 변환(kg → 톤)만 어댑터에서 하고 BI04에서 확인합니다.
- **페이지는 어댑터 결과를 `useMemo`로 감싸서 넘깁니다**(API 응답이 바뀔 때만 다시 계산). 차트는 props 객체가 바뀌면 옵션을 다시 적용하므로, 페이지가 다른 이유로 다시 렌더링될 때마다 새 props를 넘기면 열려 있던 툴팁이 닫힙니다(fe #34 리뷰, 지혜인).

  ```tsx
  const volume = useMemo(() => toMonthlyVolume(market, { testId: 'c1', evidence: evidenceRowOf(evidenceResp, 'bs01') }), [market, evidenceResp]);
  return <MonthlyVolumeLine {...volume} />;
  ```

## 2. 1차 차트 목록

| ID | 컴포넌트 | 화면 (DESIGN §14) | API | 차트 (DESIGN §8.3) | 우선 |
| --- | --- | --- | --- | --- | --- |
| C1 | `MonthlyVolumeLine` | 상품 인텔리전스 · 비즈니스 분석 | `GET /v1/items/{id}/market/monthly` | 선 | P0 |
| C2 | `MonthlyPriceLine` | 상품 인텔리전스 · 비즈니스 분석 | `GET /v1/items/{id}/prices/monthly` | 선 | P0 |
| C3 | `PriceIndexHeatmap` | 상품 인텔리전스(1행), 후보 비교(2–4행) | `GET /v1/items/{id}/price-index/monthly` | 히트맵 (§8.4) | P0 |
| C4 | `CompareBar` | 후보 비교 (거래 성장률·지속 관심 (3개월)·가격 변동성) | `/market`, `/interest`, `/price-volatility` | 가로 막대 + 0 기준선 | P0 (2개), P1 (4개) |
| C5 | `SeasonalityCalendar` | 상품 인텔리전스 마케팅 분석 (DESIGN §8.5) | `/v1/items` `shipping_season`; 관심 줄은 `/v1/items/{id}/onset` (MK02, be #22) | 1–12월 띠 3줄(관심 시작·출하·가격 최근 12개월). 24개월 전체는 비즈니스 분석 히트맵(C3)으로 링크. 리포트는 한 줄 '시즌 띠'(`variant: 'band'`, 관심·출하만) | P0 (세 줄, 관심 줄은 be #22 뒤 연결) |
| C6 | `GradeRadar` | 상품 인텔리전스 4-1(표 옆), 후보 비교(겹침) | 4-1 `GET /v1/items/{id}/grade`, 비교 `GET /v1/grades` — API_SPEC에 아직 없음(§7) | 축 3개 레이더, 면적 값 없음 (fe #72) | P1 (4-1 12/28–29, 후보 비교 12/30–31) |
| — | 관심 추이 선, 브리핑 스파크라인 | 상품 인텔리전스·후보 비교·AI 소싱 | **없음** | — | 1차 제외 (fe #19) |

## 3. 공통 타입

```ts
// src/components/charts/types.ts
export type ItemId = string;            // 'F01'–'F08', 'V01'–'V08' (DATA_SPEC §3)
export type Ym = string;                // 'YYYY-MM'
export type ValueStatus = 'available' | 'na';
export type NaCode =
  | 'not_applicable' | 'missing_source' | 'insufficient_coverage'
  | 'incompatible_unit' | 'restricted';  // DATA_SPEC §7.2.3
export type EvidenceStatus =
  | 'sufficient' | 'partial' | 'insufficient' | 'not_applicable'; // DATA_SPEC §7.3
export type SlotIndex = 0 | 1 | 2 | 3;  // 계열 색 순서 = 선택 칩 순서 (DESIGN §8.1)

/** 차트 아래 Caption: `출처 · 기간 · 기준일` (DESIGN §7). 빠지면 그리지 않음 */
export interface ChartSourceMeta {
  source: string;                       // 예: 'KAMIS 도매가격'. 어댑터가 API meta.sources(배열)를 ' · '로 합침
  period: { from: Ym; to: Ym };
  asOf: string;                         // API meta.as_of (YYYY-MM-DD)
  notes?: string[];                     // API meta.notes 그대로 (예: '시장 가격 ≠ 매입 원가')
}

/** DQ01 한 줄 (`/evidence`의 해당 indicator_id 행) */
export interface EvidenceBadge {
  indicatorId: string;                  // 'bs01' | 'bs02' | 'mk01_yoy' ...
  status: EvidenceStatus;
  naCode: NaCode | null;
  naReason: string | null;
  coveragePct: number | null;
  note: string | null;                  // evidence_note
}

export interface Point {
  ym: Ym;
  value: number | null;                 // null이면 그 칸·점은 비움. 0으로 바꾸지 않음
  status: ValueStatus;
  naReason?: string | null;
  note?: string | null;                 // 값이 있을 때 툴팁 보조 문구 (예: C1 '거래 없음')
  filledFrom?: string;                  // C2만: 이 달은 다른 품종의 실제 가격으로 이은 1개월 빈칸 (API variety 그대로, §4 C2)
}

export interface Series {
  itemId: ItemId;
  name: string;                         // item_name_ko (+ 품종)
  slot: SlotIndex;
  points: Point[];                      // ym 오름차순, 빠진 달 없이 기간 전체
}

/** 모든 차트 공통 props */
export interface BaseChartProps {
  meta: ChartSourceMeta;
  evidence?: EvidenceBadge;             // 단일 품목 차트. 비교 차트는 계열별로 받음
  height?: number;                      // 기본 220 (스파크라인 제외), C6은 360 (fe #94)
  ariaLabel: string;                    // 스크린리더용 차트 설명
  testId?: string;                      // BI04 대사 검증용
}
```

## 4. 차트별 props

### C1 `MonthlyVolumeLine` — 월별 도매 거래량

```ts
export interface MonthlyVolumeLineProps extends BaseChartProps {
  series: [Series];                     // 품목 1개. value = 톤 (어댑터가 volume_kg / 1000)
  unitLabel: '톤';
  footnotes?: string[];                 // 결측 구간 각주 (§5). 어댑터가 만듦, 없으면 생략
}
```

- 어댑터: `rows: [{ym, volume_kg}]` → `points`. **거래가 없는 달은 마트·API에 행이 없습니다**(DATA_SPEC §6). 어댑터가 기간 안의 빠진 `ym`을 `value = 0`, `status = 'available'`, `note = '거래 없음'`으로 채웁니다(DATA_SPEC §7.2.1). 지금 빠진 달은 단감 2021-06·2022-06 두 달뿐이고, 정산정보 원본에서도 0건입니다(fe #21, 2026-12-10 확인). `volume_kg`가 null로 오면 null로 둡니다(지금 마트에는 없음).
- **화면 단위는 톤**(kg ÷ 1000, 김민지 결정). BS01 KPI `recent_12m_tonnes`와 같은 단위입니다.
- 거래가 없는 달의 0은 실제 0입니다(DATA_SPEC §7.2.1: 정산정보는 거래 없음 = 0). 결측과 구분해서 0으로 그리고, 툴팁에 `거래 없음`을 붙입니다.
- Caption 기간은 이 차트의 기간(마트 2021-01–2025-12)입니다. BS01 KPI(최근 12개월, 2025-11–2026-10)와 기간이 다르므로 KPI는 자기 Caption을 따로 둡니다.

### C2 `MonthlyPriceLine` — KAMIS 월평균 도매가격

```ts
export interface MonthlyPriceLineProps extends BaseChartProps {
  series: Series[];                     // 품종(variety)마다 1개, 같은 단위만
  unitLabel: string;                    // 어댑터가 '원/' + 행 `unit`으로 만듦, 예: '원/10kg' (행 unit '10kg', units.month_avg = 'krw')
  priceDays?: Record<Ym, number | null>; // 품종이 1개일 때만. 툴팁에 '조사 n일'
  footnotes?: string[];                 // 결측 구간 각주 (§5). 품종이 여러 개면 '{variety}: ' 접두
}
```

- 어댑터: `rows: [{variety, ym, month_avg, unit, grade, price_days}]`를 `variety`로 나눕니다.
- **품종별 선**(김민지 결정). 대표 품종을 고르거나 품종을 하나의 가격으로 합치지 않습니다(지표 정의는 BS02 담당 이선진). 예외는 아래 **1개월 빈칸 잇기** 하나입니다. 지금 마트에서 품종이 둘 이상인 품목은 4개(사과 2, 배추 4, 무 4, 마늘 2)이고, 품목 안에서 단위가 같습니다.
- **단위가 다른 품종은 한 축에 겹치지 않습니다**(DESIGN §8.3 이중 축 금지). 그런 품목이 생기면 품종별로 차트를 나눕니다.
- 원/kg로 바꾸지 않습니다. `meta.notes`의 "시장 가격 ≠ 매입 원가"를 Caption 아래에 둡니다.
- 가격이 없는 달은 선을 끊습니다(DESIGN §7 일부 기간 결측). 행이 없는 달은 `value = null`, `status = 'na'`입니다(가격 API는 비시즌과 조사 없음을 구분하지 않음).
- **1개월 빈칸 잇기** (DESIGN §7 v0.7.1, fe #38 지혜인 결정): 한 품종 선에서 앞뒤 달은 있고 가운데 한 달만 비었는데, **같은 단위의 다른 품종이 그 달 가격을 갖고 있으면** 그 실제 값을 넣습니다. 앞뒤 평균처럼 없는 값은 만들지 않습니다.
  - 그 점: `value` = 다른 품종의 `month_avg`, `filledFrom` = 그 품종, `note` = `'7월은 햇깐마늘(대서) 가격이에요'`(품종 이름 끝 KAMIS 코드 `(04)`는 뺌). 품종이 1개면 `priceDays`에 그 품종의 조사 일수, 여러 개면 `note` 뒤에 ` · 조사 n일`.
  - 그림: 실선은 그 달에서 끊고, 같은 색 **점선**이 앞 달–그 달–뒤 달을 잇습니다(범례 없음). 각주: `'2025-07, 2026-07: 햇깐마늘(대서) 가격으로 이었어요'`(품종이 여러 개면 `'{variety}: '` 접두).
  - 다른 품종의 가격이 기간 안에서 **모두** 빈칸 잇기에 쓰이면 그 품종 선은 따로 그리지 않습니다(같은 가격이 두 번 나오지 않게). 다른 달 가격도 있으면 그 품종 선은 그대로 둡니다.
  - 2개월 이상 빈칸, 맨 앞·맨 뒤 달, 다른 품종도 없는 달은 지금처럼 끊고 각주를 답니다.
  - 지금 마트: 마늘 깐마늘(대서) 7월 ← 햇깐마늘(대서). API 전체 기간(2021–2026) 6칸, 화면 24개월(2024-12–2026-11) 2칸(2025-07 154,400원 조사 23일, 2026-07 154,339원 조사 12일). 햇깐마늘 선은 그리지 않습니다.
- **자료가 띄엄띄엄인 품목** (DESIGN §7 v0.7.1, fe #38): 품종을 모두 합쳐도 차트 기간 안에 가격이 없는 달이 있으면 C2를 그리지 않습니다. 페이지가 `sparseMonthlyPrice(resp, { period, shippingMonths })`를 먼저 부르고, 결과가 있으면 차트 자리에 `text`를 **회색 문장 한 줄**로 둡니다. **N/A 배지는 붙이지 않습니다**(계산할 수 없는 값이 아니라 자료가 적은 것).

```ts
export interface SparsePriceNotice {
  coveredMonths: number;                // 품종을 합쳐 가격이 있는 달 수
  totalMonths: number;                  // 차트 기간의 달 수
  seasonLabel: string | null;           // BS02 출하 시기, BUSINESS_ANALYTICS §4.10 형식 ('12–5월'). 시즌 품목이 아니면 null
  text: string;                         // 차트 대신 보여 줄 문장
}
```

  - 문장: `'제철(12–5월)에만 도매가격을 조사해서 24개월 흐름을 보여 드리기엔 자료가 부족해요. 월별 가격 흐름은 아래 월별 가격 지수에서 볼 수 있어요.'` 시즌 품목이 아니면 앞부분이 `'도매가격을 조사하지 않은 달이 있어서'`입니다(지금 마트에는 없음).
  - `period`·`shippingMonths`는 `toMonthlyPrice`에 넘기는 것과 같은 값을 넘깁니다. 행이 하나도 없으면 `null`이고, 페이지는 지금처럼 '가격 조사 자료가 없어요'를 씁니다.
  - 지금 마트(화면 24개월): 딸기 11/24, 참외 12, 포도 8, 감귤 11, 복숭아 6, 단감 10. 나머지 10품목은 24/24라 그대로 그립니다(사과·배추·무는 품종을 합치면 24/24).
- **조사 일수:** 같은 달에도 품종마다 `price_days`가 다릅니다(지금 마트에서 59개 품목·월, 예: 배추). 그래서 품종이 1개일 때만 `priceDays`를 쓰고, 여러 개면 각 점의 `note`에 `'조사 n일'`을 넣습니다.
- 계열 이름: `item_name_ko + ' ' + variety` (예: `사과 후지(05)`). `grade`는 1차에서 쓰지 않습니다.
- 어댑터 옵션 `shippingMonths`(`toSeasonalityShipping(item).months`, `/items`): 주면 출하 기간이 아닌 달로만 된 결측 구간을 각주에서 뺍니다(§5). 안 주면 모든 구간을 각주에 넣습니다.

### C3 `PriceIndexHeatmap` — 월별 가격 지수

```ts
export interface HeatmapCell {
  ym: Ym;
  month: number;                        // 1–12
  shippingMonth: boolean;
  status: ValueStatus;
  indexPct: number | null;
  naReason: string | null;              // 마트 na_reason 그대로. 지금 값: '출하 기간 아님' | '조사 가격 없음'. 그 밖: '평년(2021~2025) 기준 없음'(DATA_SPEC §5, DQ01에서는 insufficient_coverage)
}

export interface PriceIndexHeatmapProps extends BaseChartProps {
  rows: Array<{ itemId: ItemId; name: string; slot: SlotIndex; cells: HeatmapCell[] }>; // 1–4행, 각 24칸
  breaks?: [number, number, number, number]; // [70, 85, 115, 130] (fe #55 A안, 2026-12-17; 이전 [85, 95, 105, 115] fe #21). 아래쪽 경계 포함, indexPct 그대로 비교(반올림 안 함)
}
```

- 행 순서 = 선택 칩 순서. 행마다 24칸, 같은 `ym` 열에 맞춥니다.
- `status = 'na'` 칸은 회색 빗금(DESIGN §8.4). 툴팁: `YYYY-MM · 지수 n (100 = 평년)` 또는 `YYYY-MM · 출하 기간 아님`.
- 범례: 색 단계와 `빗금 = 가격 조사 없음 (KAMIS)`(출처 표시라 차트에 둠). 빗금 읽는 법 `HEATMAP_NOTE`는 차트가 그리지 않고 내보내기만 하며, 페이지가 차트 제목 옆 ⓘ에 둡니다(DESIGN §6, data #81 A안, fe #39).
- BI04 기준: 16품목 384칸, `na` 90칸(출하 기간 아님 86 + 조사 가격 없음 4)이 마트와 같아야 함(TEST_PLAN BI04).

### C4 `CompareBar` — 후보 간 한 지표 비교

```ts
export type CompareMetric = 'growth_pct' | 'interest_growth_yoy_rel_pct' | 'cv_pct';

export interface CompareBarProps extends Omit<BaseChartProps, 'evidence'> {
  metric: CompareMetric;
  unitLabel: '%';
  bars: Array<{
    itemId: ItemId;
    name: string;
    slot: SlotIndex;
    value: number | null;
    status: ValueStatus;
    naReason: string | null;
    period: { from: Ym; to: Ym };
    evidence?: EvidenceBadge;
  }>;                                   // 2–4개, 칩 순서
  comparable: boolean;                  // 어댑터가 판단: 후보끼리 period가 다르면 false (fe #20)
}
```

- **값 크기로 정렬하지 않습니다.** 막대 순서 = 칩 순서(TEAM_ROLES BI02: 독립 정규화 지표의 순위 금지).
- `na`인 후보는 막대 자리에 `데이터 없음`(DESIGN §7)과 사유. 0 높이 막대로 그리지 않음.
- 근거 `insufficient`인 후보는 **그 막대 자리에만** N/A 배지와 `na_reason`. 다른 후보 막대는 그대로 그립니다.
- 지속 관심 (3개월) 막대(MK01 상대값, 화면 이름은 DESIGN §14.4): MK01의 `partial`은 지금 모두 저검색량 `caution`에서 생깁니다(관측 100%, 미나리·사과·참외). 이런 `partial`은 차트에 `근거 일부`를 붙이지 않고 [근거 보기]에만 둡니다(§5 우선순위).
- 후보끼리 `period`가 다르면 차트 위에 비교 불가 warn(DESIGN §7). 이 판단은 어댑터가 `comparable: false`로 넘기고, 박스는 페이지가 그립니다. 페이지는 따로 판단하지 않습니다(지혜인 확인, fe #20).
- 막대 끝에 값 글자(DESIGN §8.1).

### C5 `SeasonalityCalendar` — 계절성 달력 (DESIGN §8.5)

```ts
export interface SeasonalityCalendarProps extends BaseChartProps {
  itemId: ItemId;
  name: string;
  variant: 'calendar' | 'band';           // calendar = 상품 인텔리전스 달력 2줄, band = 리포트 시즌 띠 1줄 12칸
  interest:
    | { status: 'pending' }               // `/onset`을 넘기지 않음 (불러오지 못함): 관심 줄을 그리지 않음
    | {
        status: 'available';
        onsetWeek: number;                // ISO 주 (마트 onset_week)
        onsetMonth: number;               // 1–12, 칸을 칠할 달
        weekLabel: string;                // 칸 안 글자, 예: '셋째 주'
        onsetDate: string;                // 'YYYY-MM-DD', 기준 날짜 (v0.14: 화면에 안 보임)
        basis: 'shopping' | 'search';     // 툴팁 '기준'
      }
    | { status: 'na'; naReason: string }; // 무·양파: 줄 전체에 '해마다 시작하는 때가 달라요' (정상 결측, 빗금 아님)
  shipping: {
    status: ValueStatus;
    seasonType: 'seasonal' | 'year_round' | null;
    months: number[];                     // 1–12, 연말을 넘는 시즌은 [12, 1, 2, ...]
    naReason: string | null;              // 고추: '-' 표시
  };
  price: HeatmapCell[] | null;            // calendar만: C3 히트맵의 최근 12개월 12칸 (같은 달 칸, 평균 내지 않음). band는 null
  breaks?: [number, number, number, number]; // calendar 가격 칸 색 단계, C3와 같음 ([70, 85, 115, 130])
  bare?: boolean;                         // band만: 범례·캡션·API 안내 없이 칸만 (띠를 쌓고 아래에 SeasonBandLegend 한 번)
  holidays?: Array<{ month: number; label: string; date: string }>; // calendar만: 명절 줄. 날짜만 놓고 해석은 붙이지 않음 (fe #94)
}
```

- C3와 다른 차트로 둡니다(fe #19, 김민지 결정): C3는 품목 × 24개월 값 칸, C5는 1–12월 구간 표시라 props와 BI04 기준이 다릅니다. **가격 줄 `가격 (최근 12개월)`**: `/price-index/monthly` 24칸 중 최근 12개월(`ym` 마지막 12개)을 어댑터가 `month`대로 1–12월 칸에 놓습니다. 평균 내지 않고, 색 단계·빗금은 C3와 같으며(`breaks`, §5), 툴팁에 연·월을 보여 줍니다. 24개월 전체는 같은 화면 비즈니스 분석의 C3로 링크합니다. 히트맵을 통째로 두 번 그리지 않습니다(DESIGN §8.5, fe #27; 지혜인, fe #23).
- 색(DESIGN v0.6 §8.5): 관심 시작 달 칸 = 두더지 갈색(`--onset` `#48413f`, 흰 글자) + 칸 안에 `weekLabel`, 툴팁에 `11월 셋째 주쯤 (검색 기준)`처럼 `onsetMonth`·`weekLabel`·기준(fe #94, ISO 주와 날짜는 보이지 않음). 출하 월 칸 = 연한 민트(`#d3f5ea`), 리포트 띠는 밝은 민트(`#3cc9a3`). 기호(▲ 등)만으로 표시하지 않습니다. 범례: `예년에 관심이 오르기 시작하는 주`, `출하되는 달`.
- `variant: 'band'`(리포트 시즌 띠): 품목마다 12칸 한 줄. 민트 = 출하 월, 갈색 = 관심 시작 달, 겹치면 반반. 범례 3개. 칸 안 글자는 넣지 않고 툴팁만. **가격 줄은 넣지 않습니다**(`price = null`). 관심 시작 주가 없는 품목(무·양파, MK02 `na`)은 띠 바로 아래에 작은 회색 글자로 `관심 시작: 해마다 시작하는 때가 달라요` 한 줄(달력과 같은 문장, 빗금·경고 없음). 툴팁이 아니라 글자로 둬서 내려받은 리포트에도 남게 합니다(fe #64, 지혜인 결정). 이 품목은 범례에 관심 시작 항목이 없습니다. **리포트처럼 품목마다 띠를 쌓을 때**는 띠에 `bare`를 주면 범례·캡션·API 안내를 그리지 않고(칸과 무·양파 한 줄은 그대로), 띠들 아래에 `SeasonBandLegend`(`meta`, `testId?`)를 한 번 둡니다: 범례 3개는 무·양파가 섞여도 늘 3개, 캡션은 띠 하나일 때와 같은 글자(fe #64, 지혜인 부탁). `bare`는 `calendar`에서는 무시합니다.
- 출하 줄: `/items`의 `shipping_season`(`season_type`, `season_start_month`, `season_end_month`)을 어댑터가 `months`로 펼칩니다. 해를 넘기는 시즌(딸기 12–5월, 감귤·단감 10–2월)도 1–12월 띠에 그대로 칠합니다. 연중 품목은 12칸 모두. 값 없음(고추)은 `-`와 `naReason`.
- 관심 줄: MK02 `mk02_onset`(data #59 마트 표)의 `onset_week`, `GET /v1/items/{id}/onset`(be #22, API_SPEC v0.4 §2)으로 받습니다. `na` 행에도 `basis`가 오지만 어댑터는 쓰지 않습니다. `onsetMonth`·`onsetDate`·`weekLabel`은 어댑터가 정합니다: 기준 연도(`meta.as_of`의 연도)에서 그 ISO 주의 목요일 = `onsetDate`, 그 날짜가 든 달 = `onsetMonth`, 그 날짜의 일(day)로 `첫째`–`다섯째 주`(⌈일 ÷ 7⌉). 지수·곡선·높낮이는 그리지 않고 시작 시점 하나만(DESIGN §8.5).
- AI 글의 주 표기(fe #94): `isoWeekText(text, year?)`(`adapters.ts`)가 AI 답과 리포트 글의 `ISO n주차`를 같은 규칙(그 주의 목요일이 든 달과 주)으로 `n월 n째 주`로 바꿉니다. `year`는 `dataYear(data)`로 넘깁니다: 그 글이 쓴 근거의 가장 늦은 `fetched_at` 연도이고, 근거 날짜가 없으면 글을 만든 연도입니다. 그래서 C5(데이터 기준 연도 `meta.as_of`)와 주가 맞고, 지난해 글을 다시 열어도 주가 바뀌지 않습니다. `year`를 주지 않으면 오늘 날짜의 연도를 쓰므로 화면에서는 늘 넘깁니다.
- 관심·출하 두 줄을 잇는 화살표나 문장은 넣지 않습니다(MARKETING_ANALYTICS §3).
- 페이지는 `/onset`이 올 때까지 달력을 그리지 않고 기다립니다(관심 줄이 나중에 끼어들지 않게). `/onset`이 실패하면 `interest.status = 'pending'`으로 관심 줄과 그 범례 없이 출하·가격 줄만 그리고, 달력 아래에 `관심 시작 줄을 불러오지 못했어요.` 한 줄을 둡니다.

### C6 `GradeRadar` — 소싱 등급 입력 지표 백분위 (fe #72)

```ts
/** 축 = /grade components[].input_id. 순서 = 위에서 시작해 시계 방향 */
export type RadarAxisId = 'bs01' | 'bs02' | 'mk01_rel';
export const RADAR_AXES: readonly RadarAxisId[] = ['bs01', 'bs02', 'mk01_rel'];
export const RADAR_AXIS_LABEL: Record<RadarAxisId, string> = {
  bs01: '거래 성장률',
  bs02: '가격 안정성',
  mk01_rel: '지속 관심 (3개월)',
};
/** 툴팁·표의 원래 값 이름. 가격 축의 원래 값(CV)은 변동성이라 `가격 변동성` (DESIGN §8.6 축 이름 줄) */
export const RADAR_VALUE_LABEL: Record<RadarAxisId, string> = {
  bs01: '거래 성장률',
  bs02: '가격 변동성',
  mk01_rel: '지속 관심 (3개월)',
};

export type RadarMark = 'partial_evidence' | 'caution';   // /grade flags[].kind
export const RADAR_MARK_LABEL: Record<RadarMark, string> = { partial_evidence: '근거 일부', caution: '주의' };
/** 안내 두 줄 (DESIGN §8.6 문구 그대로). cohortSize가 null이면 n 없이 */
export function radarGuide(cohortSize: number | null): [string, string];

export interface RadarAxisValue {
  axis: RadarAxisId;
  percentile: number | null;   // API 값 그대로(0–100, 소수 1자리). 다시 계산하지 않음
  value: number | null;        // 원래 값 (툴팁·표)
  unitLabel: string;           // units에서 어댑터가 만듦
  status: ValueStatus;
  naReason: string | null;
  period: { from: Ym; to: Ym } | null;
  comparedWith: { from: Ym; to: Ym } | null;
  source: string | null;
  fetchedAt: string | null;
  evidenceStatus: EvidenceStatus | null;
  marks: RadarMark[];          // flags 중 이 축(input_id) 것만. mk01_rel의 caution, 저검색량만의 mk01_rel partial_evidence는 넣지 않음(DESIGN §8.6)
  markReasons: string[];       // 남긴 marks의 사유(API flags[].reason, marks와 같은 순서). 툴팁에 보임
}

export interface RadarSeries {
  itemId: ItemId;
  name: string;                // item_name_ko
  slot: SlotIndex;             // 4-1은 0, 후보 비교는 칩 순서
  drawable: boolean;           // 축 3개 percentile이 모두 있을 때만 true
  naReason: string | null;     // drawable = false일 때 보일 문장 (API na_reason 그대로)
  axes: [RadarAxisValue, RadarAxisValue, RadarAxisValue];  // RADAR_AXES 순서
}

export interface GradeRadarProps extends Omit<BaseChartProps, 'evidence'> {
  variant: 'single' | 'compare';
  series: RadarSeries[];       // single 1개, compare 2–4개 (칩 순서, 값으로 정렬하지 않음)
  cohortSize: number | null;   // 안내 ①의 n = 응답 cohort.cohort_size
  // 아래는 fe #94
  noTable?: boolean;           // 같은 값의 표가 바로 옆에 있을 때 `표로 보기`를 뺌 (4-1)
  noGuide?: boolean;           // 안내 두 줄을 페이지가 ⓘ로 보일 때 (4-1, 후보 비교)
  noTooltip?: boolean;         // 툴팁을 끔 (4-1)
  selectedAxis?: RadarAxisId | null;     // 고른 축 강조
  onAxis?: (axis: RadarAxisId) => void;  // 있으면 축 이름을 누를 수 있음
  below?: ReactNode;           // 그림과 출처 줄 사이에 넣을 것
}
```

- 백분위 방향은 be가 이미 맞춰서 보냅니다. 0 = 가장 덜 선호, 100 = 가장 선호(be `app/services/grade.py` 3번). 그래서 가격 안정성 축도 바깥쪽이 더 안정적입니다. 어댑터와 차트는 뒤집지 않습니다.
- 축: 위에서 시작해 시계 방향으로 거래 성장률 → 가격 안정성 → 지속 관심 (3개월). 격자 25·50·75·100, 축 최댓값 100 고정(fe #72, 지혜인 결정).
- **면적 값 없음**: 다각형 넓이·합계·평균을 계산하거나 보이지 않습니다(fe #72). 축 끝 값 글자는 넣지 않고 툴팁(후보·축·백분위·원래 값·단위·기간, 부분 근거·주의면 사유)과 표에만 둡니다. 후보 비교는 툴팁과 늘 펼친 표, 4-1은 툴팁을 끄고(`noTooltip`, fe #94) 옆 입력별 표에 둡니다(DESIGN §8.6, 지혜인 fe #73 리뷰). ECharts radar는 꼭짓점이 아니라 다각형 단위로 툴팁이 떠서, 툴팁 하나에 그 후보의 세 축을 모두 보입니다: 줄마다 `축 · 백분위 · 원래 값 이름(RADAR_VALUE_LABEL) 값 단위 · 기간`, 표시가 있으면 `· 근거 일부: 사유`.
- 색: DESIGN §8.1 계열 색 `PALETTE[slot]`. 4-1 한 품목은 slot 0(민트), 후보 비교는 칩 순서(fe #72). 면 채움은 같은 색으로 4-1 18%, 후보 비교는 평소 10%·강조한 후보 22%·흐려진 후보는 채움 없음, 선 2px(강조 3px), 꼭짓점 점 없음(fe #94), 격자 숫자는 50·100에만(DESIGN §8.6).
- 후보 비교 겹침: 범례에 마우스를 올리면 그 품목만 진하게, 나머지는 흐리게. 터치는 범례를 눌러 켜고 끄고, 키보드 포커스는 마우스와 같게 움직입니다(fe #72). 범례 항목은 HTML 버튼이고, 누르면 강조가 고정되며(`aria-pressed="true"`) 다시 누르면 풀립니다.
- **N/A**: 축 하나라도 N/A인 품목은 다각형을 그리지 않고 사유(`na_reason`)를 보입니다(fe #72). 4-1은 차트 자리에 사유, 후보 비교는 그 품목만 빼고 범례 자리에 회색 글자 `후보 이름 · 사유`(`데이터 없음` 같은 말 없이 사유 그대로), 다른 품목은 그대로 그립니다. N/A 배지는 쓰지 않습니다(DESIGN §8.6, v0.7.8 §7; 지혜인 fe #73 리뷰).
- 부분 근거·주의(`flags`): 다각형은 그대로 그리고, 축 이름 아래 줄에 작은 회색 글자 `· 근거 일부`·`· 주의`를 붙이고 툴팁에 사유를 보입니다. 4-1은 툴팁을 꺼서(`noTooltip`, fe #94) 옆 입력별 표의 `근거` 칸에서 상태 아래에 `근거 일부: 사유`를 한 줄로 보입니다. 표시와 사유는 레이더와 같은 `axisMarks`(`adapters.ts`)로 정합니다. MK01은 표시만 두고 사유는 보이지 않습니다(main #119 D2). 새 배지는 없습니다(fe #72, DESIGN §8.6). **MK01 `caution`(저검색량)은 레이더에 표시하지 않고** [근거 보기]에만 둡니다(DESIGN §8.6, §5 MK01 줄과 같음). **MK01이 저검색량 때문에만 `partial`인 경우**(관측은 다 있음, `coverage_pct = 100`)도 `· 근거 일부`를 붙이지 않습니다(DESIGN v0.7.10 §8.6, fe #75). `/grade` `flags`로는 이 경우를 가려낼 수 없어서(김한승 fe #74) `/evidence`의 `mk01_rel` 행으로 판정하고, 판정은 C1·C2 캡션과 같은 `isCautionOnlyMk01Partial`(`adapters.ts`)을 씁니다.
- **V4 (b) (`cohort.display = 'inputs_only'`)에서도 그립니다.** 레이더는 입력별 백분위만 쓰고 등급(`grade`)·종합점수(`score`)는 읽지 않으므로, `display` 값(`inputs_only`·`score_only`·`full`, be #37)과 상관없이 같게 그립니다. **2026-12-23 V4 결과를 본 뒤 바꾼 규칙**입니다: 12/21 합의 표(main #159 §6)에서 입력별 백분위는 (a) 줄에만 있었고, v0.9–0.10은 (b)면 숨겼습니다(`hiddenReason: 'stage_b'`, 김민지 fe #72). 결과 뒤 지혜인·김한승 제안, 네 명 동의(main #159, 2026-12-23). DESIGN §2.5·§8.6(v0.7.14, fe #81), ANALYTICS §2.7(main #188)과 같은 기준입니다. `hiddenReason`과 빈 `<figure data-hidden="stage_b">`는 없앴습니다.
- 안내 두 줄: 레이더 옆에 ① 백분위는 비교한 품목 n개 안의 위치이고 점수나 순위가 아니라는 문장 ② 가격 안정성은 가격이 싸다는 뜻이 아니라는 문장(가격 방향, 이선진·김한승, fe #72). 문구는 `radarGuide`이고, 두 화면 모두 페이지의 ⓘ 안에 둡니다(`noGuide`, fe #94). 다만 `점수나 순위가 아니에요`는 접지 않고, 레이더 위 `비교한 품목 n개 기준 · 점수나 순위가 아니에요` 줄에 늘 보입니다(등급을 숨긴 (b) 기준, main #159, 김민지 fe #94 리뷰). ②에서 `(CV)`를 뺐습니다. v0.11: ①은 `백분위 = 비교한 품목 n개 안의 위치. 점수나 순위가 아니에요`(DESIGN v0.7.14 §8.6, 지혜인 fe #81; `등급을 받은 품목` → `비교한 품목`, 면적을 종합점수처럼 읽지 않게 뒤 문장 붙임). `cohortSize`가 null이면 `n개` 없이 `백분위 = 비교한 품목 안의 위치. 점수나 순위가 아니에요`.
- 백분위 숫자는 4-1과 후보 비교 레이더에만 보이고, 비교표·칩은 등급 배지만(D8 변경, fe #72 네 명 동의 2026-12-22. ANALYTICS §2.7·§4는 김한승 PR).
- 구현: 김민지(fe #72, 김한승 제안). 4-1(한 품목)과 후보 비교 겹쳐 보기를 한 PR로(12/28). 리뷰는 김한승(등급 규칙)·지혜인(페이지).
- 캡션 기간: 모든 후보·축의 `period`를 합친 범위(가장 이른 시작 – 가장 늦은 끝). 세 입력의 기간이 서로 달라서이고, 축마다 기간은 후보 비교는 툴팁에, 4-1은 옆 입력별 표에 있습니다.
- 그리는 방식: ECharts radar(SVG 렌더러). 후보 비교는 레이더 아래 표(후보 × 3축 백분위·원래 값)를 늘 펼쳐 두고 BI04 `data-*`를 답니다. 4-1은 `noTable`로 이 표를 빼고 옆 입력별 표로 값을 보입니다(fe #94).
- 후보 비교 범례(fe #94): 그래프 오른쪽에 세로로 둡니다(720px 이하는 줄바꿈). 레이더가 처음 보일 때 후보를 한 번씩 차례로 강조하고, 사용자가 손대면 멈춥니다. 움직임 줄이기면 하지 않습니다.
- 어댑터 `toGradeRadar(resp, { variant, itemIds, evidence })`:
  - `evidence`: 품목별 `/v1/items/{id}/evidence`의 `mk01_rel` 행(`Partial<Record<ItemId, EvidenceRow>>`, `evidenceRowOf(resp, 'mk01_rel')`로 고름). 4-1은 C1·C2가 이미 받는 `/evidence` 응답을 같이 쓰고, 후보 비교는 후보마다 받습니다(최대 4번). 없으면 `partial_evidence` 표시를 그대로 둡니다(근거를 확인 못 했을 때 표시를 빼지 않음).
  - single: `/items/{id}/grade` 응답 → `series` 1개, `slot` 0.
  - compare: `/grades` 응답 `items`에서 칩의 `item_id`만 칩 순서로 골라 `slot` 0–3.
  - `components`를 `input_id`로 찾아 `RADAR_AXES` 순서로 놓습니다. 없는 축은 `status: 'na'`.
  - `flags`를 `input_id`별로 나눠 `marks`. `mk01_rel`의 `caution`은 뺍니다. `mk01_rel`의 `partial_evidence`는 그 품목 `evidence` 행이 `isCautionOnlyMk01Partial`이면 뺍니다.
  - `meta.as_of`·`meta.sources` → `ChartSourceMeta` (C1–C5와 같음).
  - 안내 ①의 n은 응답 `cohort.cohort_size`를 `cohortSize`로 넘깁니다(`/grade`·`/grades` 모두 `cohort`가 옴, 김한승 fe #73 리뷰).
  - `cohort.display`·`display_reason`(be #37, API_SPEC 0.8)은 타입에만 있고 어댑터는 읽지 않습니다. 등급·종합점수 자리의 `display_reason`은 페이지가 보입니다(DESIGN §14.3·§14.4, fe #81).
  - 잘못된 입력이면 그리지 않고 오류를 냅니다(페이지가 오류 문장을 보임): compare가 2–4개가 아님, 같은 품목이 두 번, `/grades`에 없는 품목, 단위 `units.bs01`·`units.bs02`·`units.mk01_rel`이 `pct`가 아님.

## 5. 상태별 표시 (BI03)

| 입력 | 차트 안 | 차트 밖 (페이지) |
| --- | --- | --- |
| `value = null`, `status = 'na'` | 점·칸 비움, 툴팁에 `na_reason` | — |
| 1개월 빈칸을 다른 품종이 채움 (C2) | 그 품종의 실제 값으로 점선 연결, 툴팁·표에 `'7월은 {품종} 가격이에요'`, 각주 `'{달}: {품종} 가격으로 이었어요'` (§4 C2) | — |
| 품종을 합쳐도 빈 달이 있음 (C2) | 그리지 않음 | 차트 자리에 `sparseMonthlyPrice().text` 회색 문장 한 줄, 배지 없음 (§4 C2) |
| 연속 결측 구간 | 선 끊기 + 각주 `YYYY-MM~YYYY-MM 데이터 없음` (한 달이면 `YYYY-MM 데이터 없음`, 어댑터가 구간 계산해 `footnotes`로 넘김). 앞뒤가 모두 비어 선이 안 생기는 한 달 값은 점으로 그림. **출하 기간이 아닌 달로만 된 구간은 각주에 넣지 않음** (`/items` `shipping_season` 기준; 시즌 품목은 비시즌 구간이 품종마다 6–7개라 각주가 길어짐) | — |
| `evidence.status = 'sufficient'` | 없음 | — |
| `'partial'` | Caption 끝에 `근거 일부 · {evidence_note}`. 단, MK01 지표에서 관측이 다 있고(`coverage_pct = 100`) `caution` 때문에만 생긴 `partial`은 표시하지 않음 (아래 MK01 줄이 우선) | MK01 caution이면 [근거 보기]에 저검색량 문구 |
| `'insufficient'` | 차트 대신 N/A 배지 + `na_reason` (DESIGN §7 평가 불가). C4는 그 막대 자리만 | [근거 보기]에 필요한 근거 |
| `'not_applicable'` | 값이 없는 게 정상: `해당 없음` + `na_reason`. N/A 배지와 다르게 | — |
| BS02 `caution = true` | 값은 그대로 그림. 툴팁에 `caution_reason` | — |
| MK01 `*_caution = true` | 차트에 표시 안 함 | [근거 보기]에만 저검색량 문구 (DESIGN §7) |
| C6 축 하나라도 `percentile = null` | 그 품목 다각형 없음 + `na_reason` (§4 C6) | — |
| C6 `flags` (`partial_evidence`·`caution`) | 그 축 이름 아래 줄에 표시, 다각형은 그림. MK01 `caution`과 저검색량만의 MK01 `partial`(`/evidence`로 판정)은 표시 안 함 | [근거 보기] |
| C6 `cohort.display = 'inputs_only'` (V4 (b), DESIGN §2.5) | 그대로 그림 (백분위만 씀, 2026-12-23 V4 결과 뒤 변경, §4 C6) | 등급 배지·종합점수 대신 `display_reason` 한 줄 (DESIGN §14.3·§14.4, fe #81) |

## 6. 검증 (BI04 연결)

- 어댑터마다 단위 테스트: 마트 CSV 한 품목 → props 값이 같은지(`tests/unit/charts/`).
- 컴포넌트는 `testId`와 그린 값을 `data-*` 속성으로 남겨 e2e에서 마트와 대조합니다.
  - 그리는 방식: C1·C2·C4는 ECharts(SVG 렌더러), C3·C5는 HTML 표(칸마다 스크린리더 문구와 `data-*`가 필요해서). C1·C2·C4 값은 차트 아래 `표로 보기` 표에 같이 둡니다.
  - 공통: `<figure data-testid data-evidence>` (`data-evidence` = `chart` | `partial` | `insufficient` | `not_applicable`).
  - C1·C2 표 칸: `data-item`·`data-series`·`data-ym`·`data-status`·`data-value`(null이면 빈 값). C2에서 다른 품종 가격으로 이은 칸은 `data-filled-from`(그 품종)이 붙고, 대사는 그 품종의 API 행과 맞춥니다. C4: 바깥 `data-comparable`, 표 칸 `data-item`·`data-metric`·`data-status`·`data-value`.
  - C3 칸: `data-item`·`data-ym`·`data-status`·`data-value`. C5: 줄 `data-row`(`interest`·`shipping`·`price`), 출하 칸 `data-month`·`data-shipping`, 가격 칸 `data-month`·`data-ym`·`data-status`·`data-value`, 관심 시작 칸 `data-onset`, 명절 줄 `data-row="holiday"`의 칸 `data-month`·`data-holiday`.
  - C6: 바깥 `data-variant`(`single`·`compare`). 표 행 `data-item`, 표 칸 `data-item`·`data-slot`·`data-axis`·`data-status`·`data-percentile`(null이면 빈 값)·`data-value`(null이면 빈 값)·`data-marks`(`partial_evidence`·`caution`, 공백으로 구분). 그리지 않은 품목의 행은 `data-drawable="false"`·`data-na-reason`, 후보 비교 범례 자리는 `li.fa-radar__skip[data-item]`. 범례 버튼 `data-slot`. v0.11에서 `data-hidden` 없앰((b)에서도 그림). 4-1 화면은 `noTable`이라 이 표가 없습니다(fe #94). BI04의 4-1 대사는 표를 켠 컴포넌트를 따로 그려서 합니다.
- C5 가격 줄: 16품목 × 12칸 = 192칸(2025-12 ~ 2026-11), `na` 46칸(출하 기간 아님 43 + 조사 가격 없음 3)이 마트 `bs02_price_index_monthly`와 같아야 함 (2026-12-10 마트 기준).
- **실제 API 대사 테스트** `tests/integration/bi04_reconcile.test.tsx` (data #81, 지혜인 요청): 로컬 Compose API(`BI04_API_URL`, 기본 `http://127.0.0.1:8000` = data `compose.yaml` 백엔드 기본 포트. `BACKEND_PORT`를 바꿨으면 `BI04_API_URL=http://127.0.0.1:18000`처럼 지정) → 어댑터 → 컴포넌트 `data-*`가 API 값 그대로인지 칸마다 보고, 개수는 아래 마트 숫자와 맞춥니다. API가 없으면 건너뜁니다. 마트 CSV는 읽지도 레포에 두지도 않습니다. 품목을 하나씩 불러요(로컬 백엔드 DB 연결 15개).

| 차트 | 기대값 (zip v6, 2026-12-28 마트) |
| --- | --- |
| C1 거래량 | 16품목 × 71개월(2021-01 ~ 2026-11) = 1,136칸 = API 1,133행 + 행 없는 달 0 3칸 (단감 2021-06, 2022-06, 2026-07) |
| C2 가격 | API 전체 기간: 차트 16개, API 951행이 모두 그려짐(이은 칸 6 = 마늘 7월 ← 햇깐마늘), 나머지 칸은 빈 값(`na`). 화면 24개월: 조회 불가 6품목(딸기·참외·포도·감귤·복숭아·단감), 이은 칸 2 |
| C3 히트맵 | 384칸, `na` 90칸 (DESIGN §16.4) |
| C4 비교 막대 | 지표 3개 × 16 = 48개, `na` 1 (고추 거래 성장률) |
| C5 계절성 달력 | 가격 192칸, `na` 46칸 (위 줄, DESIGN §16.4), 출하 칸 128개, 관심 시작 칸 14개(칸 툴팁의 `n월 n째 주` = API ISO 주의 목요일이 든 달과 주, 기준 연도 2026), 관심 문장 줄 2개(무·양파, `na_reason` 그대로) |
| 자료 충실도 | C1(`bs01`)·C2(`bs02`) 차트 32개의 `data-evidence` = `/evidence` |
| C6 소싱 등급 레이더 | 4-1: 16품목 × 3축 = 48칸, 백분위 없는 칸 3 (고추: BS01 `na`라 비교 품목 밖, 그리지 않음). 칸마다 `data-percentile`·`data-value`·`data-status`·`data-marks`가 `/grade` 그대로. 후보 비교: 4개씩 4묶음 × 3축 = 48칸, `/grades` 백분위 = `/grade`, 칩 순서 = `data-slot`. `display = 'inputs_only'`(be #37) 기준 |

- C6 대사는 be #37(`3c8b296`) 병합 뒤 로컬 API(zip v5, 2026-12-23)로 했습니다(위 표 C6 줄). zip v5의 다른 12개 마트는 zip v4와 바이트가 같아 위 C1–C5 기대값도 그대로입니다. zip v6(2026-12-28, 첫 수집 갱신, main #171)에서는 정산정보가 2026-11까지 늘어 C1만 바뀌었고(1,120 → 1,136칸), C2–C6과 자료 충실도는 그대로 통과했습니다. 품목별 값·등급은 이 문서에 쓰지 않습니다(ANALYTICS §2.8).
- 마트가 바뀌면(zip 갱신) 이 표와 테스트의 `EXPECT`를 같이 고칩니다.

## 7. 결정과 열린 질문

김민지가 정한 것 (시각화 담당, TEAM_ROLES 책임표 "BI visualization section, chart components" A/R):

- 월별 거래량 화면 단위: 톤 (§4 C1)
- KAMIS 가격: 품종별 선 (§4 C2), 조사 일수는 품종이 여러 개면 점마다 (§4 C2)
- 계절성 달력: C3에 얹지 않고 C5로 따로 (§4 C5, fe #19)
- 비시즌 구간은 결측 각주에서 뺌 (§5)
- C2 1개월 빈칸은 다른 품종의 실제 값으로 점선 연결, 그 값을 모두 내준 품종 선은 따로 그리지 않음 (§4 C2, fe #38 지혜인 결정에 맞춤)
- C2 조회 불가 판단은 어댑터 `sparseMonthlyPrice`가 하고, 문장 표시는 페이지가 함 (§4 C2, fe #38)
- C3·C5는 ECharts 대신 HTML 표로 그림 (§6)

확인이 필요한 것:

| 이슈 | 질문 | 확인 |
| --- | --- | --- |
| fe #19 | 관심 추이 선·브리핑 스파크라인 1차 포함 여부 (API가 주간 값을 주지 않음, API_SPEC §1 Restricted data) — **1차에서 뺌** (지혜인·김한승, 2026-12-10). 계절성 달력(DESIGN §8.5)은 **C5로 따로** (김민지, 2026-12-10), 관심 줄용 MK02 마트 표는 data #59 | 김한승, 지혜인 |
| fe #20 | 차트·페이지 경계: 어댑터를 김민지가 맡는 안 (§1) — **확인** (지혜인, 2026-12-10). `comparable`도 어댑터가 판단 | 지혜인 |
| fe #21 | 히트맵 색 단계 경계값 85·95·105·115 확정 (DESIGN Q8) — **확정** (이선진, 2026-12-10): 아래쪽 경계 포함, `index_pct` 반올림 없이, 범례 '빗금 = 가격 조사 없음' | 이선진 확인 |
| fe #55 | 히트맵 경계값을 70·85·115·130으로 바꿈 (A안, 평년 ±15% = 비슷), 범례를 평년 대비 % 문구로 — 이선진·김민지·지혜인 동의 (2026-12-17) | 팀이 정한 표시 기준 |
| fe #22 | 앱 골격(Vite·React·TS·ECharts) 일정. V03 차트 구현의 선행 조건 — fe #25로 올라옴 (12/10) | 지혜인 |
| — | 백엔드와 맞출 것 (어댑터 초안에서 확인, be main `85252f3`): ① ~~`/evidence` 미구현이라 어댑터는 DQ01 행 배열을 직접 받음~~ → be #15로 구현됨, `evidenceRowOf(resp, indicatorId)`로 한 행을 고름 (2026-12-11) ② `meta.as_of`가 null일 수 있음 → Caption 기준일을 빼고 그림 ③ `meta.sources`가 가나다순이라 Caption 출처 순서도 그 순서 ④ `volume_kg`는 null이 오지 않음(타입은 null 허용 유지) | 김한승 |
| fe #72 | `/grade`·`/grades` 경로와 필드가 API_SPEC v0.5에 없음(be 코드는 `[Proposed]`). 올라와야 C6 BI04 대사 기준이 생김 — API_SPEC 0.8(main #188, 2026-12-23, 리뷰 중) §3에 `display`와 함께 올라옴. 병합되면 닫음 | 김한승 |
| fe #72 | D8 변경: 백분위는 4-1과 후보 비교 레이더에만, 비교표·칩은 등급 배지만 — **네 명 동의** (2026-12-22). ANALYTICS §2.7·§4 D8 행은 김한승 PR, DESIGN은 지혜인 | 팀이 정한 표시 기준 |
| fe #72 | 레이더 N/A가 DESIGN v0.7.8 §7 N/A 배지 쓰는 곳 세 곳에 없음. 사유만 보일지 배지도 붙일지 — **배지 없이 사유**: 4-1은 차트 자리에 `na_reason`, 후보 비교는 범례 자리에 회색 `후보 이름 · 사유` (DESIGN v0.7.9 §8.6, fe #74) | 지혜인 확인 |
| main #159 | V4 (b)에서 레이더 — **보임** (2026-12-23, V4 결과를 본 뒤 변경. 12/21 합의 표에서 백분위는 (a)에만 있었음; 지혜인·김한승 제안, 네 명 동의 main #159). §4 C6, §5 | 팀이 정한 표시 기준 |
| fe #81 | (b) 안내 첫 줄 문구 — **확정**: `백분위 = 비교한 품목 n개 안의 위치. 점수나 순위가 아니에요`(첫 줄 뒤에 붙임, n = `cohort.cohort_size`), 문구는 DESIGN v0.7.14 §8.6 "안내 두 줄" 행 한 곳에만 (지혜인 fe #81 `f18f96a`, 2026-12-23). `radarGuide`를 같게 고침 | 지혜인 확인 |
| fe #72 | 부분 근거·주의 표시 위치 — **축 이름 아래 줄**(같은 줄이면 4-1 카드 폭에서 글자가 카드 밖으로 넘침). DESIGN v0.7.16 §8.6(fe #83)에 반영 (지혜인 fe #84 리뷰, 2026-12-23) | 지혜인 확인 |
| fe #72 | 채움 투명도, 부분 근거·주의 표시 모양, 안내 두 줄 문구 — **확인**: 채움 4-1 18%·후보 비교 10%/강조 22%/흐림 없음, 축 이름 뒤 회색 `· 근거 일부`·`· 주의` + 툴팁 사유(MK01 `caution`은 [근거 보기]에만), 문구는 §8.6 (DESIGN v0.7.9, fe #74) | 지혜인 확인 |

## 개정 이력

| Version | Date | Status | 내용 |
| --- | --- | --- | --- |
| 0.1 | 2026-12-10 | DRAFT | 첫 초안: 1차 차트 4개(C1–C4), 공통 타입, 차트별 props, 상태별 표시(BI03), BI04 연결. 결정 2개(거래량 톤, 품종별 선), 열린 질문 4개(fe #19–#22). 기준: API_SPEC v0.2(main #94 head `704bd72`), DATA_SPEC v0.2 §5·§7, DESIGN v0.5(fe #18 head `7b2e2c5`). 리뷰 중 반영: 히트맵 경계값 확정(fe #21, 이선진); 지혜인 리뷰(fe #23) — C1 빠진 달 = 0·'거래 없음'(단감 원본 0건 확인), C4 `comparable` prop·MK01 caution `partial` 우선순위·`insufficient`는 그 막대만, C3 `naReason` 마트 값 그대로, C2 `unitLabel`·`source`는 어댑터가 만듦; fe #19 1차 제외·fe #20 확인. 어댑터 초안 반영: C5 계절성 달력 추가(fe #19, 출하·관심 2줄, 가격은 C3 1행), C2 조사 일수는 품종이 여러 개면 점마다, 비시즌 구간은 결측 각주에서 뺌, 백엔드와 맞출 것 4개(§7) |
| 0.1 | 2026-12-10 | DRAFT | DESIGN §8.5·§14.4 변경 반영(fe #26, fe #18 `78d4106`): C5 아래 C3 1행 없음, 관심 시작 칸 색·`weekLabel`·`onsetDate`, 리포트 시즌 띠 `variant: 'band'`. C4 관심 막대 이름 '지속 관심 (3개월)'. C5 `가격 (최근 12개월)` 줄 `price: HeatmapCell[]` 추가(calendar만, band 제외), BI04 192칸·`na` 46칸 (DESIGN §8.5 fe #27, 지혜인). C5 `breaks?` 추가(어댑터 fe #29 리뷰, 지혜인) |
| 0.2 | 2026-12-11 | DRAFT | V03 차트 컴포넌트 C1–C5 구현 반영(C5 관심 줄은 MK02 API 전이라 `pending`이면 그리지 않음). C1·C2 `footnotes` prop 추가(결측 각주를 어댑터가 만듦), C2 어댑터 옵션 `shippingMonths`. C5 관심 시작 색 하늘색 → 두더지 갈색(DESIGN v0.6 §8.5). 앞뒤가 빈 한 달 값은 점으로(§5). §6 그리는 방식(C1·C2·C4 ECharts SVG, C3·C5 HTML 표)과 `data-*` 속성 목록. §7 ① `/evidence` 구현됨(be #15) → `evidenceRowOf`. 혜인 리뷰(fe #34) 반영: §1 페이지는 어댑터 결과를 `useMemo`로, 값과 단위는 붙여 씀(`15,920원/kg`), 음수는 모든 단위에서 마이너스 기호 `−` |
| 0.3 | 2026-12-15 | DRAFT | C3 히트맵 설명 `HEATMAP_NOTE`를 차트에서 빼고 `index.ts`에서 내보냄. 페이지가 제목 옆 ⓘ에 둠(DESIGN §6, data #81 A안, 지혜인 fe #39). 범례의 `빗금 = 가격 조사 없음 (KAMIS)`는 그대로 |
| 0.4 | 2026-12-15 | DRAFT | §6 실제 API 대사 테스트(`tests/integration/bi04_reconcile.test.tsx`, data #81 지혜인 요청)와 차트별 기대값 표 (zip v4 마트: C1 1,120칸, C2 951값, C3 384/90, C4 48/1, C5 192/46·출하 128, 근거 32). 기본 주소는 Compose 백엔드 기본 포트 `8000`(지혜인 리뷰), 다른 포트는 `BI04_API_URL` |
| 0.5 | 2026-12-15 | DRAFT | C2 월별 도매 가격 표시 규칙(fe #38, DESIGN §7 v0.7.1 fe #42): 1개월 빈칸을 같은 단위의 다른 품종 실제 값으로 점선 연결(`Point.filledFrom`, 툴팁·각주, 값을 모두 내준 품종 선은 그리지 않음; 평균으로 채우지 않음), 품종을 합쳐도 빈 달이 있으면 차트 대신 회색 문장(`sparseMonthlyPrice`, `SparsePriceNotice`, 배지 없음). §5 두 줄, §6 `data-filled-from`과 C2 기대값(이은 칸 6, 화면 24개월 조회 불가 6품목·이은 칸 2), §7 결정 2개 |
| 0.6 | 2026-12-16 | DRAFT | C5 관심 시작 줄 연결: MK02 `GET /v1/items/{id}/onset`(be #22, API_SPEC v0.4). 페이지는 `/onset`을 기다렸다가 그리고, 실패하면 관심 줄 없이 한 줄 안내(§4 C5). §6 C5 기대값에 관심 시작 칸 14개·문장 줄 2개(무·양파) |
| 0.7 | 2026-12-22 | DRAFT | C5 `variant: 'band'`: 관심 시작 주가 없는 품목(무·양파)은 띠 아래 회색 한 줄 `관심 시작: 해마다 시작하는 때가 달라요`(fe #64, 지혜인 결정 A안). BI04 띠 테스트(fe #65)에 이 문장 확인 추가 |
| 0.8 | 2026-12-22 | DRAFT | C5 band `bare`(범례·캡션·API 안내 없이 칸만)와 `SeasonBandLegend`(쌓인 띠 아래 범례 3개 + 캡션 한 번) 추가 — 리포트 시즌 띠(fe #64, 지혜인 부탁). BI04 띠 테스트에 `bare` 칸이 같은지 확인 추가 |
| 0.9 | 2026-12-22 | DRAFT | C6 `GradeRadar` 추가(fe #72, 지혜인 결정): 축 3개(거래 성장률·가격 안정성·지속 관심 (3개월), 시계 방향)·격자 25–100·면적 값 없음·계열 색·후보 비교 겹침(범례 강조, 터치·키보드)·N/A면 다각형 없음·부분 근거·주의는 축 이름 옆·(b) 단계 숨김(`hiddenReason`)·안내 두 줄. 어댑터 `toGradeRadar`(be main `8d3eba7` `/grade` 필드), §5 세 줄, §6 `data-*`와 BI04 대사 계획, §7 열린 질문 4개. 리뷰 중 반영(fe #72, 김한승): D8 네 명 동의, 컴포넌트 구현 김민지(4-1 먼저), 안내 ① 기준을 '등급 받은 품목 n개 안의 위치'로 고침, n = `cohort.cohort_size`(`cohortSize` prop, fe #73 리뷰). DESIGN v0.7.9 §8.6(fe #74 `8113b5b`)과 지혜인 리뷰에 맞춤: 후보 비교 N/A는 범례 자리 회색 `후보 이름 · 사유`(배지 없음), 툴팁에 기간, 채움 18%·10%·22%, 부분 근거·주의는 축 이름 뒤 회색 글자, MK01 `caution`은 레이더에 표시 안 함, 두 화면 모두 접힌 `표로 보기`에 `data-*`, 선·점 크기, §7 두 줄 확인 |
| 0.10 | 2026-12-22 | DRAFT | C6: MK01이 저검색량 `caution` 때문에만 `partial`이면(`coverage_pct = 100`) 레이더 축 이름 뒤에 `· 근거 일부`를 붙이지 않음 — C1·C2 캡션과 같은 기준(§5), DESIGN v0.7.10(fe #75). `/grade` `flags`로는 가려낼 수 없어(김한승 fe #74) 어댑터 옵션 `evidence`(품목별 `/evidence`의 `mk01_rel` 행)를 받아 `isCautionOnlyMk01Partial`로 판정, 행이 없으면 표시를 그대로 둠. §5 C6 줄 |
| 0.11 | 2026-12-23 | DRAFT | C6 V4 (b) 뒤 (main #159): **(b)에서도 레이더를 그림** — 2026-12-23 V4 결과를 본 뒤 바꾼 규칙(12/21 합의 표에서 백분위는 (a)에만), 네 명 동의. `hiddenReason`·`data-hidden` 없앰, `cohort.display`·`display_reason`(be #37, API_SPEC 0.8 main #188)은 어댑터가 읽지 않음, §5 행 바꿈. C6 구현과 맞춤: `RadarAxisValue.markReasons`, `RADAR_VALUE_LABEL`(가격 축 원래 값 `가격 변동성`)·`RADAR_MARK_LABEL`·`radarGuide`, 툴팁은 후보 하나에 세 축(ECharts radar), 캡션 기간은 모든 축 기간을 합친 범위, 어댑터 오류 조건 4개, 범례 버튼 고정(`aria-pressed`), §6 `data-*` 추가(표 행 `data-item`, `fa-radar__skip`, 범례 `data-slot`). 안내 첫 줄 `백분위 = 비교한 품목 n개 안의 위치. 점수나 순위가 아니에요`(DESIGN v0.7.14 §8.6, 지혜인 fe #81). §7: 안내 문구 확정(fe #81), 표시 위치 축 이름 아래 줄·화면 읽기 이름 `소싱 지표 백분위 레이더` 확정(지혜인 fe #84 리뷰). §6 C6 BI04 대사 추가(be #37 병합 뒤 로컬 API, zip v5): 4-1 48칸(백분위 없는 칸 3), 후보 비교 48칸 |
| 0.12 | 2026-12-29 | DRAFT | §6 BI04 기대값을 zip v6(2026-12-28, 첫 수집 갱신, main #171) 기준으로: C1 16품목 × 71개월 = 1,136칸 = API 1,133행 + 행 없는 달 3칸(2026-11 한 달 추가). C2–C6·근거 상태 기대값은 그대로(v6 로컬 API에서 통과). 테스트 `EXPECT.c1` 같이 고침 |
| 0.13 | 2026-12-29 | DRAFT | 화면 이름 `근거 상태` → `자료 충실도`(지혜인 결정, fe #92). §6 표와 설명의 이름만 바꿈. 값, `data-evidence`, `/evidence` API, 기대값은 그대로 |
| 0.14 | 2026-12-31 | DRAFT | fe #94 화면에 맞춤. C5: 관심 시작 툴팁 ISO 주 → `n월 n째 주쯤`, 출하 색 민트, 명절 줄 `holidays`, AI 글 주 표기 `isoWeekText`(연도는 `dataYear`). C6: 꼭짓점 점 없음, 새 props 6개, 안내 두 줄은 ⓘ로(`점수나 순위가 아니에요`는 늘 보임), 값·기간·사유 위치를 화면별로 적음(4-1 사유는 옆 표 `근거` 칸, `axisMarks`), 후보 비교 표는 펼침·4-1 표와 툴팁은 뺌, 범례 위치와 첫 강조. §6: C5 관심 시작 기대값 문장, 명절 줄 `data-*`, 4-1 대사는 컴포넌트 기준. 값과 개수 기대값은 그대로 |
