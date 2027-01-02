// Per-candidate data for 후보 비교 (DESIGN §14.4). No comparison API yet (POST /v1/comparisons is not in the backend),
// so each chosen item's existing GET endpoints are read and laid side by side. Nothing is recalculated here.
// Results are kept per item while the page is open, so removing and re-adding a candidate does not refetch.
import { useEffect, useRef, useState } from 'react';
import type { InterestResponse, MarketResponse, PriceIndexMonthlyResponse, PriceVolatilityResponse } from '../../components/charts';
import { apiGet } from '../../services/api/client';
import type { GradeBody } from '../../services/api/gradeTypes';
import type { EvidenceBody, InterestBody, MarketBody, VolatilityBody } from '../../services/api/intelTypes';

export type Part<T> = { state: 'loading' } | { state: 'ok'; body: T } | { state: 'error'; message: string };

export interface CandidateData {
  market: Part<MarketBody & MarketResponse>;
  vol: Part<VolatilityBody & PriceVolatilityResponse>;
  interest: Part<InterestBody & InterestResponse>;
  evidence: Part<EvidenceBody>;
  index: Part<PriceIndexMonthlyResponse>;
  grade: Part<GradeBody>;
}

const PATHS: Record<keyof CandidateData, string> = {
  market: 'market',
  vol: 'price-volatility',
  interest: 'interest',
  evidence: 'evidence',
  index: 'price-index/monthly',
  grade: 'grade',
};

const loading = (): CandidateData =>
  Object.fromEntries(Object.keys(PATHS).map((k) => [k, { state: 'loading' }])) as unknown as CandidateData;

// 1/2: 리포트는 한 화면에서 이 훅을 여러 번 써요(표·막대·레이더·맨 위 한 줄). 같은 요청은 1분 동안 한 번만 보내요.
const CACHE = new Map<string, { at: number; p: Promise<unknown> }>();
function cachedGet(path: string): Promise<unknown> {
  const hit = CACHE.get(path);
  if (hit && Date.now() - hit.at < 60_000) return hit.p;
  const p = apiGet(path);
  CACHE.set(path, { at: Date.now(), p });
  p.catch(() => CACHE.delete(path));
  return p;
}

export function useCandidates(ids: string[]): Record<string, CandidateData> {
  const [data, setData] = useState<Record<string, CandidateData>>({});
  const started = useRef(new Set<string>());

  useEffect(() => {
    // A candidate removed after a failed request is fetched again when it is added back (fe #54 review, 김민지).
    for (const id of [...started.current]) {
      if (ids.includes(id)) continue;
      const d = data[id];
      if (d && Object.values(d).some((p) => p.state === 'error')) {
        started.current.delete(id);
        setData((cur) => {
          const next = { ...cur };
          delete next[id];
          return next;
        });
      }
    }
    for (const id of ids) {
      if (started.current.has(id)) continue;
      started.current.add(id);
      setData((d) => ({ ...d, [id]: loading() }));
      for (const [key, path] of Object.entries(PATHS) as [keyof CandidateData, string][]) {
        cachedGet(`/items/${encodeURIComponent(id)}/${path}`)
          .then((body) => setData((d) => ({ ...d, [id]: { ...d[id]!, [key]: { state: 'ok', body } } })))
          .catch((e: unknown) =>
            setData((d) => ({ ...d, [id]: { ...d[id]!, [key]: { state: 'error', message: e instanceof Error ? e.message : String(e) } } })),
          );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  return data;
}
