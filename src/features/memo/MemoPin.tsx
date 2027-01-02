// 1/2 혜인: 상품 인텔리전스·후보 비교의 블록 ✎ (prototype-v2 `block-memo`).
// 드래그는 글자만 잡혀서 차트·히트맵·계절성 달력·비교표 행에는 메모를 달 수 없었어요. 그 블록에 ✎를 달아요.
// - 화면에 ReportFocus(리포트로 정리 카드)가 있을 때만 보여요. 리포트 화면 등 다른 곳에서 같은 차트를 그려도 안 보여요.
// - 누르면 ReportFocus가 메모 창을 열고, 메모는 '화면 · 구역 · 블록' 자리와 함께 같은 바구니에 담겨요.
import { useSyncExternalStore } from 'react';

interface PinState {
  /** 지금 열린 ReportFocus 수. */
  active: number;
  /** 담긴 메모의 자리(where) — 블록마다 개수를 보여 주려고. */
  wheres: string[];
}
let state: PinState = { active: 0, wheres: [] };
const subs = new Set<() => void>();
const emit = (next: PinState) => {
  state = next;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export interface PinOpen {
  /** 블록 이름: '월별 가격 지수', '비교표 · 거래 성장률 (12개월)'. */
  label: string;
  /** 블록이 든 구역 제목(h2). */
  sec: string;
  left: number;
  top: number;
  bottom: number;
}
type Opener = (o: PinOpen) => void;
let opener: Opener | null = null;

/** ReportFocus가 부르는 쪽: 켜기·끄기, 메모 자리 알려 주기, 열기 받기. */
export const pinHost = {
  mount(open: Opener) {
    opener = open;
    emit({ ...state, active: state.active + 1 });
    return () => {
      if (opener === open) opener = null;
      emit({ active: Math.max(0, state.active - 1), wheres: [] });
    };
  },
  setWheres(wheres: string[]) {
    if (wheres.join('\u0001') !== state.wheres.join('\u0001')) emit({ ...state, wheres });
  },
};

/** 블록의 메모 자리 뒷부분: 블록 이름이 구역 제목과 같으면(후보 비교 '월별 가격 지수') 한 번만. */
export const pinWhere = (sec: string, label: string) => (label === sec || !sec ? label || sec : `${sec} · ${label}`);

export function MemoPin({ label, className }: { label: string; className?: string }) {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  if (!s.active) return null;
  const n = s.wheres.filter((w) => w.endsWith(`· ${label}`)).length;
  return (
    <button
      type="button"
      className={`block-memo${n ? ' has' : ''}${className ? ` ${className}` : ''}`}
      title={`'${label}'에 메모를 달아 AI 패널에 담기`}
      aria-label={`${label} AI 담기${n ? ` (${n}개 담김)` : ''}`}
      data-no-print=""
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const btn = e.currentTarget;
        const sec = btn.closest('.intel-sec')?.querySelector('h2')?.textContent?.trim() ?? '';
        const r = btn.getBoundingClientRect();
        opener?.({ label, sec, left: r.right - 330, top: r.top, bottom: r.bottom });
      }}
    >
      + AI 담기{n ? <span className="block-memo__n">{n}</span> : null}
    </button>
  );
}
