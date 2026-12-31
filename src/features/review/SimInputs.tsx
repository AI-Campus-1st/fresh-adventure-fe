// 왼쪽 패널 (fe #61 이선진 시안, 12/21 혜인 확정): 내 가격과 수량 (판매가·매입가·예상 판매량) → 비용 (수수료·한 상자 양·
// 배송비·포장비, 시작값) → 고정비 (선택) → 확인할 점. P·C·Q·F keep their source and checked date folded below; the
// costs carry none on screen (BUSINESS_ANALYTICS v0.14 §5.1: not used by P1 or P7).
// Reference prices sit under their input as text only; they never fill an input (CLAUDE.md, PTS §11.2).
import { useState, type ReactNode } from 'react';
import type { AssumptionName, CostName, InputName, Simulation } from '../../services/api/simulationTypes';
import type { Draft, DraftInput } from './useSimulation';
import {
  COST_LABEL,
  INPUT_LABEL,
  RETAIL_LABEL,
  SOURCE_OPTIONS,
  SOURCE_PICK,
  pct,
  retailMonth,
  retailNotes,
  retailPrice,
  unitWord,
  wonK,
} from './labels';

/** Commas in whole numbers only; a decimal (수수료) or text stays as typed. */
const comma = (s: string) => (/^\d+$/.test(s) ? Number(s).toLocaleString('ko-KR') : s);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * DESIGN §14.5 `값이 없을 때` wording for a rejected input. The server message (BUSINESS_ANALYTICS §5.1) says which
 * rule failed: a checked date in the future, or a value out of range.
 */
export function errorText(k: AssumptionName, serverMsg: string): string {
  if (serverMsg.includes('확인 날짜')) return '확인 날짜는 오늘까지만 넣을 수 있어요.';
  if (k === 'commission_pct') return '0 이상 100 미만, 소수 첫째 자리까지 넣어 주세요.';
  return k === 'fixed_cost' || k === 'shipping_cost' || k === 'packaging_cost'
    ? '0 이상의 정수를 넣어 주세요.'
    : '1 이상의 정수를 넣어 주세요.';
}

interface Props {
  draft: Draft;
  onChange: (k: AssumptionName, patch: Partial<DraftInput>) => void;
  /** Last calculation, for the reference lines and the base unit; null before the first answer. */
  sim: Simulation | null;
  /** false while `sim` is an earlier answer (an input is being fixed): its input-to-K difference no longer applies. */
  current: boolean;
  /** Server messages for rejected inputs (422). */
  errors: Partial<Record<AssumptionName, string>>;
  /** §5.7 `market_price` sentence for the KAMIS line, when the server sends it. */
  marketNote: string | null;
  picker?: ReactNode;
  /** 12/31 혜인: ① 목표 원가 입력처럼 칸만 — 칸 아래 참고·출처·설명 줄을 빼요 (경고·오류는 남김). */
  compact?: boolean;
  points: ReactNode;
  /** 행사가 as typed (optional, DESIGN §14.5 `행사가`); with no setter the input is not shown. */
  promo?: string;
  onPromo?: (value: string) => void;
  /** Server message for 판매가 while 행사가 was sent in its place. */
  promoErr?: string;
  /** 목표 마진 % as typed (optional, be #41); with no setter the input is not shown. */
  target?: string;
  onTarget?: (value: string) => void;
  targetErr?: string;
  /** false on ① 목표 원가: no quote yet, so 매입가 is not asked (기획안 v5.6 §4.7 "매입가는 비워 두어도 된다"). */
  purchase?: boolean;
}

export function SimInputs({ draft, onChange, sim, current, errors, marketNote, picker, points, promo = '', onPromo, promoErr, target = '', onTarget, targetErr, purchase = true, compact = false }: Props) {
  // No answer yet (e.g. the very first one was rejected): the unit is unknown, so no kg guess (fe #59, 수박 = 개).
  const u = sim ? unitWord(sim.base_unit) : null;
  const unitText = (k: InputName) => (k === 'quantity' ? (u ?? '') : k === 'fixed_cost' || !u ? '원' : `원/${u}`);
  const box = draft.units_per_box;
  const field = (k: InputName, extra?: ReactNode) => (
    <InputField
      k={k}
      d={draft[k]}
      unit={unitText(k)}
      err={errors[k]}
      onChange={(p) => onChange(k, p)}
      extra={compact ? undefined : extra}
      compact={compact}
    />
  );

  // 12/31 혜인: ① 목표 원가 입력과 같은 짜임 — 판매가·매입가·물량·목표 마진만 늘 보이고, 비용은 한 줄 요약 + [바꾸기],
  // 행사가는 '행사 계획 (선택)' 안에. 고정비는 비용 안으로.
  const costErr = !!(errors.commission_pct || errors.units_per_box || errors.shipping_cost || errors.packaging_cost || errors.fixed_cost);
  const [costOpenRaw, setCostOpen] = useState(false);
  const costOpen = costOpenRaw || costErr;
  if (compact) {
    const fixed = draft.fixed_cost.value;
    return (
      <section className="sim-in sim-in--compact" aria-label="내 가정">
        {picker && <div className="sim-pick-row">{picker}</div>}
        {field('selling_price')}
        {purchase && field('purchase_price')}
        {field('quantity')}
        {onTarget && <TargetField value={target} err={targetErr} onChange={onTarget} compact />}
        <div className="ts-cost">
          <span>
            <b>비용</b> 수수료 {draft.commission_pct.value || '-'}% · 배송·포장 {comma(draft.shipping_cost.value || '-')}원 + {comma(draft.packaging_cost.value || '-')}원 / 상자(
            {box.value || '-'}
            {u ?? ''}
            {box.start && <span className="cost-start"> · 시작값</span>}){fixed && fixed !== '0' ? ` · 고정비 ${comma(fixed)}원` : ''}
          </span>
          <button type="button" className="as-link" aria-expanded={costOpen} onClick={() => setCostOpen((v) => !v)}>
            {costOpen ? '닫기' : '바꾸기'}
          </button>
        </div>
        {costOpen && (
          <div className="sim-grp sim-grp--costedit">
            <div className="sim-costs">
              <CostField k="commission_pct" d={draft.commission_pct} unit="%" err={errors.commission_pct} onChange={onChange} decimal />
              <CostField k="units_per_box" d={box} unit={u ?? ''} err={errors.units_per_box} onChange={onChange} warn={!!box.start} />
              <CostField k="shipping_cost" d={draft.shipping_cost} unit="원/건" err={errors.shipping_cost} onChange={onChange} />
              <CostField k="packaging_cost" d={draft.packaging_cost} unit="원/건" err={errors.packaging_cost} onChange={onChange} />
            </div>
            {box.value.trim() === '' ? (
              <p className="sim-warn">배송비·포장비 미반영</p>
            ) : (
              box.start && <p className="sim-warn">상자 크기에 따라 배송·포장비가 크게 달라져요. 실제 상자 양으로 바꿔 주세요.</p>
            )}
            {field('fixed_cost')}
          </div>
        )}
        {onPromo && (
          <details className="ts-promo" open={!!promo || !!promoErr}>
            <summary>행사 계획 (선택)</summary>
            <PromoField value={promo} unit={unitText('selling_price')} err={promoErr} onChange={onPromo} compact />
          </details>
        )}
        {points}
      </section>
    );
  }

  return (
    <section className="sim-in" aria-label="내 가정">
      {picker && <div className="sim-pick-row">{picker}</div>}

      <div className="sim-grp">
        <h2>내 가격과 수량</h2>
        {field('selling_price', <RetailLine sim={sim} />)}
        {onPromo && <PromoField value={promo} unit={unitText('selling_price')} err={promoErr} onChange={onPromo} compact={compact} />}
        {purchase && field('purchase_price', <KamisLine sim={sim} unit={u ?? ''} note={marketNote} showDiff={current} />)}
        {field('quantity')}
        {onTarget && <TargetField value={target} err={targetErr} onChange={onTarget} compact={compact} />}
      </div>

      <div className="sim-grp sim-grp--cost">
        <h2>비용</h2>
        {!compact && <p className="sim-grp__sub">시작값이에요. 우리 회사 값으로 바꿔요.</p>}
        <div className="sim-costs">
          <CostField k="commission_pct" d={draft.commission_pct} unit="%" err={errors.commission_pct} onChange={onChange} decimal />
          <CostField k="units_per_box" d={box} unit={u ?? ''} err={errors.units_per_box} onChange={onChange} warn={!!box.start} />
          <CostField k="shipping_cost" d={draft.shipping_cost} unit="원/건" err={errors.shipping_cost} onChange={onChange} />
          <CostField k="packaging_cost" d={draft.packaging_cost} unit="원/건" err={errors.packaging_cost} onChange={onChange} />
        </div>
        {box.value.trim() === '' ? (
          <p className="sim-warn">배송비·포장비 미반영</p>
        ) : (
          box.start && <p className="sim-warn">상자 크기에 따라 배송·포장비가 크게 달라져요. 실제 상자 양으로 바꿔 주세요.</p>
        )}
        {!compact && draft.shipping_cost.start && <p className="sim-grp__note">우체국 창구 요금이라 회사 계약 요금보다 비쌀 수 있어요.</p>}
        {!compact && <p className="sim-grp__note">수수료 평균에는 물류비가 일부 들어 있어 배송비와 겹칠 수 있어요.</p>}
      </div>

      <div className="sim-grp">{field('fixed_cost')}</div>
      {points}
    </section>
  );
}

function InputField({
  k,
  d,
  unit,
  err,
  onChange,
  extra,
  compact = false,
}: {
  k: InputName;
  compact?: boolean;
  d: DraftInput;
  unit: string;
  err: string | undefined;
  onChange: (patch: Partial<DraftInput>) => void;
  extra?: ReactNode;
}) {
  return (
    <div className={`sim-f${err ? ' err' : ''}`}>
      <label htmlFor={`in-${k}`}>
        {INPUT_LABEL[k]}
        {k === 'fixed_cost' && <i>선택</i>}
      </label>
      <div className="sim-box">
        <input
          id={`in-${k}`}
          inputMode="numeric"
          autoComplete="off"
          value={comma(d.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `m-${k}` : undefined}
          onChange={(e) => onChange({ value: e.target.value.replace(/[,\s]/g, '') })}
        />
        <span>{unit}</span>
      </div>
      {err && (
        <p className="sim-msg" id={`m-${k}`}>
          {errorText(k, err)}
        </p>
      )}
      {extra}
      {!compact && (
      <details className="sim-meta">
        <summary>
          {d.source || SOURCE_PICK} · {d.checkedOn ? `${d.checkedOn.slice(5).replace('-', '.')} 확인` : '확인 날짜 없음'}
        </summary>
        <div className="sim-srcrow">
          <select aria-label={`${INPUT_LABEL[k]} 출처`} value={d.source} onChange={(e) => onChange({ source: e.target.value })}>
            <option value="" disabled>
              {SOURCE_PICK}
            </option>
            {SOURCE_OPTIONS[k].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label={`${INPUT_LABEL[k]} 확인 날짜`}
            max={today()}
            value={d.checkedOn}
            onChange={(e) => onChange({ checkedOn: e.target.value })}
          />
        </div>
      </details>
      )}
    </div>
  );
}

/**
 * 행사가 (선택) under 판매가: won as typed, no source of its own (it goes in place of 판매가 with 판매가's source). Only a
 * price is taken, not a discount %, so the screen never multiplies (CLAUDE.md). Picking it is above the result.
 */
function PromoField({ value, unit, err, onChange, compact = false }: { value: string; unit: string; err: string | undefined; onChange: (v: string) => void; compact?: boolean }) {
  return (
    <div className={`sim-f sim-f--promo${err ? ' err' : ''}`}>
      <label htmlFor="in-promo">
        행사가<i>선택</i>
      </label>
      <div className="sim-box">
        <input
          id="in-promo"
          inputMode="numeric"
          autoComplete="off"
          value={comma(value)}
          aria-invalid={!!err}
          aria-describedby={err ? 'm-promo' : compact ? undefined : 'h-promo'}
          onChange={(e) => onChange(e.target.value.replace(/[,\s]/g, ''))}
        />
        <span>{unit}</span>
      </div>
      {err ? (
        <p className="sim-msg" id="m-promo">
          {errorText('selling_price', err)}
        </p>
      ) : compact ? null : (
        <p className="sim-ref sim-ref--wait" id="h-promo">
          넣으면 결과 위에서 정가와 행사가를 바꿔 볼 수 있어요.
        </p>
      )}
    </div>
  );
}

/**
 * 목표 마진 (선택) (be #41, BUSINESS_ANALYTICS §5.2.1): a goal the MD sets, so no source or date and the screen never fills
 * it. With it the server gives 목표 원가, the highest purchase price for that margin, even before 매입가 is entered.
 */
function TargetField({ value, err, onChange, compact = false }: { value: string; err: string | undefined; onChange: (v: string) => void; compact?: boolean }) {
  return (
    <div className={`sim-f sim-f--target${err ? ' err' : ''}`}>
      <label htmlFor="in-target">
        목표 마진<i>선택</i>
      </label>
      <div className="sim-box">
        <input
          id="in-target"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={!!err}
          aria-describedby={err ? 'm-target' : compact ? undefined : 'h-target'}
          onChange={(e) => onChange(e.target.value.replace(/[%\s]/g, ''))}
        />
        <span>%</span>
      </div>
      {err ? (
        <p className="sim-msg" id="m-target">
          0 이상 100 미만, 소수 첫째 자리까지 넣어 주세요.
        </p>
      ) : compact ? null : (
        <p className="sim-ref sim-ref--wait" id="h-target">
          판매가에서 모든 비용을 빼고 남길 비율이에요. 넣으면 살 수 있는 최고 매입가를 보여 줘요.
        </p>
      )}
    </div>
  );
}

/** One of the four costs: smaller box, no source; 한 상자 양 shows ⚠ 시작값 until the MD changes it (§5.7). */
function CostField({
  k,
  d,
  unit,
  err,
  onChange,
  decimal,
  warn,
}: {
  k: CostName;
  d: DraftInput;
  unit: string;
  err: string | undefined;
  onChange: (k: CostName, patch: Partial<DraftInput>) => void;
  decimal?: boolean;
  warn?: boolean;
}) {
  return (
    <div className={`sim-f sim-f--cost${err ? ' err' : ''}${warn ? ' warn' : ''}`}>
      <label htmlFor={`in-${k}`}>
        {COST_LABEL[k]}
        {warn && <span className="sim-start">⚠ 시작값</span>}
      </label>
      <div className="sim-box">
        <input
          id={`in-${k}`}
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={comma(d.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `m-${k}` : undefined}
          onChange={(e) => onChange(k, { value: e.target.value.replace(/[,\s]/g, '') })}
        />
        <span>{unit}</span>
      </div>
      {err && (
        <p className="sim-msg" id={`m-${k}`}>
          {errorText(k, err)}
        </p>
      )}
    </div>
  );
}

/** KAMIS 도매가 K under 매입가 (§5.5): value, month, and how far the input is from it, all from the server. */
function KamisLine({ sim, unit, note, showDiff }: { sim: Simulation | null; unit: string; note: string | null; showDiff: boolean }) {
  if (!sim) return null;
  const k = sim.kamis_reference_price;
  if (k === null) return <p className="sim-ref">KAMIS 도매가 -</p>;
  const d = sim.kamis_diff_pct;
  const diff = d === null || !showDiff ? '' : d === 0 ? ', 입력값과 같음' : `, 입력값이 ${pct(Math.abs(d))} ${d < 0 ? '낮음' : '높음'}`;
  return (
    <p className="sim-ref">
      KAMIS 도매가 {wonK(k)}/{unit} ({sim.kamis_reference_ym}){diff}
      {note && <span className="sim-ref__note"> · {note}</span>}
    </p>
  );
}

/**
 * 판매가 참고값 under 판매가 (BUSINESS_ANALYTICS v0.13 §5.5.1, wording §5.7, DESIGN §14.5). A reference only: it
 * never fills 판매가. Until be serves the fields (API_SPEC §3.1, 김한승) the line says 준비 중; null means "-". The price
 * per kg from the MD's weight (v0.15) is shown when the server sends it; the weight input comes with that be field,
 * because be rejects unknown inputs until then.
 */
function RetailLine({ sim }: { sim: Simulation | null }) {
  if (!sim) return null;
  if (!('kamis_retail_reference_price' in sim)) return <p className="sim-ref sim-ref--wait">{RETAIL_LABEL} · 준비 중</p>;
  const p = sim.kamis_retail_reference_price;
  if (p === null || p === undefined) return <p className="sim-ref">{RETAIL_LABEL} -</p>;
  const perKg = sim.kamis_retail_reference_price_per_kg ?? null;
  const notes = retailNotes(sim.item_name_ko, perKg !== null);
  return (
    <p className="sim-ref">
      {RETAIL_LABEL} ({retailMonth(sim.kamis_retail_reference_ym)}) {retailPrice(p, sim.kamis_retail_reference_unit, sim.base_unit)}
      {perKg !== null && ` · ${wonK(perKg)}/kg`}
      {notes.map((n) => (
        <span className="sim-ref__note" key={n}>
          {' '}
          · {n}
        </span>
      ))}
    </p>
  );
}
