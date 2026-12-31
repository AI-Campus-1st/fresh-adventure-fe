// 도입 검토 기록·받은 견적함 목업 (이 브라우저 localStorage만 읽어요). 서버 기록 API(be #39 `/v1/reviews`)를 붙이면 이 파일만 바꿔요.
// 숫자는 저장할 때 서버가 준 값 그대로예요. 여기서 새로 계산하지 않아요.
import { useEffect, useState } from 'react';
import type { Flow, Pick, Quote } from '../review/flow';
import { loadRecords, type SavedRecord } from '../review/RecordStep';
import { accountKey, accountPrefix, useAccount } from '../auth/login';

export const DECISION_LABEL: Record<SavedRecord['decision'], string> = { adopt: '도입', hold: '보류', drop: '포기' };

export interface RecordVersion extends SavedRecord {
  itemId: string;
  version: number;
  /** `F01-v2` (주소 `#/reviews/F01-v2`). */
  id: string;
}

export interface ItemRecords {
  itemId: string;
  versions: RecordVersion[]; // 최신 먼저
}

export const recordId = (itemId: string, version: number) => `${itemId}-v${version}`;

function keysWith(prefix: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) ?? '';
    if (k.startsWith(prefix)) out.push(k.slice(prefix.length));
  }
  return out;
}

export function readAllRecords(): ItemRecords[] {
  let ids: string[] = [];
  try {
    ids = keysWith(accountPrefix('fa.review.records.'));
  } catch {
    return [];
  }
  return ids
    .map((itemId) => {
      const list = loadRecords(itemId);
      return {
        itemId,
        versions: list.map((r, i) => {
          const version = list.length - i;
          return { ...r, itemId, version, id: recordId(itemId, version) };
        }),
      };
    })
    .filter((g) => g.versions.length > 0)
    .sort((a, b) => (b.versions[0]?.at ?? '').localeCompare(a.versions[0]?.at ?? ''));
}

export function findRecord(id: string): { group: ItemRecords; rec: RecordVersion } | null {
  const m = id.match(/^(.+)-v(\d+)$/);
  if (!m) return null;
  const group = readAllRecords().find((g) => g.itemId === m[1]);
  const rec = group?.versions.find((v) => v.version === Number(m[2]));
  return group && rec ? { group, rec } : null;
}

// ── 즐겨찾기 (리포트 보석과 같은 규칙, 이 브라우저에만, 계정마다 따로) ──
const FAV = 'fa.review.fav';
const FAV_EVT = 'fa-review-fav';
function loadFav(): string[] {
  try {
    return JSON.parse(localStorage.getItem(accountKey(FAV)) ?? '[]') as string[];
  } catch {
    return [];
  }
}
/** 즐겨찾기는 품목 단위예요(기록 한 줄 = 품목 하나). */
export function useReviewFavs() {
  const [list, setList] = useState<string[]>(loadFav);
  const loginId = useAccount().login_id;
  useEffect(() => setList(loadFav()), [loginId]); // 계정마다 따로(로그인하면 `fa.review.fav:{login_id}`)
  useEffect(() => {
    const on = () => setList(loadFav());
    window.addEventListener(FAV_EVT, on);
    return () => window.removeEventListener(FAV_EVT, on);
  }, []);
  const toggle = (itemId: string): boolean => {
    const cur = loadFav();
    const added = !cur.includes(itemId);
    const next = added ? [itemId, ...cur] : cur.filter((x) => x !== itemId);
    try {
      localStorage.setItem(accountKey(FAV), JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
    setList(next);
    window.dispatchEvent(new Event(FAV_EVT));
    return added;
  };
  return { list, toggle };
}

// ── 받은 견적함: ④에서 요청 보냄으로 표시한 곳과 넣은 견적을 품목을 넘어 모아요 ──
export interface InboxRow {
  itemId: string;
  pick: Pick;
  quote: Quote | null;
}

export function readInbox(): InboxRow[] {
  const out: InboxRow[] = [];
  let ids: string[] = [];
  try {
    ids = keysWith(accountPrefix('fa.review.flow.'));
  } catch {
    return [];
  }
  for (const itemId of ids) {
    let f: Partial<Flow> = {};
    try {
      f = JSON.parse(localStorage.getItem(`${accountPrefix('fa.review.flow.')}${itemId}`) ?? '{}') as Partial<Flow>;
    } catch {
      continue;
    }
    const picks = f.picks ?? [];
    const quotes = f.quotes ?? {};
    const ids2 = new Set([...(f.requested ?? []), ...Object.keys(quotes)]);
    for (const id of ids2) {
      const pick = picks.find((p) => p.id === id);
      if (pick) out.push({ itemId, pick, quote: quotes[id] ?? null });
    }
  }
  // 기다리는 것 먼저, 그다음 받은 날 최근 순
  return out.sort((a, b) => Number(!!a.quote) - Number(!!b.quote) || (b.quote?.on ?? '').localeCompare(a.quote?.on ?? ''));
}
