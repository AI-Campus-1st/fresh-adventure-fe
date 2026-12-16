// AI 소싱 (DESIGN v0.7 §14.1): a big mole waits behind the weekly briefing card and asks the page question in a
// speech bubble. Only its head and shoulders show above the card; its paws are drawn in front, resting on the edge.
// The briefing comes from GET /v1/briefing (MK04). Until the backend serves it, the recorded example is shown with a
// "예시 데이터" tag (features/briefing/briefingExample.ts). Questions go to the AI sourcing API (AI01, POST /v1/research)
// and the answers appear under the question box, with memo revisions in the same thread (features/research).
import { useState } from 'react';
import { Mole } from '../components/common/Mole';
import { AskZone } from '../features/briefing/AskZone';
import { BriefingZone } from '../features/briefing/BriefingZone';
import { chipQuestions, SIGNAL_TITLE, type SignalKey } from '../features/briefing/signals';
import { useBriefing } from '../features/briefing/useBriefing';
import { ResearchView } from '../features/research/ResearchView';
import { useResearchThread } from '../features/research/useResearch';
import '../features/intel/intel.css';
import '../features/briefing/briefing.css';
import '../features/research/research.css';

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
  const load = useBriefing();
  const [open, setOpen] = useState<SignalKey | null>(null);
  const research = useResearchThread();
  const briefing = load.state === 'ok' ? load.body.data : null;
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
        {load.state === 'ok' ? (
          <BriefingZone briefing={load.body.data} isExample={load.source === 'example'} open={open} onOpen={setOpen} />
        ) : (
          <section className="brief-zone" aria-labelledby="brief-title">
            <h2 id="brief-title">이번 주 브리핑</h2>
            <p className="muted" role={load.state === 'error' ? 'alert' : undefined}>
              {load.state === 'error' ? `브리핑을 불러오지 못했어요 (${load.message})` : '이번 주 브리핑을 불러오는 중이에요.'}
            </p>
          </section>
        )}
      </div>
      <AskZone
        chipsLabel={open ? `'${SIGNAL_TITLE[open]}' 브리핑으로 질문하기` : '이번 주 브리핑으로 질문하기'}
        questions={briefing ? chipQuestions(open, briefing) : []}
        onSend={research.ask}
        busy={research.busy}
      />
      <ResearchView turns={research.turns} onRevise={research.revise} busy={research.busy} />
    </div>
  );
}
