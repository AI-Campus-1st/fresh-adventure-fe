// 도입 검토 기록 pieces (DESIGN v0.7.16 §14.5 저장, §14.6 목록·한 건 보기). PREVIEW: records come from reviewStore.
import { useState } from 'react';
import { toHash } from '../../app/router';
import { REVIEW_STATUSES, type ReviewRecord, type ReviewStatus } from '../../services/api/reviewTypes';
import {
  ASSUMPTION_NAMES,
  OWN_ESTIMATE,
  type AssumptionName,
  type Assumptions,
  type Simulation,
} from '../../services/api/simulationTypes';
import { COST_LABEL, INPUT_LABEL, num, pct, unitWord } from './labels';
import { saveReview } from './reviewStore';

const STATUS_CLASS: Record<ReviewStatus, string> = { 초안: 'draft', '검토 중': 'doing', 보류: 'hold', '결재 요청': 'ask' };

export function StatusChip({ status }: { status: ReviewStatus }) {
  return <span className={`rv-st rv-st--${STATUS_CLASS[status]}`}>{status}</span>;
}

/** `마진율 4.2% · 손익분기 판매율 86.5% · 확인할 점 2개`, from the saved result. */
export function summaryLine(sim: Simulation): string {
  const m = sim.net_margin_pct === null ? '마진율 -' : `마진율 ${pct(sim.net_margin_pct)}`;
  const b = sim.break_even_rate_pct === null ? '회수할 수 없어요' : `손익분기 판매율 ${pct(sim.break_even_rate_pct)}`;
  return `${m} · ${b} · 확인할 점 ${sim.review_points.length}개`;
}

export const savedAt = (iso: string): string => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const label = (k: AssumptionName): string => (k in INPUT_LABEL ? INPUT_LABEL[k as keyof typeof INPUT_LABEL] : COST_LABEL[k as keyof typeof COST_LABEL]);

function unitOf(k: AssumptionName, base: Simulation['base_unit']): string {
  const u = unitWord(base);
  if (k === 'quantity' || k === 'units_per_box') return u;
  if (k === 'commission_pct') return '%';
  if (k === 'selling_price' || k === 'purchase_price') return `원/${u}`;
  return '원';
}

/** Left panel of the read-only record: the saved values as text, source and date unfolded (§14.6). */
export function SavedInputs({ assumptions, base }: { assumptions: Assumptions; base: Simulation['base_unit'] }) {
  return (
    <section className="sim-in rv-saved-in" aria-label="저장한 입력값">
      <h2 className="rv-saved-in__title">저장한 입력값</h2>
      <dl>
        {ASSUMPTION_NAMES.map((k) => {
          const a = assumptions[k];
          if (!a) return null;
          const v = a.value === null || a.value === '' ? '미반영' : typeof a.value === 'number' ? `${num(a.value)}${unitOf(k, base)}` : String(a.value);
          const meta = [a.source === OWN_ESTIMATE ? '내 추정' : a.source, a.checked_on ? `확인 ${a.checked_on}` : null].filter(Boolean).join(' · ');
          return (
            <div key={k} className="rv-saved-in__row">
              <dt>{label(k)}</dt>
              <dd>
                <b>{v}</b>
                {meta && <span className="small muted">{meta}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** Put a saved record's inputs into the 도입 검토 draft and say so on that screen (`이 값으로 다시 검토 ›`). */
export function loadIntoReview(rec: ReviewRecord) {
  const draft = Object.fromEntries(
    ASSUMPTION_NAMES.map((k) => {
      const a = rec.assumptions[k];
      return [k, { value: a?.value == null ? '' : String(a.value), source: a?.source === OWN_ESTIMATE ? '내 추정' : (a?.source ?? ''), checkedOn: a?.checked_on ?? '', start: false }];
    }),
  );
  localStorage.setItem(`fa.review.draft.${rec.item_id}`, JSON.stringify(draft));
  sessionStorage.setItem('fa.review.loaded', JSON.stringify({ item: rec.item_id, version: rec.version }));
  window.location.hash = toHash('review', rec.item_id);
}

/** 검토 기록 저장 (prototype-v2 `rv-save` 창): MD 의견 + 상태; 결재 요청 needs an opinion. */
export function SaveReviewModal({
  itemId,
  assumptions,
  version,
  onClose,
  onSaved,
}: {
  itemId: string;
  assumptions: Assumptions;
  version: number;
  onClose: () => void;
  onSaved: (rec: ReviewRecord) => void;
}) {
  const [opinion, setOpinion] = useState('');
  const [status, setStatus] = useState<ReviewStatus>('초안');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = () => {
    if (status === '결재 요청' && !opinion.trim()) return setError("'결재 요청'으로 저장하려면 MD 의견을 먼저 적어 주세요.");
    setBusy(true);
    setError(null);
    saveReview(itemId, assumptions, opinion, status)
      .then(onSaved)
      .catch((e: unknown) => setError(e instanceof Error && e.message.startsWith("'결재") ? e.message : '저장하지 못했어요.'))
      .finally(() => setBusy(false));
  };
  return (
    <div className="rv-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rv-modal" role="dialog" aria-modal="true" aria-labelledby="rv-modal-title">
        <h2 id="rv-modal-title">검토 기록 저장</h2>
        <label className="small" htmlFor="rv-op">
          <b>MD 의견</b>
        </label>
        <textarea id="rv-op" rows={4} value={opinion} onChange={(e) => setOpinion(e.target.value)} placeholder="예: 시즌 전 소량 테스트 후 확대 검토" />
        <div className="rv-modal__row">
          <label className="small" htmlFor="rv-st">
            <b>상태</b>
          </label>
          <select id="rv-st" value={status} onChange={(e) => setStatus(e.target.value as ReviewStatus)}>
            {REVIEW_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <p className="small muted">'결재 요청'은 상태 표시일 뿐이에요. 결재 시스템과 연결되지 않아요. 결재 요청은 의견을 먼저 적어야 해요.</p>
        {error && (
          <p className="rv-modal__err" role="alert">
            {error}
          </p>
        )}
        <div className="rv-modal__actions">
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="button" className="btn primary" onClick={submit} disabled={busy}>
            기록 저장 (v{version})
          </button>
        </div>
      </div>
    </div>
  );
}
