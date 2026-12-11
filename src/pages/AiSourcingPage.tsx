// AI 소싱 (DESIGN §14.1): the mole waits behind the weekly briefing and asks the page question.
// The briefing comes from GET /v1/briefing (MK04), which the backend has not implemented yet (2026-12-11).
import { Mole } from '../components/common/Mole';

export function AiSourcingPage() {
  return (
    <div className="ai-page">
      <div className="ai-hero">
        <Mole size={180} className="ai-hero-mole" />
        <div className="ai-bubble">
          <h1>어떤 소싱 기회를 찾고 계신가요?</h1>
          <p>이번 주 브리핑을 확인하고, 궁금한 품목과 시장을 질문하세요.</p>
        </div>
      </div>
      <section className="ai-brief" aria-labelledby="brief-title">
        <h2 id="brief-title">이번 주 브리핑</h2>
        <p className="muted">브리핑 API가 준비되면 여기에 이번 주 신호 카드가 나와요.</p>
      </section>
    </div>
  );
}
