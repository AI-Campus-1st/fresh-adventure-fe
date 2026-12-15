// AI 소싱 (DESIGN v0.7 §14.1): a big mole waits behind the weekly briefing card and asks the page question in a
// speech bubble. Only its head and shoulders show above the card; its paws are drawn in front, resting on the edge.
// The briefing comes from GET /v1/briefing (MK04), which the backend has not implemented yet (2026-12-11).
import { Mole } from '../components/common/Mole';

/** Paws on the card edge, drawn in front of the card (same coordinates as the mole, prototype-v2). */
function Paws() {
  return (
    <svg className="brief-paws" viewBox="36 34 128 152" aria-hidden="true">
      <g fill="url(#fa-pink)">
        <ellipse cx="72" cy="137" rx="15" ry="8" />
        <ellipse cx="128" cy="137" rx="15" ry="8" />
      </g>
      <path d="M62 132.5c1.6-3 4.8-4.6 8.6-4.6c-3 1.2-5 2.8-6 4.6z M118 132.5c1.6-3 4.8-4.6 8.6-4.6c-3 1.2-5 2.8-6 4.6z" fill="url(#fa-hl)" opacity=".8" />
      <path d="M66 139v4M72 140v4M78 139v4M122 139v4M128 140v4M134 139v4" stroke="#ba7a91" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function AiSourcingPage() {
  return (
    <div className="ai-page">
      <div className="brief-wrap">
        <div className="brief-mole" aria-hidden="true">
          <Mole size={180} />
        </div>
        <header className="mole-say">
          <h1>어떤 소싱 기회를 찾고 계신가요?</h1>
          <p>이번 주 브리핑을 확인하고, 궁금한 품목과 시장을 질문하세요.</p>
        </header>
        <Paws />
        <section className="brief-zone" aria-labelledby="brief-title">
          <h2 id="brief-title">이번 주 브리핑</h2>
          <p className="muted">브리핑 API가 준비되면 여기에 이번 주 신호 카드가 나와요.</p>
        </section>
      </div>
    </div>
  );
}
