// 12/31 혜인: 리포트 초안 단계를 화면에서 없애요. be는 리포트(`mode: "report"`)에 완성된 초안을 부모로 요구해서(API_SPEC 0.7
// §3.4) 초안은 그대로 만들되, 답을 찾은 초안이 끝나면 fe가 '리포트 생성하기'를 대신 눌러 리포트로 바로 넘어가요.
// 답을 못 찾은 초안(자료 부족 등)은 리포트를 만들 수 없어서 지금처럼 이유를 보여 줘요.
import { apiGet, apiPost } from '../../services/api/client';
import type { ReportListResponse, ResearchData, ResearchRequest, ResearchStartResponse } from '../../services/api/researchTypes';

/** True when this record is a finished draft a report can be made from. */
export const autoReportable = (d: Pick<ResearchData, 'mode' | 'state' | 'result'>): boolean =>
  d.mode === 'draft' && d.state === 'completed' && d.result?.outcome === 'answered' && !!d.result.outline;

const KEY = (draftId: string) => `fa.autoReport.${draftId}`;
// 한 초안에 리포트를 두 번 만들지 않게: 같은 화면이 두 번 그려지거나(StrictMode) 다시 들어와도 같은 약속을 써요.
const pending = new Map<string, Promise<string>>();

type Get = (path: string) => Promise<unknown>;
type Post = (path: string, body: unknown) => Promise<unknown>;

/** The report made from this draft: one this browser started, one already in GET /v1/reports, or a new one. */
export function reportFor(draftId: string, get: Get = apiGet, post: Post = apiPost): Promise<string> {
  let saved: string | null = null;
  try {
    saved = sessionStorage.getItem(KEY(draftId));
  } catch {
    saved = null;
  }
  if (saved) return Promise.resolve(saved);
  const running = pending.get(draftId);
  if (running) return running;
  const p = (async () => {
    const list = (await get('/reports?limit=100')) as ReportListResponse;
    // 실패한 리포트(AI 시간 초과 등)는 건너뛰고 새로 만들어요 (1/2).
    const made = list.data.items.find((r) => r.mode === 'report' && r.parent_research_id === draftId && r.state !== 'failed');
    const id = made
      ? made.research_id
      : ((await post('/research', { mode: 'report', parent_research_id: draftId } satisfies ResearchRequest)) as ResearchStartResponse).data
          .research_id;
    try {
      sessionStorage.setItem(KEY(draftId), id);
    } catch {
      /* private mode: the list check above still finds it next time */
    }
    return id;
  })();
  pending.set(draftId, p);
  p.catch(() => pending.delete(draftId));
  return p;
}

/** 실패한 리포트의 '다시 만들기' (1/2): 기억해 둔 주소를 지우고 같은 초안에서 리포트를 새로 만들어요. */
export async function retryReport(draftId: string, post: Post = apiPost): Promise<string> {
  try {
    sessionStorage.removeItem(KEY(draftId));
  } catch {
    /* ignore */
  }
  pending.delete(draftId);
  const id = ((await post('/research', { mode: 'report', parent_research_id: draftId } satisfies ResearchRequest)) as ResearchStartResponse).data.research_id;
  try {
    sessionStorage.setItem(KEY(draftId), id);
  } catch {
    /* ignore */
  }
  return id;
}
