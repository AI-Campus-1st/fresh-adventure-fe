// 즐겨찾기 별 (DESIGN §6 `.star-btn`): 12/31 혜인 — 보석 대신 흔히 쓰는 별로. before = 회색 테두리 빈 별, after = 노란
// 별(#f5b301). A short bounce when added (none with reduced motion). Hover text `즐겨찾기에 넣기 / 빼기`, screen-reader
// name `즐겨찾기`. 이름(Gem·GemButton·fav-gem)은 쓰는 곳이 많아 그대로 둬요.
import { useState } from 'react';
import './favorites.css';

const STAR_PATH = 'M20 5.5l4.4 9 9.9 1.4-7.2 7 1.7 9.8L20 28.1l-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z';
export const STAR_ON = '#f5b301';

export function Gem({ on, pop = false }: { on: boolean; pop?: boolean }) {
  return (
    <svg className={`fav-gem${on ? ' on' : ''}${pop ? ' pop' : ''}`} viewBox="0 0 40 40" aria-hidden="true">
      <path d={STAR_PATH} fill={on ? STAR_ON : '#fff'} stroke={on ? '#d99a00' : '#b5aaa4'} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function GemButton({ on, onToggle, className = '', label }: { on: boolean; onToggle: () => boolean; className?: string; /** 12/31 혜인: 무엇을 담는지 (예: '감귤 관심 품목') */ label?: string }) {
  const [pop, setPop] = useState(false);
  return (
    <button
      type="button"
      className={`star-btn ${className}${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-label={label ?? '즐겨찾기'}
      title={label ? (on ? `${label}에서 빼기` : `${label}에 담기`) : on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'}
      onClick={() => {
        const added = onToggle();
        setPop(added);
        if (added) setTimeout(() => setPop(false), 600);
      }}
      data-testid="fav-gem"
    >
      <Gem on={on} pop={pop} />
    </button>
  );
}
