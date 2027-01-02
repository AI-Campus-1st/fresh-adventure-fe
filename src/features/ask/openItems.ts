// 열리는 품목 (main #82, #202 §3 담당 결정 '제한 유지'): 최근 7일 리포트에 나온 품목 + 이번 주 브리핑 카드 품목.
// 질문으로 화면을 열 때, 상품 인텔리전스 품목 선택, 후보 비교 '+ 후보 추가'에 써요. 열리지 않은 품목은 리포트 초안을 먼저 써요.
// 12/31: 둘러보기 예시 품목과 도입 검토 기록이 있는 품목도 열린 품목으로 쳐요.
import { useBriefing } from '../briefing/useBriefing';
import { useApi } from '../../hooks/useApi';
import type { ReportListResponse } from '../../services/api/researchTypes';
import { TOUR_ITEM } from '../tour/TourBar';
import { accountPrefix } from '../auth/login';

// 12/31 혜인: 둘러보기 예시 품목(딸기)과 도입 검토 기록이 있는 품목도 열려요.
function recordItems(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '';
      const pre = accountPrefix('fa.review.records.');
      if (k.startsWith(pre)) out.push(k.slice(pre.length));
    }
  } catch {
    /* storage blocked */
  }
  return out;
}

const DAYS = 7;

export interface OpenItems {
  ready: boolean;
  isOpen: (id: string) => boolean;
  /** 1/2 품목 고르기 카드: 이번 주 브리핑 카드 품목(나온 순서). */
  brief: string[];
  /** 1/2 품목 고르기 카드: 최근 7일 리포트 품목(최근 것부터) + 도입 검토 기록 품목. 브리핑 품목은 빼요. */
  recent: string[];
}

export function useOpenItems(): OpenItems {
  const reports = useApi<ReportListResponse>('/reports?limit=50');
  const brief = useBriefing();
  const open = new Set<string>([TOUR_ITEM, ...recordItems()]);
  const briefIds: string[] = [];
  const recentIds: string[] = [];
  if (reports.state === 'ok') {
    const since = Date.now() - DAYS * 86400000;
    const rs = [...reports.body.data.items].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    for (const r of rs) if (Date.parse(r.created_at) >= since) r.item_ids.forEach((id) => (open.add(id), recentIds.push(id)));
  }
  recordItems().forEach((id) => recentIds.push(id));
  if (brief.state === 'ok') {
    const d = brief.body.data;
    for (const k of ['interest_surge', 'upcoming_season', 'growth_with_interest'] as const) d[k].items.forEach((i) => (open.add(i.item_id), briefIds.push(i.item_id)));
  }
  const uniq = (xs: string[]) => [...new Set(xs)];
  const b = uniq(briefIds);
  const ready = reports.state !== 'loading' && brief.state !== 'loading';
  // 불러오지 못하면 막지 않아요(목업).
  return { ready, isOpen: (id) => !ready || reports.state === 'error' || open.has(id), brief: b, recent: uniq(recentIds).filter((id) => !b.includes(id)) };
}
