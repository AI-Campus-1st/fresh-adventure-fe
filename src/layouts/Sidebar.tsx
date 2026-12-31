// Left menu (DESIGN v0.7 §6 사이드바, §13.1). One left text edge at 28px for every label.
import type { Route } from '../app/router';
import { toHash } from '../app/router';
import { BrandHelmet } from './BrandHelmet';
import { resetHome } from '../features/ask/askState';
import { SideHistory } from './SideHistory';
import { goLogin, logOut, useAccount } from '../features/auth/login';
import { readInbox } from '../features/records/reviewRecords';
import { demoReply, withDemoRows } from '../dev/demoReplies';

const Sparkle = () => (
  <svg className="nav-spark" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
    <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
  </svg>
);

export function Sidebar({ route }: { route: Route }) {
  const on = (name: Route['name']) => (route.name === name ? 'active' : undefined);
  const current = (name: Route['name']) => (route.name === name ? ('page' as const) : undefined);
  const account = useAccount();
  const loggedIn = account.logged_in;
  // 견적 기다리는 건수는 받은 견적함 옆에 (12/31: 전체 보기 옆 보류 건수는 뺌).
  let waiting = 0;
  try {
    waiting = withDemoRows(readInbox()).filter((r) => !r.quote && !!demoReply(r.pick.id)).length; // 12/31: 회신 옴·넣기 전(안 읽은 메일처럼)
  } catch {
    waiting = 0;
  }

  return (
    <aside className="sidebar">
      <a className="brand" href={toHash('ai')} aria-label="프레시 어드벤처 홈" onClick={resetHome}>
        <b aria-hidden="true">
          프레시
          <br />
          어드벤처
          <BrandHelmet />
        </b>
      </a>
      <nav className="nav" aria-label="주 메뉴">
        <a href={toHash('ai')} className={['nav-main', on('ai')].filter(Boolean).join(' ')} aria-current={current('ai')} onClick={resetHome}>
          <Sparkle />
          <span>AI 소싱</span>
        </a>
        {/* 메뉴 다섯 개 (#202 §4 구두 동의, 캔버스 시안 Ask): 새 상품 찾기 / 도입 검토 두 흐름으로 나눠요. */}
        <div className="nav-group" role="group" aria-labelledby="ng-find">
          <span className="nav-label" id="ng-find">
            새 상품 찾기
          </span>
          <a href={toHash('intel')} className={on('intel')} aria-current={current('intel')}>
            상품 인텔리전스
          </a>
          <a href={toHash('compare')} className={on('compare')} aria-current={current('compare')}>
            후보 비교
          </a>
        </div>
        <div className="nav-group" role="group" aria-labelledby="ng-review">
          <span className="nav-label" id="ng-review">
            소싱 진행
          </span>
          <a href={toHash('review')} className={on('review')} aria-current={current('review')}>
            도입 검토
          </a>
          {loggedIn ? (
            <a href={toHash('inbox')} className={on('inbox')} aria-current={current('inbox')}>
              받은 견적함 {waiting ? <span className="nav-count">{waiting}</span> : null}
            </a>
          ) : (
            <button type="button" className="nav-later nav-btn" onClick={() => goLogin('supplier')}>
              받은 견적함 <span className="nav-tag">로그인</span>
            </button>
          )}
        </div>
        <div className="nav-group" role="group" aria-labelledby="ng-keep">
          <span className="nav-label" id="ng-keep">
            즐겨찾기
          </span>
          {loggedIn ? (
            <>
              <a href={toHash('favorites')} className={on('favorites')} aria-current={current('favorites')}>
                리포트
              </a>
              <a href={toHash('reviews', 'starred')} className={route.name === 'reviews' && route.itemId === 'starred' ? 'active' : undefined} aria-current={route.name === 'reviews' && route.itemId === 'starred' ? 'page' : undefined}>
                도입 검토 기록
              </a>
            </>
          ) : (
            <>
              <button type="button" className="nav-later nav-btn" onClick={() => goLogin('keep')}>
                리포트 <span className="nav-tag">로그인</span>
              </button>
              <button type="button" className="nav-later nav-btn" onClick={() => goLogin('keep')}>
                도입 검토 기록 <span className="nav-tag">로그인</span>
              </button>
            </>
          )}
        </div>
        <div className="nav-group" role="group" aria-labelledby="ng-history">
          <span className="nav-label" id="ng-history">
            기록
          </span>
          <SideHistory route={route} />
          {loggedIn && (
            <a href={toHash('history')} className={['nav-all', on('history')].filter(Boolean).join(' ')} aria-current={current('history')}>
              전체 보기 ›
            </a>
          )}
        </div>
      </nav>
      <div className="side-account">
        {loggedIn ? (
          <>
            <span className="side-account__who">{account.display_name || account.login_id}님</span>
            <button type="button" className="as-link" onClick={() => void logOut()}>
              로그아웃
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn primary" onClick={() => goLogin('menu')}>
              로그인
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
