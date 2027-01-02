// 질문으로 화면 열기 (캔버스 시안 Ask). 질문 글에서 품목 이름과 궁금한 부분을 찾아 어느 화면을 열지 정해요.
// AI를 쓰지 않는 규칙이라 같은 질문이면 늘 같은 화면이 열려요. 숫자는 만들지 않아요(화면은 서버 값을 그대로 보여 줘요).
// 시안 Ask.dc.html의 parse·plan을 그대로 옮겼어요.

export type Focus = 'season' | 'price' | 'interest' | 'growth' | 'supplier';
export type Sig = 'interest_surge' | 'upcoming_season' | 'growth_with_interest';
export type View = 'home' | 'intel' | 'compare' | 'other';

export const MAX = 4;
export const FOCUS_NAMES: Record<Focus, string> = { season: '시기', price: '가격', interest: '관심', growth: '거래', supplier: '공급사' };
export const SIG_TITLE: Record<Sig, string> = { interest_surge: '관심 급상승', upcoming_season: '곧 찾는 시기', growth_with_interest: '거래 성장·관심 우위' };

const ALIASES: Array<[string, string]> = [
  ['샤인머스캣', 'F05'], ['거봉', 'F05'], ['건고추', 'V08'], ['한라봉', 'F06'], ['복숭아', 'F07'], ['미나리', 'V02'], ['딸기', 'F01'],
  ['수박', 'F02'], ['참외', 'F03'], ['사과', 'F04'], ['포도', 'F05'], ['감귤', 'F06'], ['단감', 'F08'], ['배추', 'V01'], ['감자', 'V04'],
  ['양파', 'V05'], ['대파', 'V06'], ['마늘', 'V07'], ['고추', 'V08'], ['귤', 'F06'],
];
const ALIAS_NOTE: Record<string, string> = {
  샤인머스캣: '샤인머스캣은 포도에 포함된 값이에요',
  거봉: '거봉은 포도에 포함된 값이에요',
  건고추: '건고추는 고추 값이에요',
  한라봉: '한라봉은 감귤에 포함된 값이에요',
};

export function josa(w: string, a: string, b: string): string {
  if (/kg$/i.test(w)) return w + a; // 킬로그램
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return w + (c >= 0 && c % 28 !== 0 ? a : b);
}

interface Parsed {
  ids: string[];
  focus: Focus | null;
  intent: 'show' | 'report' | 'cost' | 'remove' | 'quote' | 'detail' | 'add';
  hard: boolean;
  notes: string[];
  explore: boolean;
  criteria: Sig | null;
  /** '요즘 뜨는 품목'·'거래량 늘어난 채소'처럼 브리핑 카드가 답하는 질문(12/31 혜인): 그 카드를 펼치고 카드 품목을 말로 설명해요. */
  trend: Sig | null;
  /** 계절·달 질문(여름, 7월 등): 묻는 달과 화면에 쓸 이름. 품목 이름이 없을 때 출하 시기로 짧게 답해요(12/31). */
  months: { months: number[]; label: string; group: 'Fruit' | 'Vegetable' | null } | null;
}

const SEASONS: Array<[RegExp, number[], string]> = [
  [/봄/, [3, 4, 5], '봄(3~5월)'],
  [/여름/, [6, 7, 8], '여름(6~8월)'],
  [/가을/, [9, 10, 11], '가을(9~11월)'],
  [/겨울/, [12, 1, 2], '겨울(12~2월)'],
];
/**
 * 질문 속 계절이나 'n월'. 없으면 null. '다음 달'처럼 날짜가 필요한 말은 잡지 않아요(오늘 날짜로 정하면 같은 질문이 날마다 달라져요).
 * '지금·이번 달 출하·제철'은 `now`(이번 브리핑 기준 주, YYYY-MM-DD)가 있을 때만 그 주의 달로 봐요(12/31, 브리핑 칩).
 */
export function askedMonths(text: string, now?: string | null): Parsed['months'] {
  const group = /과일/.test(text) ? 'Fruit' : /채소|야채/.test(text) ? 'Vegetable' : null;
  const nm = now ? Number(now.slice(5, 7)) : NaN;
  if (nm >= 1 && nm <= 12 && /지금|이번 ?달|요즘/.test(text) && /출하|제철/.test(text))
    return { months: [nm], label: `이번 브리핑 기준 주(${now!.slice(5, 7).replace(/^0/, '')}/${now!.slice(8, 10).replace(/^0/, '')})가 속한 ${nm}월`, group };
  for (const [re, months, label] of SEASONS) if (re.test(text)) return { months, label, group };
  // 'n월~m월', 'n~m월', 'n월부터 m월': 그 사이 달을 모두(연말을 넘으면 이어서). 민지 리뷰 12/31 10:00 3번.
  const r = /(^|[^0-9])(1[0-2]|[1-9])\s*월?\s*(?:~|-|부터|에서)\s*(1[0-2]|[1-9])\s*월/.exec(text);
  if (r) {
    const a = Number(r[2]);
    const b = Number(r[3]);
    const months: number[] = [];
    for (let k = a; ; k = (k % 12) + 1) {
      months.push(k);
      if (k === b) break;
    }
    return { months, label: `${a}~${b}월`, group };
  }
  const m = /(^|[^0-9])(1[0-2]|[1-9])\s*월/.exec(text);
  if (m) {
    const n = Number(m[2]);
    return { months: [n], label: `${n}월`, group };
  }
  return null;
}

export function parse(text: string, now?: string | null): Parsed {
  let rest = text;
  const found: Array<{ id: string; at: number }> = [];
  const notes: string[] = [];
  for (const [word, id] of ALIASES) {
    let i = rest.indexOf(word);
    while (i >= 0) {
      found.push({ id, at: i });
      const n = ALIAS_NOTE[word];
      if (n && !notes.includes(n)) notes.push(n);
      rest = rest.slice(0, i) + ' '.repeat(word.length) + rest.slice(i + word.length);
      i = rest.indexOf(word);
    }
  }
  const mu = /(^|[^가-힣])무(?=$|[^가-힣]|[은는이가랑와과도를을의요좀])/.exec(rest);
  if (mu) found.push({ id: 'V03', at: mu.index + (mu[1]?.length ?? 0) });
  found.sort((a, b) => a.at - b.at);
  const ids: string[] = [];
  for (const f of found) if (!ids.includes(f.id)) ids.push(f.id);

  let focus: Focus | null = null;
  if (/공급|업체|거래처|판매자|어디서 (사|구|받)/.test(text)) focus = 'supplier';
  else if (/언제|시기|시즌|철|출하|들여/.test(text)) focus = 'season';
  else if (/가격|비싸|싸|시세|값/.test(text)) focus = 'price';
  else if (/관심|인기|검색/.test(text)) focus = 'interest';
  else if (/거래|성장/.test(text)) focus = 'growth';

  let intent: Parsed['intent'] = 'show';
  if (/정리|리포트|보고|요약/.test(text)) intent = 'report';
  else if (/마진|원가|매입|판매가|이익|남아|남을|남길/.test(text)) intent = 'cost';
  else if (/빼|제외|지워|말고/.test(text)) intent = 'remove';
  else if (/견적/.test(text)) intent = 'quote';
  else if (/자세히|자세하게|상세|자세한/.test(text)) intent = 'detail';
  else if (/같이|추가|더해|넣어|도\s|도$|도\?/.test(text)) intent = 'add';
  else if (/비교/.test(text) && ids.length === 1) intent = 'add';

  const hard = /날씨|경쟁|브랜드|소비자|품질|신선|유통기한/.test(text);
  const sig: Sig | null = /급상승/.test(text)
    ? 'interest_surge'
    : /찾는 시기|곧 찾는/.test(text)
      ? 'upcoming_season'
      : /거래 성장|관심 우위/.test(text)
        ? 'growth_with_interest'
        : null;
  const criteria = sig && /기준|어떻게 (골라|뽑|정해)|왜 (비어|비었|없|안 나)/.test(text) ? sig : null;
  // 품목 이름도 달도 없을 때만: '5월부터 관심이 오르는'처럼 달이 있으면 이번 주 카드가 답할 수 없어 리포트로 가요.
  // 과일·채소를 묻거나('거래량 늘어난 과일') 반대로 물으면('인기 없는', '관심이 줄어든') 카드가 답이 아니라서 리포트로 가요(민지 리뷰 12/31 11:11 1번).
  //   카드는 과일·채소를 가리지 않고, 관심도 함께 늘어난 품목만 골라서 '거래량 늘어난 과일'의 답이 아니에요.
  const trend: Sig | null =
    ids.length || askedMonths(text, now) || /과일|채소|야채/.test(text) || TREND_DOWN.test(text)
      ? null
      : /뜨는|뜬 품목|인기|관심(이|도)?\s*(늘|오른|오르|올라|많이|높|급)/.test(text)
        ? 'interest_surge'
        : /거래(량)?(이|가)?\s*(늘|성장|오른|오르|올라)/.test(text)
          ? 'growth_with_interest'
          : null;
  const explore = ids.length === 0 && /과일|채소|품목|뭐|무엇|어떤|팔면|팔까|다음 달|요즘/.test(text);
  return { ids, focus, intent, hard, notes, explore, criteria, trend, months: askedMonths(text, now) };
}

export interface Ctx {
  view: View;
  /** 지금 화면의 품목: 인텔리전스 1개, 후보 비교 여러 개. */
  cur: string[];
  /** 후보 비교에서 하나 남아 '인텔리전스로 볼까요?'를 물은 상태. */
  askOne?: boolean;
  focus?: Focus | null;
  name: (id: string) => string;
  /** 열리는 품목인지 (main #82). 없으면 모두 열려요. */
  isOpen?: (id: string) => boolean;
  /** 이번 브리핑 기준 주(YYYY-MM-DD). '지금 출하 중인' 질문의 달을 정해요. 없으면 그 질문은 리포트로 가요. */
  now?: string | null;
  /** 1/2 혜인: 바로 전에 본 품목(인텔·후보 비교·도입 검토). 품목 없는 화면에서 '리포트 만들어줘'면 이 품목으로 쓸지 물어요. */
  last?: string[];
}

export type Plan =
  | { kind: 'go'; ids: string[]; focus: Focus | null; keepAsk?: boolean; back?: boolean; hard?: boolean; notes?: string[]; msg?: string | null; preview: string }
  | { kind: 'askOne'; ids: string[]; preview: string }
  | { kind: 'stayOne'; preview: string }
  | { kind: 'criteria'; sig: Sig; preview: string; list?: boolean }
  | { kind: 'report'; ids: string[]; preview: string }
  | { kind: 'season'; months: number[]; label: string; group: 'Fruit' | 'Vegetable' | null; preview: string }
  | { kind: 'quote'; id: string; why: string; preview: string }
  | { kind: 'msg'; msg: string; preview: string }
  /** 소싱과 상관없어 보이는 질문(12/31 혜인): 리포트를 쓰지 않고 AI가 되물어요. */
  | { kind: 'clarify'; preview: string }
  /** 보던 품목과 이어지지 않는 질문(12/31 혜인): 바로 옮기지 않고 '새로 볼까요, 같이 비교할까요?'를 물어요. `next`가 원래 계획. */
  | { kind: 'switch'; from: string[]; to: string[]; next: Plan; preview: string }
  | { kind: 'focus'; focus: Focus | null; preview: string }
  /** 1/2 혜인: 품목 없이 리포트를 바라면 바로 전에 본 품목으로 쓸지 물어요(AI가 엉뚱한 품목을 고르지 않게). */
  | { kind: 'reuse'; ids: string[]; preview: string };

export const SEND_LABEL: Record<Plan['kind'], string> = {
  go: '화면 열기 ↑',
  focus: '화면 열기 ↑',
  askOne: '빼기 ↑',
  stayOne: '보내기 ↑',
  criteria: 'AI에게 묻기 ↑',
  report: '리포트 쓰기 ↑',
  season: '답 보기 ↑',
  quote: '도입 검토로 ↑',
  msg: '보내기 ↑',
  clarify: '보내기 ↑',
  switch: '보내기 ↑',
  reuse: '보내기 ↑',
};

/** 계획이 여는 품목. 화면을 옮기지 않는 계획은 빈 목록. */
function targetIds(p: Plan): string[] {
  if (p.kind === 'go' || p.kind === 'report') return p.ids;
  if (p.kind === 'quote') return [p.id];
  return [];
}

/**
 * 질문 → 할 일. 보고 있는 품목(`s.cur`)이 있는데 질문이 그 품목을 하나도 담지 않은 다른 품목으로만 가면
 * ('딸기' 화면에서 '양파 공급사 어디 있어?') 바로 옮기지 않고 되물어요(12/31 혜인, 사이드 패널).
 * '양파도 같이 봐 줘'처럼 넓히는 말은 지금 품목을 담아서 그대로 가요. 첫 화면처럼 보던 품목이 없으면 묻지 않아요.
 */
export function plan(text: string, s: Ctx): Plan {
  const p = planBase(text, s);
  const to = targetIds(p);
  if (!s.cur.length || !to.length || to.some((id) => s.cur.includes(id))) return p;
  const names = (ids: string[]) => ids.map(s.name).join('·');
  return { kind: 'switch', from: s.cur, to, next: p, preview: `→ 지금은 ${josa(names(s.cur), '을', '를')} 보고 있어서, ${josa(names(to), '을', '를')} 새로 볼지 먼저 물어요` };
}

function planBase(text: string, s: Ctx): Plan {
  const p = parse(text, s.now);
  const cur = s.cur;
  const names = (ids: string[]) => ids.map(s.name).join('·');
  if (s.view === 'compare' && s.askOne && cur.length === 1) {
    if (/^(응|네|예|그래|좋아|ㅇㅇ|웅|넹|볼래)/.test(text))
      return { kind: 'go', ids: cur, focus: s.focus ?? null, keepAsk: true, preview: `→ ${s.name(cur[0] ?? '')} 상품 인텔리전스로 가요` };
    if (/^(아니|ㄴㄴ|아냐|괜찮)/.test(text)) return { kind: 'stayOne', preview: '→ 여기 후보 비교에 남아요' };
  }
  const one = p.ids[0] ?? (cur.length === 1 ? cur[0] : null) ?? null;
  // 품목도 소싱 말도 없으면('점심 뭐 먹지', '회의록 정리해 줘') 리포트(1~2분)로 보내지 않고 되물어요 (12/31 혜인, 사이드 패널).
  if (offTopic(text, p)) return { kind: 'clarify', preview: '→ 소싱 질문인지 AI가 되물어요' };
  if (p.criteria)
    return {
      kind: 'criteria',
      sig: p.criteria,
      preview: `→ AI가 짧게 답해요 (리포트 아님, 15초쯤) · 브리핑 '${SIG_TITLE[p.criteria]}' 카드 기준도 같이 펼쳐요 · 기록에 남아요`,
    };
  // 브리핑 카드가 답하는 질문은 리포트 대신 그 카드를 펼치고 카드 품목을 말로 설명해요(12/31 혜인). '정리해 줘'면 리포트.
  // 보고 있는 품목이 있으면(인텔리전스·후보 비교) 전처럼 그 화면의 관심·거래 부분으로 가요(민지 리뷰 12/31 11:11 1번).
  if (p.trend && p.intent !== 'report' && !cur.length)
    return {
      kind: 'criteria',
      sig: p.trend,
      list: true,
      preview: `→ 브리핑 '${SIG_TITLE[p.trend]}' 카드를 펼치고, 이번 주 카드 품목을 짧게 설명해요 (리포트 아님)`,
    };
  // 품목 없이 계절·달만 물으면 리포트 대신 출하 시기로 짧게 답해요(12/31 혜인). '정리해 줘'처럼 리포트를 바라면 리포트.
  // 가격·관심·거래량을 묻는 달 질문('7월 가격이 많이 오른 품목은?')은 출하 시기로 답하지 않고 리포트로(민지 리뷰 12/31 10:00 2번).
  if (p.months && !p.ids.length && p.intent !== 'report' && !TREND_WORDS.test(text))
    return { kind: 'season', months: p.months.months, label: p.months.label, group: p.months.group, preview: `→ ${p.months.label}에 출하되는 품목을 짧게 알려 줘요 (서버 출하 시기 기준 · 추천 아님)` };
  if (p.intent === 'report' && !p.ids.length && !cur.length && s.last?.length)
    return { kind: 'reuse', ids: s.last, preview: `→ 바로 전에 본 ${josa(names(s.last), '으로', '로')} 리포트를 쓸지 먼저 물어요` };
  if (p.intent === 'report' || p.explore || (!p.ids.length && !(p.focus && cur.length) && !['remove', 'detail', 'cost', 'quote'].includes(p.intent))) {
    const rids = p.ids.length ? p.ids : p.intent === 'report' ? cur : [];
    return {
      kind: 'report',
      ids: rids,
      preview: `→ 지금처럼 AI가 리포트를 써요 (1~2분쯤 · 기록에 남아요)${rids.length ? ` · ${names(rids)}` : ' · 품목은 AI가 찾아요'}`,
    };
  }
  if (p.intent === 'cost' || p.intent === 'quote') {
    // 1/2 혜인: 품목 없는 화면(도입 검토 첫 화면 등)에서 값을 바꾸라면 무엇을 하면 되는지까지 말해요.
    if (!one)
      return {
        kind: 'msg',
        msg: p.intent === 'cost' ? '어느 품목인지 먼저 골라 주세요. 품목을 고른 뒤 말하면 판매가·목표 마진을 바로 바꿔 드려요. 예) "참외 마진 얼마나 남아?"' : '어느 품목인지 이름을 넣어 주세요.',
        preview: '→ 어느 품목인지 이름이 필요해요',
      };
    return {
      kind: 'quote',
      id: one,
      why: p.intent === 'cost' ? '마진·원가는 판매가와 매입가가 있어야 계산돼요. ' : '',
      preview: `→ 도입 검토 · ${s.name(one)} ① 목표 원가로 가요 (품목만 채움)`,
    };
  }
  if (p.intent === 'remove') {
    if (!cur.length) return { kind: 'msg', msg: '지금 보고 있는 품목이 없어요.', preview: '→ 뺄 품목이 없어요' };
    if (!p.ids.length) return { kind: 'msg', msg: '어느 품목을 뺄지 이름을 넣어 주세요.', preview: '→ 뺄 품목 이름이 필요해요' };
    const left = cur.filter((id) => !p.ids.includes(id));
    if (left.length === cur.length)
      return { kind: 'msg', msg: `${josa(names(p.ids), '은', '는')} 지금 보고 있는 품목에 없어요.`, preview: `→ ${josa(names(p.ids), '은', '는')} 지금 화면에 없어요` };
    if (s.view === 'compare' && left.length === 1)
      return { kind: 'askOne', ids: left, preview: `→ 후보 비교에서 빼요 · ${s.name(left[0] ?? '')} 하나 남으면 상품 인텔리전스로 갈지 물어볼게요` };
    return {
      kind: 'go',
      keepAsk: true,
      ids: left,
      focus: s.focus ?? null,
      preview:
        left.length === 0
          ? '→ 모두 빠져서 이번 주 브리핑 첫 화면으로 가요'
          : left.length === 1
            ? `→ ${s.name(left[0] ?? '')} 하나 남아서 상품 인텔리전스로 바꿔요`
            : `→ 후보 비교에서 빼요 (${names(left)})`,
    };
  }
  // 열리지 않은 품목이 있으면 리포트 초안을 먼저 써요 (#202 §3, main #82).
  const closed = (ids: string[]) => ids.filter((id) => s.isOpen && !s.isOpen(id));
  const toReport = (ids: string[]): Plan => ({
    kind: 'report',
    ids,
    preview: `→ ${josa(names(closed(ids)), '은', '는')} 아직 열리지 않아서 리포트를 먼저 써요 (1분쯤 · 기록에 남아요) · 끝나면 그 품목 화면이 열려요`,
  });
  if (p.intent === 'detail') {
    if (!one) return { kind: 'msg', msg: '어느 품목을 자세히 볼지 이름을 넣어 주세요.', preview: '→ 품목 이름이 필요해요' };
    if (closed([one]).length) return toReport([one]);
    return {
      kind: 'go',
      keepAsk: true,
      ids: [one],
      focus: s.focus ?? null,
      back: s.view === 'compare' && cur.length > 1,
      preview: `→ 메뉴 상품 인텔리전스 · ${s.name(one)} (후보 비교로 돌아오는 버튼 있음)`,
    };
  }
  if (p.ids.length) {
    const add = p.intent === 'add' && cur.length > 0 && p.ids.length === 1;
    let next = add ? cur.concat(p.ids.filter((id) => !cur.includes(id))) : p.ids;
    const over = next.length > MAX;
    if (over) next = next.slice(0, MAX);
    if (closed(next).length) return toReport(next);
    const where = next.length === 1 ? `메뉴 상품 인텔리전스 · ${s.name(next[0] ?? '')}` : `메뉴 후보 비교 · ${names(next)}`;
    const focus = add ? (p.focus ?? s.focus ?? null) : p.focus;
    return {
      kind: 'go',
      ids: next,
      focus,
      hard: p.hard,
      notes: p.notes,
      msg: over ? `후보는 최대 ${MAX}개까지 나란히 볼 수 있어요. 하나를 빼고 더해 주세요.` : null,
      preview: `→ ${where} 화면을 바로 열어요 (AI 안 씀 · 기록엔 안 남음)${focus ? ` · ${FOCUS_NAMES[focus]} 부분 표시` : ''}${p.notes.length ? ` · ${p.notes.join(', ')}` : ''}${p.hard ? ' · 화면만으로는 답하기 어려울 수 있어요' : ''}`,
    };
  }
  return { kind: 'focus', focus: p.focus, preview: `→ 지금 화면에서 ${p.focus ? FOCUS_NAMES[p.focus] : ''} 부분으로 가요` };
}

/** 줄거나 없는 쪽을 묻는 말: 브리핑 카드(오르는 품목)로 답하지 않아요. */
/** 소싱과 이어지는 말. 하나도 없고 품목·달·브리핑 신호도 없으면 상관없는 질문으로 봐요. '날씨'만 있는 질문은 상관없어요. */
const DOMAIN_WORDS =
  /소싱|품목|상품|과일|채소|야채|농산|작물|가격|시세|값|비싸|싸게|싼|마진|원가|매입|판매|이익|손해|남아|남을|남길|수익|출하|제철|시즌|공급|업체|거래|관심|인기|검색|수요|트렌드|도매|소매|마트|견적|발주|물량|재고|리포트|브리핑|비교|도입|팔|들여|유통|산지|수확|소비자|품질|신선|경쟁|브랜드|kg|키로/i;
export function offTopic(text: string, p: Pick<Parsed, 'ids' | 'criteria' | 'trend' | 'months' | 'focus' | 'intent'>): boolean {
  // '시기는 어때?', '자세히 보여 줘', '빼 줘'처럼 지금 화면 품목에 대한 말은 상관있는 질문이에요.
  if (p.focus || ['remove', 'detail', 'cost', 'quote', 'add'].includes(p.intent)) return false;
  return !p.ids.length && !p.criteria && !p.trend && !p.months && !DOMAIN_WORDS.test(text);
}
const TREND_DOWN = /없는|없어|없을|줄어|줄었|줄은|줄고|떨어|낮은|낮아|적은|하락|감소|식은|안 (팔|나가)/;
const TREND_WORDS = /가격|시세|값|비싸|싸게|관심|인기|검색|거래|오른|오르|올라|늘어|늘었|줄어|줄었|내린|내려|떨어/;

interface SeasonItem {
  item_id: string;
  item_name_ko: string;
  item_group?: string;
  shipping_season: { season_type?: string | null; season_start_month?: number | null; season_end_month?: number | null } | null;
}
const inSpan = (m: number, a: number, b: number) => (a <= b ? m >= a && m <= b : m >= a || m <= b);

/**
 * 계절·달 질문의 짧은 답(12/31): 서버 `/v1/items`의 출하 시기(shipping_season)가 묻는 달에 걸리는 품목만 모아요.
 * 품목을 고르거나 순위를 매기지 않아요(PTS §11.2). 연중 출하·정보 없는 품목은 따로 셉니다.
 */
export function seasonAnswer(items: SeasonItem[], months: number[], label: string, group: 'Fruit' | 'Vegetable' | null = null): { text: string; ids: string[] } {
  const hit: string[] = [];
  const ids: string[] = [];
  const yearRound: string[] = [];
  const none: string[] = [];
  const word = group === 'Fruit' ? '과일' : group === 'Vegetable' ? '채소' : '품목';
  for (const i of items) {
    if (group && i.item_group !== group) continue;
    const s = i.shipping_season;
    if (s?.season_type === 'year_round') yearRound.push(i.item_name_ko);
    else if (s?.season_start_month && s.season_end_month) {
      const a = s.season_start_month;
      const b = s.season_end_month;
      if (months.some((m) => inSpan(m, a, b))) {
        hit.push(`${i.item_name_ko}(출하 ${a}~${b}월)`);
        ids.push(i.item_id);
      }
    } else none.push(i.item_name_ko);
  }
  // 연중 출하·정보 없는 품목도 이름을 같이 적어요: 빼면 '여름 채소가 없다'로 읽혀요(민지 리뷰 12/31 10:00 1번).
  const head = hit.length
    ? `${label}에 출하되는 ${josa(word, '은', '는')} ${hit.join(' · ')}예요.`
    : `${label}에 출하 시기가 따로 걸리는 ${josa(word, '은', '는')} 없어요.`;
  const yr = yearRound.length ? `연중 출하되는 ${josa(word, '은', '는')} ${josa(yearRound.join(' · '), '이에요', '예요')}.` : '';
  const no = none.length ? `${josa(none.join(' · '), '은', '는')} 출하 시기 정보가 없어요.` : '';
  return { text: [head, yr, no, '서버의 출하 시기 기준이고, 소싱 추천이 아니에요.'].filter(Boolean).join(' '), ids };
}
