// Left menu (DESIGN v0.7 §6 사이드바, §13.1). One left text edge at 28px for every label.
import type { Route } from '../app/router';
import { toHash } from '../app/router';
import { Mole } from '../components/common/Mole';
import { SideHistory } from './SideHistory';

const Sparkle = () => (
  <svg className="nav-spark" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
    <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
  </svg>
);

/** Menu items that cannot be opened yet (DESIGN v0.7.13 §13.1: `준비 중`, the word for features not built yet). */
const NotYet = () => <span className="nav-tag">준비 중</span>;

export function Sidebar({ route }: { route: Route }) {
  const on = (name: Route['name']) => (route.name === name ? 'active' : undefined);
  const current = (name: Route['name']) => (route.name === name ? ('page' as const) : undefined);

  return (
    <aside className="sidebar">
      <a className="brand" href={toHash('ai')} aria-label="프레시 어드벤처 홈">
        <b aria-hidden="true">
          프레시
          <span className="brand-mole">
            <Mole size={18} />
          </span>
          <br />
          어드벤처
        </b>
      </a>
      <nav className="nav" aria-label="주 메뉴">
        <a href={toHash('ai')} className={['nav-main', on('ai')].filter(Boolean).join(' ')} aria-current={current('ai')}>
          <Sparkle />
          <span>AI 소싱</span>
        </a>
        <div className="nav-group" role="group" aria-labelledby="ng-tools">
          <span className="nav-label" id="ng-tools">
            분석 도구
          </span>
          <a href={toHash('intel')} className={on('intel')} aria-current={current('intel')}>
            상품 인텔리전스
          </a>
          <a href={toHash('compare')} className={on('compare')} aria-current={current('compare')}>
            후보 비교
          </a>
          <a href={toHash('review')} className={on('review')} aria-current={current('review')}>
            도입 검토
          </a>
        </div>
        <div className="nav-group" role="group" aria-labelledby="ng-keep">
          <span className="nav-label" id="ng-keep">
            즐겨찾기
          </span>
          <a href={toHash('favorites')} className={on('favorites')} aria-current={current('favorites')}>
            리포트
          </a>
          <span className="nav-later" aria-disabled="true" title="도입 검토 기록 저장은 준비 중이에요">
            도입 검토 기록 <NotYet />
          </span>
        </div>
        <div className="nav-group" role="group" aria-labelledby="ng-history">
          <span className="nav-label" id="ng-history">
            기록
          </span>
          <SideHistory route={route} />
          <a href={toHash('history')} className={['nav-all', on('history')].filter(Boolean).join(' ')} aria-current={current('history')}>
            전체 보기 ›
          </a>
        </div>
      </nav>
    </aside>
  );
}
