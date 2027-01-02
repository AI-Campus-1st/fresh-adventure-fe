// 품목 고르기 카드 (1/2 혜인, 12/31 멘토 피드백 '품목 선택을 더 잘 보이게'; 캔버스 시안 '품목 선택 강조 시안').
// AI에게 묻지 않고 메뉴로 들어오면 상품 인텔리전스·후보 비교·도입 검토 모두 품목부터 골라야 해서, 작은 선택 상자 대신
// 화면의 첫 할 일로 크게 보여 줘요: 이름 찾기 → 이번 주 브리핑 품목 → 최근 AI에게 물어본 품목 → 전체 16개.
// 열리지 않은 품목(main #82·#202 §3 '제한 유지')은 흐리게 두고 누를 수 없어요. 숫자는 보여 주지 않아요.
import { useId, useState, type ReactNode } from 'react';
import type { ItemSummary } from '../../services/api/intelTypes';

const GROUPS = [
  { key: 'Fruit', label: '과일' },
  { key: 'Vegetable', label: '채소' },
] as const;

interface ItemPickCardProps {
  items: ItemSummary[];
  heading: string;
  sub: string;
  onPick: (itemId: string) => void;
  /** 고른 품목(후보 비교는 여러 개). 고른 칩은 진하게 보여요. */
  picked?: string[];
  /** 열린 품목만 고를 수 있을 때. 없으면 모두 열려 있어요(도입 검토). */
  isOpen?: (itemId: string) => boolean;
  brief?: string[];
  recent?: string[];
  /** 오른쪽 AI 패널에 보낼 예시 질문. */
  askExample?: string;
  /** 1/2 혜인: 머리 배지 글(기본 '먼저 할 일'). */
  badge?: string;
  /** 1/2 혜인: 칩 아래에 더 둘 것(리포트 만들기의 질문칸·버튼). */
  children?: ReactNode;
}

export function ItemPickCard({ items, heading, sub, onPick, picked = [], isOpen, brief = [], recent = [], askExample = '이번 주 뭐 볼까?', badge = '먼저 할 일', children }: ItemPickCardProps) {
  const hid = useId();
  const [q, setQ] = useState('');
  const open = (id: string) => (isOpen ? isOpen(id) : true);
  const byId = new Map(items.map((i) => [i.item_id, i]));
  const anyLocked = items.some((i) => !open(i.item_id));
  const query = q.trim();
  const found = query ? items.filter((i) => i.item_name_ko.includes(query)) : [];

  const chip = (id: string, small = false) => {
    const it = byId.get(id);
    if (!it) return null;
    const lock = !open(id);
    const on = picked.includes(id);
    return (
      <button
        key={id}
        type="button"
        className={`ipc-chip${small ? ' ipc-chip--s' : ''}${on ? ' is-on' : ''}${lock ? ' is-lock' : ''}`}
        aria-pressed={on}
        disabled={lock}
        title={lock ? '아직 안 열린 품목이에요. 오른쪽 AI에게 물어보면 열려요.' : undefined}
        onClick={() => onPick(id)}
      >
        {it.item_name_ko}
      </button>
    );
  };
  const briefIds = brief.filter((id) => byId.has(id));
  const recentIds = recent.filter((id) => byId.has(id));

  return (
    <section className="ipc" aria-labelledby={hid}>
      <div className="ipc-head">
        <span className="ipc-badge">{badge}</span>
        <h2 id={hid}>{heading}</h2>
      </div>
      <p className="ipc-sub">{sub}</p>
      <label className="ipc-find">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <span className="sr-only">품목 이름</span>
        <input
          type="text"
          value={q}
          placeholder="품목 이름 입력 (예: 딸기)"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            const first = found.find((i) => open(i.item_id));
            if (e.key === 'Enter' && first) {
              onPick(first.item_id);
              setQ('');
            }
          }}
        />
      </label>
      {query ? (
        <div className="ipc-group">
          <p className="ipc-group__t">찾은 품목</p>
          {found.length ? <div className="ipc-chips">{found.map((i) => chip(i.item_id))}</div> : <p className="ipc-none">'{query}'에 맞는 품목이 없어요. 16개 품목 안에서 찾아요.</p>}
        </div>
      ) : (
        <>
          {briefIds.length > 0 && (
            <div className="ipc-group">
              <p className="ipc-group__t">이번 주 브리핑에 나온 품목</p>
              <div className="ipc-chips">{briefIds.map((id) => chip(id))}</div>
            </div>
          )}
          {recentIds.length > 0 && (
            <div className="ipc-group">
              <p className="ipc-group__t">최근 AI에게 물어본 품목</p>
              <div className="ipc-chips">{recentIds.map((id) => chip(id))}</div>
            </div>
          )}
          <details className="ipc-all" open={!anyLocked || (!briefIds.length && !recentIds.length)}>
            <summary>전체 {items.length}개 품목 보기</summary>
            {GROUPS.map((g) => (
              <div key={g.key} className="ipc-row">
                <span className="ipc-row__t">{g.label}</span>
                {items.filter((i) => i.item_group === g.key).map((i) => chip(i.item_id, true))}
              </div>
            ))}
            {anyLocked && <p className="ipc-none">흐린 품목은 아직 안 열렸어요. 오른쪽 AI에게 물어보면 열려요.</p>}
          </details>
        </>
      )}
      {children}
      <p className="ipc-ask">
        뭘 볼지 아직 모르겠다면 오른쪽 AI에게 <b>"{askExample}"</b>라고 물어보세요 <span aria-hidden="true">→</span>
      </p>
    </section>
  );
}
