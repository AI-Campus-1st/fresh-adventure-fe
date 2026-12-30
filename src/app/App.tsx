// App shell (J08b): sidebar + one screen chosen by the hash route.
import { useEffect, useRef } from 'react';
import { useRoute, type Route } from './router';
import { Sidebar } from '../layouts/Sidebar';
import { MoleSprite } from '../components/common/Mole';
import { AiSourcingPage } from '../pages/AiSourcingPage';
import { IntelPage } from '../pages/IntelPage';
import { ComparePage } from '../pages/ComparePage';
import { ReviewPage } from '../pages/ReviewPage';
import { FavoritesPage } from '../pages/FavoritesPage';
import { ChatPage } from '../pages/ChatPage';
import { HistoryPage } from '../pages/HistoryPage';
import { ReportPage } from '../pages/ReportPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { LoginPage } from '../pages/LoginPage';
import { ReviewsPage } from '../pages/ReviewsPage';
import { InboxPage } from '../pages/InboxPage';

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'ai':
      return <AiSourcingPage />;
    case 'intel':
      return <IntelPage itemId={route.itemId} />;
    case 'compare':
      return <ComparePage />;
    case 'review':
      return <ReviewPage itemId={route.itemId} step={route.step ?? 'target'} />;
    case 'favorites':
      return <FavoritesPage />;
    case 'history':
      return <HistoryPage />;
    case 'chat':
      return <ChatPage convId={route.itemId} />;
    case 'report':
      return <ReportPage researchId={route.itemId} />;
    case 'login':
      return <LoginPage />;
    case 'reviews':
      return <ReviewsPage id={route.itemId} />;
    case 'inbox':
      return <InboxPage />;
    default:
      return <NotFoundPage />;
  }
}

export function App() {
  const route = useRoute();
  const main = useRef<HTMLElement>(null);

  // On a screen change, start at the top and move keyboard focus to the new screen.
  useEffect(() => {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [route.name, route.itemId, route.step]);

  return (
    <>
      <MoleSprite />
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>
        본문으로 건너뛰기
      </a>
      <div className="app">
        <Sidebar route={route} />
        <main id="main" className="main" tabIndex={-1} ref={main}>
          <Screen route={route} />
        </main>
      </div>
    </>
  );
}
