// AI 소싱 (DESIGN v0.7 §14.1): a big mole waits behind the weekly briefing card and asks the page question in a
// speech bubble. Only its head and shoulders show above the card; its paws are drawn in front, resting on the edge.
// The briefing comes from GET /v1/briefing (MK04). Until the backend serves it, the recorded example is shown with a
// "예시 데이터" tag (features/briefing/briefingExample.ts). A question starts a report draft (AI02, POST /v1/research
// `mode: "draft"`, be #35) and the screen moves to the report page, which shows `탐험 중`, the outline (구성안) and
// `리포트 생성하기` (DESIGN §13.2·§14.6; 12/23 혜인 decision). The AI01 answer thread under the box is no longer used here.
import { TodoZone } from '../features/briefing/TodoZone';
import { josa, plan, seasonAnswer, SEND_LABEL, type Ctx, type Sig } from '../features/ask/askPlan';
import { useApi } from '../hooks/useApi';
import type { ItemsBody } from '../services/api/intelTypes';
import { HOME_RESET, runPlan, useAsk } from '../features/ask/askState';
import { useItemName } from '../features/ask/AskNext';
import { useOpenItems } from '../features/ask/openItems';
import type { BriefingData } from '../services/api/briefingTypes';
import { useEffect, useState } from 'react';
import { AiChat } from '../features/ask/AiChat';
import { ToPanel } from '../features/ask/SidePanel';
import { toHash } from '../app/router';
import { Mole } from '../components/common/Mole';
import { AskZone } from '../features/briefing/AskZone';
import { BriefingZone } from '../features/briefing/BriefingZone';
import { chipQuestions, SIGNAL_TITLE, type SignalKey } from '../features/briefing/signals';
import { useBriefing } from '../features/briefing/useBriefing';
import { startDraft, startErrorText } from '../features/research/startDraft';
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

/** 브리핑 기준 질문의 짧은 답. 목업: be 질문 모드에 기준이 아직 없어(#202 §3 'be 작업 담당 미정') 정해진 문장에 이번 주 카드 품목만 넣어요. */
export function critAnswer(sig: Sig, b: BriefingData | null, list = false): string {
  const names = (k: Sig) => (b ? b[k].items.map((i) => i.item_name_ko).join('·') : '');
  // '요즘 뜨는 품목'처럼 품목을 물으면 이번 주 카드 품목부터, 고른 기준은 한 줄로(12/31 혜인). 카드에 있는 품목만 말하고 순위를 만들지 않아요.
  if (list) {
    const n = names(sig);
    // 1/2 혜인: 카드가 비면 막다른 길이 되지 않게, 이번 주 품목이 있는 다른 카드를 같이 알려 줘요(카드에 있는 품목만, 순위 없음).
    const others = (['interest_surge', 'upcoming_season', 'growth_with_interest'] as Sig[])
      .filter((k) => k !== sig && names(k))
      .map((k) => `'${SIGNAL_TITLE[k]}'에는 ${names(k)}`);
    const alt = others.length ? ` 대신 이번 주 ${others.join(', ')}${josa(others[others.length - 1] ?? '', '이', '가').slice(-1)} 있어요.` : '';
    const head = n ? `이번 주 '${SIGNAL_TITLE[sig]}' 카드에 든 품목은 ${josa(n, '이에요', '예요')}.` : `이번 주 '${SIGNAL_TITLE[sig]}' 카드는 비어 있어요.`;
    if (sig === 'interest_surge') return `${head} 다른 품목 대비 관심의 최근 2주 평균이 직전 12주 평균보다 1.6배 이상 오른 품목이에요. 관심은 판매량이 아니에요.${n ? '' : alt}`;
    if (sig === 'growth_with_interest') return `${head} 도매 거래량 성장률과 다른 품목 대비 관심이 모두 0보다 큰 품목을 관심 높은 순으로 최대 3개 골랐어요. 거래는 공영도매시장만 본 값이고, 관심은 판매량이 아니에요.${n ? '' : alt}`;
    return `${head} 예년에 관심이 오르기 시작한 주가 앞으로 1~12주 안에 있는 품목이에요. 관심은 판매량이 아니에요.${n ? '' : alt}`;
  }
  if (sig === 'interest_surge')
    return `관심 급상승은 품목마다 다른 품목 대비 관심의 최근 2주 평균을 직전 12주 평균과 비교해서, 1.6배 이상 오른 품목을 골라요. ${names(sig) ? `이번 주에는 ${names(sig)}이(가) 들어왔어요.` : '이번 주에는 1.6배를 넘은 품목이 없어서 카드가 비어 있어요.'} 관심은 판매량이 아니에요.`;
  if (sig === 'upcoming_season')
    return `곧 찾는 시기는 예년에 관심이 오르기 시작한 주(지난 몇 해의 중앙값)가 앞으로 1~12주 안에 있는 품목이에요. ${names(sig) ? `이번 주에는 ${names(sig)}이(가) 들어왔어요.` : ''} 관심이 출하보다 먼저 오르면 준비할 시간이 생겨요. 관심은 판매량이 아니에요.`;
  return `거래 성장·관심 우위는 도매 거래량 성장률이 0보다 크고, 다른 품목 대비 관심도 0보다 큰 품목을 관심 높은 순으로 최대 3개 골라요. ${names(sig) ? `이번 주에는 ${names(sig)}예요.` : ''} 거래는 공영도매시장만 본 값이고, 관심은 판매량이 아니에요.`;
}

/** 사이드바 'AI 소싱'·로고를 누르면 첫 화면을 새로 그려요 (질문 칸·펼친 카드·답 모두 처음 상태). */
export function AiSourcingPage() {
  const [k, setK] = useState(0);
  useEffect(() => {
    const on = () => {
      setK((x) => x + 1);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener(HOME_RESET, on);
    return () => window.removeEventListener(HOME_RESET, on);
  }, []);
  return <AiSourcingHome key={k} />;
}

function AiSourcingHome() {
  const load = useBriefing();
  const items = useApi<ItemsBody>('/items');
  const ask = useAsk();
  const name = useItemName();
  const { isOpen } = useOpenItems();
  const [open, setOpen] = useState<SignalKey | null>(ask.crit);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const send = (question: string) => {
    setSending(true);
    setSendError(null);
    startDraft(question)
      .then((id) => {
        window.location.hash = toHash('report', id);
      })
      .catch((e: unknown) => {
        setSending(false);
        setSendError(startErrorText(e));
      });
  };
  const briefing = load.state === 'ok' ? load.body.data : null;
  const ctx: Ctx = { view: 'home', cur: [], name, isOpen, now: briefing?.reference_week ?? null };
  const ask2 = (q: string) => {
    const p = plan(q, ctx);
    if (p.kind === 'criteria') setOpen(p.sig);
    runPlan(p, q, ctx, send);
  };
  const describe = (q: string) => {
    const p = plan(q, ctx);
    const screen = ['go', 'focus', 'quote', 'season'].includes(p.kind);
    return {
      preview: p.preview,
      label: SEND_LABEL[p.kind],
      note: screen ? '화면을 바로 열어요. AI를 쓰지 않고 서버 분석 값을 그대로 보여 줘요.' : 'AI 응답은 검증 전이에요. 숫자는 서버 분석 값을 그대로 써요.',
    };
  };
  return (
    <div className="ai-page">
      <div className="brief-wrap">
        <div className="brief-mole" aria-hidden="true">
          <Mole size={180} />
        </div>
        <header className="mole-say">
          <h1>어떤 소싱 기회를 찾고 계신가요?</h1>
          <p>이번 주 브리핑을 보고, 궁금한 품목은 오른쪽 AI에게 물어보세요.</p>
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
      {/* 12/31 사이드 패널: 답과 질문 칸은 오른쪽 패널에. 대화처럼: 내 질문은 오른쪽 말풍선, AI 답은 왼쪽에 AI 표시·생각 중 점·글이 써지는 효과. */}
      {ask.crit && (
        <ToPanel slot="answer">
          <AiChat key={ask.critQ} q={ask.critQ} text={critAnswer(ask.crit, briefing, ask.critList)} more={{ label: 'AI 리포트로 더 알아보기 →', onClick: () => send(ask.critQ) }} />
        </ToPanel>
      )}
      {/* 계절·달 질문(12/31): 리포트 대신 서버 출하 시기로 짧게. 숫자를 만들지 않고 품목을 고르지 않아요. */}
      {ask.season && items.state === 'ok' && (
        <ToPanel slot="answer">
        <AiChat
          key={`s-${ask.critQ}`}
          q={ask.critQ}
          text={seasonAnswer(items.body.data, ask.season.months, ask.season.label, ask.season.group ?? null).text}
          more={{ label: 'AI 리포트로 더 알아보기 →', onClick: () => send(ask.critQ) }}
        />
        </ToPanel>
      )}
      <ToPanel slot="ask">
      <AskZone
        chipsLabel={open ? `'${SIGNAL_TITLE[open]}' 브리핑으로 질문하기` : '이번 주 브리핑으로 질문하기'}
        questions={briefing ? chipQuestions(open, briefing) : []}
        onSend={ask2}
        describe={describe}
        busy={sending}
        error={sendError ?? ask.msg}
      />
      </ToPanel>
      <TodoZone />
    </div>
  );
}

