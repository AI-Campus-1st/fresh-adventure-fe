// The MD's assumptions for one item, and the server's calculation for them (POST /v1/simulations).
// The draft stays in this browser (localStorage) per item, as in prototype-v2; nothing is saved on the server.
// Inputs are only what the MD types: nothing is filled from market prices (CLAUDE.md, PTS §11.2). The four costs
// start from the team's starting values (BUSINESS_ANALYTICS v0.19 §5.1), which the screen fills and marks; the server
// never fills them.
import { useEffect, useState } from 'react';
import { ApiError, apiPost } from '../../services/api/client';
import {
  ASSUMPTION_NAMES,
  OWN_ESTIMATE,
  type AssumptionName,
  type Assumptions,
  type AssumptionsWithTarget,
  type CostName,
  type Simulation,
  type SimulationBody,
} from '../../services/api/simulationTypes';
import { costStart } from './labels';

export interface DraftInput {
  /** Digits as typed, without commas; may hold other text, which the server rejects with a reason. */
  value: string;
  /** Source text as shown in the select (for example 공급사 견적, 내 추정); '' until the MD picks one. */
  source: string;
  /** YYYY-MM-DD or ''. */
  checkedOn: string;
  /** The value is still the screen's starting value (cleared when the MD types): costs (BUSINESS_ANALYTICS v0.19), and
   *  판매가 from the KAMIS 대형마트 price of the 시세 참고 month (1/1 혜인, 12/31 팀 대면 동의). */
  start?: boolean;
}

export type Draft = Record<AssumptionName, DraftInput>;

// Prices and fixed cost start with no source ("출처 선택"), so a guessed value is not kept as a surveyed one (fe #59,
// 이선진). 예상 판매량 starts as 내 추정, the safe side (P1).
const DEFAULT_SOURCE: Record<AssumptionName, string> = {
  selling_price: '',
  purchase_price: '',
  quantity: '내 추정',
  fixed_cost: '',
  // Costs carry no source on screen (§5.1: recorded, not used by P1 or P7).
  commission_pct: '',
  shipping_cost: '',
  packaging_cost: '',
  units_per_box: '',
};

const COSTS: readonly CostName[] = ['commission_pct', 'shipping_cost', 'packaging_cost', 'units_per_box'];
const isCost = (k: AssumptionName): k is CostName => (COSTS as readonly string[]).includes(k);

const emptyDraft = (itemId: string | null): Draft =>
  Object.fromEntries(
    ASSUMPTION_NAMES.map((k) => [
      k,
      isCost(k)
        ? { value: costStart(k, itemId), source: '', checkedOn: '', start: true }
        : { value: '', source: DEFAULT_SOURCE[k], checkedOn: '' },
    ]),
  ) as Draft;

const storeKey = (itemId: string) => `fa.review.draft.${itemId}`;
const promoKey = (itemId: string) => `fa.review.promo.${itemId}`;
const targetKey = (itemId: string) => `fa.review.target.${itemId}`;

/**
 * 행사가 (DESIGN §14.5 `행사가` row, 12/29 혜인 결정): an optional price the MD types in won, kept beside the draft. It is
 * not one of the server's inputs: picking 행사가 above the result sends it in place of 판매가, so every result is the
 * server's for that price (fe computes nothing, no discount %). Source and checked date stay those of 판매가.
 */
export type PriceBasis = 'regular' | 'promo';

function loadText(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
const loadPromo = (itemId: string) => loadText(promoKey(itemId));
/** 목표 마진 (be #41, BUSINESS_ANALYTICS §5.2.1): a % the MD types, kept beside the draft like 행사가. */
const loadTarget = (itemId: string) => loadText(targetKey(itemId));

/**
 * A saved draft on top of today's empty one. A draft saved before the costs existed gets them with their starting
 * values. A cost the MD never changed (`start`) takes today's starting value, so a draft saved before
 * BUSINESS_ANALYTICS v0.19 does not keep 3,000원.
 */
export function restoreDraft(saved: Partial<Draft>, itemId: string): Draft {
  const base = emptyDraft(itemId);
  for (const k of ASSUMPTION_NAMES) {
    const v = saved[k];
    // 판매가·초도 물량 시작값은 ①에서만 채워져요: 버리면 ②~⑤에서 새로고침했을 때 비어서 목표 원가가 안 나와요.
    if (!v || (v.start && isCost(k))) continue;
    base[k] = { ...base[k], ...v };
  }
  return base;
}

function loadDraft(itemId: string): Draft {
  try {
    const raw = localStorage.getItem(storeKey(itemId));
    if (!raw) return emptyDraft(itemId);
    return restoreDraft(JSON.parse(raw) as Partial<Draft>, itemId);
  } catch {
    return emptyDraft(itemId);
  }
}

/**
 * Empty is null; a number becomes a number (only 수수료 may have a decimal, the server says so for the others);
 * anything else goes as text so the server can say why it is invalid.
 */
function toValue(raw: string): number | string | null {
  const s = raw.trim();
  if (s === '') return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : s;
}

export function toAssumptions(d: Draft, promo: string | null, target = ''): AssumptionsWithTarget {
  const a = Object.fromEntries(
    ASSUMPTION_NAMES.map((k) => [
      k,
      {
        value: toValue(k === 'selling_price' && promo !== null ? promo : d[k].value),
        source: d[k].source === '내 추정' ? OWN_ESTIMATE : d[k].source || null,
        checked_on: d[k].checkedOn || null,
      },
    ]),
  ) as Assumptions;
  // Empty sends nothing, so the answer is the same as before the target margin existed (be #41).
  return target.trim() === '' ? a : { ...a, target_margin_pct: toValue(target) };
}

export type SimState =
  | { state: 'idle' }
  | { state: 'ok'; data: Simulation; notes: string[] }
  /** 422: one message per input the server rejected (BUSINESS_ANALYTICS §5.1). */
  | { state: 'invalid'; fields: Partial<Record<AssumptionName, string>>; promo?: string; target?: string }
  | { state: 'error'; message: string };

const WAIT_MS = 300; // typing pause before asking the server

export function useSimulation(itemId: string | null) {
  const [draft, setDraft] = useState<Draft>(() => (itemId ? loadDraft(itemId) : emptyDraft(null)));
  const [draftFor, setDraftFor] = useState(itemId);
  // The answer is kept with the request it answers (fe #94·#89 리뷰, 민지): after 정가/행사가 or an input changes, `result` is
  // 'idle' until the new answer comes, so a 행사가 label never sits beside the 정가 numbers.
  const [got, setGot] = useState<{ key: string; res: SimState } | null>(null);
  // Last good answer for this item: keeps the base unit and the reference lines while an input is being fixed.
  const [last, setLast] = useState<Simulation | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [promo, setPromo] = useState(() => (itemId ? loadPromo(itemId) : ''));
  const [target, setTarget] = useState(() => (itemId ? loadTarget(itemId) : ''));
  const [basis, setBasis] = useState<PriceBasis>('regular');
  // 행사가 only counts while there is one; emptying it goes back to 정가.
  const shown: PriceBasis = basis === 'promo' && promo.trim() !== '' ? 'promo' : 'regular';
  const reqKey = JSON.stringify([itemId, draft, promo, shown, target, retry]);
  const result: SimState = got?.key === reqKey ? got.res : { state: 'idle' };

  // Another item: load its own draft (adjusting state during render, as React recommends over an effect).
  if (draftFor !== itemId) {
    setDraftFor(itemId);
    setDraft(itemId ? loadDraft(itemId) : emptyDraft(null));
    setPromo(itemId ? loadPromo(itemId) : '');
    setTarget(itemId ? loadTarget(itemId) : '');
    setBasis('regular');
    setGot(null);
    setLast(null);
  }

  useEffect(() => {
    if (!itemId) return;
    try {
      localStorage.setItem(storeKey(itemId), JSON.stringify(draft));
      localStorage.setItem(promoKey(itemId), promo);
      localStorage.setItem(targetKey(itemId), target);
    } catch {
      // Storage full or blocked: the draft just is not kept.
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      setBusy(true);
      apiPost<SimulationBody>('/simulations', { item_id: itemId, assumptions: toAssumptions(draft, shown === 'promo' ? promo : null, target) }, { signal: ctrl.signal })
        .then((body) => {
          setGot({ key: reqKey, res: { state: 'ok', data: body.data, notes: body.meta.notes } });
          setLast(body.data);
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          if (e instanceof ApiError && e.status === 422 && e.code === 'validation_error') {
            const fields: Partial<Record<AssumptionName, string>> = {};
            for (const f of e.fields) {
              // loc ends with the input name, or with `value`/`checked_on` under it.
              const name = f.loc.find((x): x is AssumptionName => typeof x === 'string' && (ASSUMPTION_NAMES as readonly string[]).includes(x));
              if (name && !fields[name]) fields[name] = f.msg;
            }
            // 목표 마진 is not one of the assumption inputs; its message goes under its own input.
            const targetMsg = e.fields.find((f) => f.loc.includes('target_margin_pct'))?.msg;
            // On 행사가 the server's 판매가 message belongs to the 행사가 input.
            let promoMsg: string | undefined;
            if (shown === 'promo' && fields.selling_price) {
              promoMsg = fields.selling_price;
              delete fields.selling_price;
            }
            // A 422 on something other than the inputs (for example the item ID) is shown as an error.
            if (Object.keys(fields).length || promoMsg || targetMsg)
              return setGot({ key: reqKey, res: { state: 'invalid', fields, promo: promoMsg, target: targetMsg } });
          }
          setGot({ key: reqKey, res: { state: 'error', message: e instanceof Error ? e.message : String(e) } });
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setBusy(false);
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
    // reqKey covers itemId, draft, retry, promo, shown and target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey]);

  // Typing in a cost makes it the MD's own value: its 시작값 mark goes away (§5.7 screen text).
  // 판매가 시작값도 같아요. 화면이 시작값을 넣을 때는 `start: true`를 같이 줘요.
  const update = (k: AssumptionName, patch: Partial<DraftInput>) =>
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch, ...(patch.value !== undefined && patch.start === undefined ? { start: false } : {}) } }));

  return {
    draft,
    update,
    promo,
    setPromo,
    target,
    setTarget,
    basis: shown,
    setBasis,
    result,
    last,
    busy,
    retry: () => setRetry((n) => n + 1),
  };
}
