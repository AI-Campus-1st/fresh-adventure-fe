// Left menu (DESIGN v0.7 §6 사이드바, §13.1). One left text edge at 28px for every label.
import type { Route } from '../app/router';
import { toHash } from '../app/router';
import { BrandHelmet } from './BrandHelmet';
import { resetHome } from '../features/ask/askState';
import { goLogin, logOut, useAccount } from '../features/auth/login';
import { readInbox } from '../features/records/reviewRecords';
import { demoReply, withDemoRows } from '../dev/demoReplies';

// 1/2 혜인: '이번 주 브리핑'은 AI가 쓰는 글이 아니라서 반짝이 대신 달력 아이콘.
const WeekIcon = () => (
  <svg className="nav-spark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <path d="M7.5 14h3M13.5 14h3M7.5 17h3" />
  </svg>
);

export function Sidebar({ route }: { route: Route }) {
  const on = (name: Route['name']) => (route.name === name ? 'active' : undefined);
  const current = (name: Route['name']) => (route.name === name ? ('page' as const) : undefined);
  const account = useAccount();
  const loggedIn = account.logged_in;
  const reportsOn = ['history', 'favorites', 'chat', 'report'].includes(route.name);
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
          <WeekIcon />
          {/* 1/2 혜인: AI 질문은 오른쪽 패널로 빠져서 첫 화면은 브리핑이 중심 → 메뉴 이름 'AI 소싱' → '이번 주 브리핑' */}
          <span>이번 주 브리핑</span>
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
        {/* 12/31 혜인(멘토 테스트): 기록을 찾으러 '즐겨찾기'로 들어가서, 이 묶음을 '기록'으로 바꾸고 전체를 보여 줘요.
            즐겨찾기한 것은 각 화면 맨 위에 와요. 아래에 따로 있던 '기록'(최근 대화·전체 보기)은 뺐어요(b안). */}
        <div className="nav-group" role="group" aria-labelledby="ng-records">
          <span className="nav-label" id="ng-records">
            기록
          </span>
          {loggedIn ? (
            <>
              <a href={toHash('history')} className={reportsOn ? 'active' : undefined} aria-current={route.name === 'history' || route.name === 'favorites' ? 'page' : undefined}>
                리포트
              </a>
              <a href={toHash('reviews')} className={on('reviews')} aria-current={current('reviews')}>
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
