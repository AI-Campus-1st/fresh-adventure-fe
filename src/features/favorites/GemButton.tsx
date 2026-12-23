// 즐겨찾기 보석 (DESIGN §6 `.star-btn` v0.7; prototype-v2 `favGem`): before = a white gem with a dashed outline, after =
// the pink gem (#d0638c, the gem the mole digs up in the loader, `#fa-gem`). A short bounce when added (none with
// reduced motion). Hover text `즐겨찾기에 넣기 / 빼기`, screen-reader name `즐겨찾기`.
import { useState } from 'react';
import './favorites.css';

const GEM_PATH = 'M8 15l6-8h12l6 8-12 18z';

export function Gem({ on, pop = false }: { on: boolean; pop?: boolean }) {
  return on ? (
    <svg className={pop ? 'fav-gem on pop' : 'fav-gem on'} viewBox="0 0 40 40" aria-hidden="true">
      <use width="40" height="40" href="#fa-gem" style={{ ['--gc' as string]: '#d0638c' }} />
    </svg>
  ) : (
    <svg className="fav-gem" viewBox="0 0 40 40" aria-hidden="true">
      <path d={GEM_PATH} fill="#fff" stroke="#b5aaa4" strokeWidth="2" strokeDasharray="3.2 2.6" strokeLinejoin="round" />
    </svg>
  );
}

export function GemButton({ on, onToggle, className = '' }: { on: boolean; onToggle: () => boolean; className?: string }) {
  const [pop, setPop] = useState(false);
  return (
    <button
      type="button"
      className={`star-btn ${className}${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-label="즐겨찾기"
      title={on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'}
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
