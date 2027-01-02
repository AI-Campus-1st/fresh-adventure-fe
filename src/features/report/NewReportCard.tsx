// 리포트 만들기 시작값 (1/2 혜인, 12/31 멘토 피드백 5 '최초 진입 시 주요 입력 항목에 기본값 제공').
// 기록 › 리포트에 들어오면 이번 주 브리핑 품목을 미리 골라 두고(최대 3개), 질문도 고른 품목으로 채워 둬요.
// 품목을 바꾸면 질문도 따라 바뀌고, 질문을 직접 고치면 그때부터는 그대로 둬요. 추천이 아니라 시작값이에요.
import { useState } from 'react';
import { useApi } from '../../hooks/useApi';
import type { ItemsBody } from '../../services/api/intelTypes';
import { useStartReport } from '../ask/AskNext';
import { useOpenItems } from '../ask/openItems';
import { ItemPickCard } from '../intel/ItemPickCard';

const MAX = 4;
const START = 3;

export const defaultQuestion = (names: string[]) =>
  names.length === 0 ? '' : names.length === 1 ? `${names[0]} 소싱 검토 리포트로 정리해 줘.` : `${names.join('·')} 비교해서 소싱 검토 리포트로 정리해 줘.`;

export function NewReportCard() {
  const items = useApi<ItemsBody>('/items');
  const open = useOpenItems();
  const { start, err } = useStartReport();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (items.state !== 'ok' || !open.ready) return null;
  const list = items.body.data;
  const nameOf = (id: string) => list.find((i) => i.item_id === id)?.item_name_ko ?? id;
  const ids = picked ?? open.brief.slice(0, START);
  const q = text ?? defaultQuestion(ids.map(nameOf));
  const toggle = (id: string) => setPicked(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX ? ids : [...ids, id]);
  return (
    <ItemPickCard
      items={list}
      badge="시작값"
      heading="새 리포트 만들기"
      sub={`이번 주 브리핑 품목을 미리 골라 뒀어요. 눌러서 바꿔도 돼요(최대 ${MAX}개).`}
      picked={ids}
      brief={open.brief}
      recent={open.recent}
      askExample="이번 주 뭐 볼까?"
      onPick={toggle}
    >
      <div className="nrc">
        <label className="nrc-q">
          <span>질문</span>
          <input value={q} onChange={(e) => setText(e.target.value)} placeholder="품목을 고르면 질문이 채워져요" />
        </label>
        <button
          type="button"
          className="btn primary btn-strong"
          disabled={busy || !ids.length || !q.trim()}
          onClick={() => {
            setBusy(true);
            start(q.trim(), ids);
          }}
        >
          {busy && !err ? '만드는 중…' : `${ids.length ? `${ids.map(nameOf).join('·')} ` : ''}리포트 만들기 →`}
        </button>
        {err && <p className="load-error">{err}</p>}
        {text !== null && (
          <button type="button" className="btn nrc-reset" onClick={() => setText(null)}>
            질문 처음대로
          </button>
        )}
      </div>
    </ItemPickCard>
  );
}
