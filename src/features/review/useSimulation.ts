// The MD's assumptions for one item, and the server's calculation for them (POST /v1/simulations).
// The draft stays in this browser (localStorage) per item, as in prototype-v2; nothing is saved on the server.
// Inputs are only what the MD types: nothing is filled from market prices (CLAUDE.md, PTS §11.2).
import { useEffect, useState } from 'react';
import { ApiError, apiPost } from '../../services/api/client';
import {
  INPUT_NAMES,
  OWN_ESTIMATE,
  type Assumptions,
  type InputName,
  type Simulation,
  type SimulationBody,
} from '../../services/api/simulationTypes';

export interface DraftInput {
  /** Digits as typed, without commas; may hold other text, which the server rejects with a reason. */
  value: string;
  /** Source text as shown in the select (for example 공급사 견적, 내 추정). */
  source: string;
  /** YYYY-MM-DD or ''. */
  checkedOn: string;
}

export type Draft = Record<InputName, DraftInput>;

const DEFAULT_SOURCE: Record<InputName, string> = {
  selling_price: '경쟁몰 조사',
  purchase_price: '공급사 견적',
  quantity: '내 추정',
  fixed_cost: '견적',
};

const emptyDraft = (): Draft =>
  Object.fromEntries(INPUT_NAMES.map((k) => [k, { value: '', source: DEFAULT_SOURCE[k], checkedOn: '' }])) as Draft;

const storeKey = (itemId: string) => `fa.review.draft.${itemId}`;

function loadDraft(itemId: string): Draft {
  try {
    const raw = localStorage.getItem(storeKey(itemId));
    if (!raw) return emptyDraft();
    const saved = JSON.parse(raw) as Partial<Draft>;
    const base = emptyDraft();
    for (const k of INPUT_NAMES) if (saved[k]) base[k] = { ...base[k], ...saved[k] };
    return base;
  } catch {
    return emptyDraft();
  }
}

/** Empty is null; digits become a number; anything else goes as text so the server can say why it is invalid. */
function toValue(raw: string): number | string | null {
  const s = raw.trim();
  if (s === '') return null;
  return /^\d+$/.test(s) ? Number(s) : s;
}

function toAssumptions(d: Draft): Assumptions {
  return Object.fromEntries(
    INPUT_NAMES.map((k) => [
      k,
      {
        value: toValue(d[k].value),
        source: d[k].source === '내 추정' ? OWN_ESTIMATE : d[k].source || null,
        checked_on: d[k].checkedOn || null,
      },
    ]),
  ) as Assumptions;
}

export type SimState =
  | { state: 'idle' }
  | { state: 'ok'; data: Simulation; notes: string[] }
  /** 422: one message per input the server rejected (BUSINESS_ANALYTICS §5.1). */
  | { state: 'invalid'; fields: Partial<Record<InputName, string>> }
  | { state: 'error'; message: string };

const WAIT_MS = 300; // typing pause before asking the server

export function useSimulation(itemId: string | null) {
  const [draft, setDraft] = useState<Draft>(() => (itemId ? loadDraft(itemId) : emptyDraft()));
  const [draftFor, setDraftFor] = useState(itemId);
  const [result, setResult] = useState<SimState>({ state: 'idle' });
  // Last good answer for this item: keeps the base unit and the reference lines while an input is being fixed.
  const [last, setLast] = useState<Simulation | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  // Another item: load its own draft (adjusting state during render, as React recommends over an effect).
  if (draftFor !== itemId) {
    setDraftFor(itemId);
    setDraft(itemId ? loadDraft(itemId) : emptyDraft());
    setResult({ state: 'idle' });
    setLast(null);
  }

  useEffect(() => {
    if (!itemId) return;
    try {
      localStorage.setItem(storeKey(itemId), JSON.stringify(draft));
    } catch {
      // Storage full or blocked: the draft just is not kept.
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      setBusy(true);
      apiPost<SimulationBody>('/simulations', { item_id: itemId, assumptions: toAssumptions(draft) }, { signal: ctrl.signal })
        .then((body) => {
          setResult({ state: 'ok', data: body.data, notes: body.meta.notes });
          setLast(body.data);
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          if (e instanceof ApiError && e.status === 422 && e.code === 'validation_error') {
            const fields: Partial<Record<InputName, string>> = {};
            for (const f of e.fields) {
              const name = f.loc[f.loc.length - 1];
              if (typeof name === 'string' && (INPUT_NAMES as readonly string[]).includes(name)) fields[name as InputName] = f.msg;
            }
            // A 422 on something other than the four inputs (for example the item ID) is shown as an error.
            if (Object.keys(fields).length) return setResult({ state: 'invalid', fields });
          }
          setResult({ state: 'error', message: e instanceof Error ? e.message : String(e) });
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setBusy(false);
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [itemId, draft, retry]);

  const update = (k: InputName, patch: Partial<DraftInput>) => setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch } }));

  return { draft, update, result, last, busy, retry: () => setRetry((n) => n + 1) };
}
