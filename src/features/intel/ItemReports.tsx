// 1/2 혜인: '리서치 이력' — 이 품목(들)이 나온 리포트 목록. 예전엔 'API가 준비되면'이라는 개발 문구만 있었어요.
// GET /v1/reports 목록의 item_ids로 골라요(다 쓴 리포트만). 점수·순위는 만들지 않고 최근 것부터 보여 줘요.
import { toHash } from '../../app/router';
import { useApi } from '../../hooks/useApi';
import type { ReportListResponse } from '../../services/api/researchTypes';
import { useItemName } from '../ask/AskNext';

const MAX = 5;

export function ItemReports({ ids }: { ids: string[] }) {
  const name = useItemName();
  const list = useApi<ReportListResponse>('/reports?limit=100');
  if (list.state === 'loading' || list.state === 'idle') return <p className="muted small">불러오는 중…</p>;
  if (list.state !== 'ok') return <p className="muted small">리포트 목록을 불러오지 못했어요.</p>;
  const rows = list.body.data.items
    .filter((r) => r.mode === 'report' && r.state === 'completed' && r.item_ids.some((id) => ids.includes(id)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const who = ids.length === 1 ? '이 품목' : '고른 품목';
  if (!rows.length) return <p className="muted small">{who}이 나온 리포트가 아직 없어요. 아래에서 리포트를 만들면 여기에 쌓여요.</p>;
  return (
    <>
      <ul className="item-reports">
        {rows.slice(0, MAX).map((r) => (
          <li key={r.research_id}>
            <a href={toHash('report', r.research_id)}>{r.item_ids.length ? `${r.item_ids.map(name).join('·')} 리포트` : '리포트'}</a>
            <span className="muted small">
              {r.question?.trim() ? `질문 “${r.question.trim().slice(0, 40)}” · ` : ''}
              {r.created_at.slice(0, 10)}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > MAX && (
        <p className="small">
          <a href={toHash('history')}>리포트 {rows.length}개 모두 보기 ›</a>
        </p>
      )}
    </>
  );
}
