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
}

export function parse(text: string): Parsed {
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
  const explore = ids.length === 0 && /과일|채소|품목|뭐|무엇|어떤|팔면|팔까|다음 달|요즘/.test(text);
  return { ids, focus, intent, hard, notes, explore, criteria };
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
}

export type Plan =
  | { kind: 'go'; ids: string[]; focus: Focus | null; keepAsk?: boolean; back?: boolean; hard?: boolean; notes?: string[]; msg?: string | null; preview: string }
  | { kind: 'askOne'; ids: string[]; preview: string }
  | { kind: 'stayOne'; preview: string }
  | { kind: 'criteria'; sig: Sig; preview: string }
  | { kind: 'report'; ids: string[]; preview: string }
  | { kind: 'quote'; id: string; why: string; preview: string }
  | { kind: 'msg'; msg: string; preview: string }
  | { kind: 'focus'; focus: Focus | null; preview: string };

export const SEND_LABEL: Record<Plan['kind'], string> = {
  go: '화면 열기 ↑',
  focus: '화면 열기 ↑',
  askOne: '빼기 ↑',
  stayOne: '보내기 ↑',
  criteria: 'AI에게 묻기 ↑',
  report: '리포트 쓰기 ↑',
  quote: '도입 검토로 ↑',
  msg: '보내기 ↑',
};

export function plan(text: string, s: Ctx): Plan {
  const p = parse(text);
  const cur = s.cur;
  const names = (ids: string[]) => ids.map(s.name).join('·');
  if (s.view === 'compare' && s.askOne && cur.length === 1) {
    if (/^(응|네|예|그래|좋아|ㅇㅇ|웅|넹|볼래)/.test(text))
      return { kind: 'go', ids: cur, focus: s.focus ?? null, keepAsk: true, preview: `→ ${s.name(cur[0] ?? '')} 상품 인텔리전스로 가요` };
    if (/^(아니|ㄴㄴ|아냐|괜찮)/.test(text)) return { kind: 'stayOne', preview: '→ 여기 후보 비교에 남아요' };
  }
  const one = p.ids[0] ?? (cur.length === 1 ? cur[0] : null) ?? null;
  if (p.criteria)
    return {
      kind: 'criteria',
      sig: p.criteria,
      preview: `→ AI가 짧게 답해요 (리포트 아님, 15초쯤) · 브리핑 '${SIG_TITLE[p.criteria]}' 카드 기준도 같이 펼쳐요 · 기록에 남아요`,
    };
  if (p.intent === 'report' || p.explore || (!p.ids.length && !(p.focus && cur.length) && !['remove', 'detail', 'cost', 'quote'].includes(p.intent))) {
    const rids = p.ids.length ? p.ids : p.intent === 'report' ? cur : [];
    return {
      kind: 'report',
      ids: rids,
      preview: `→ 지금처럼 AI가 리포트 초안을 써요 (1분쯤 · 기록에 남아요)${rids.length ? ` · ${names(rids)}` : ' · 품목은 AI가 찾아요'}`,
    };
  }
  if (p.intent === 'cost' || p.intent === 'quote') {
    if (!one) return { kind: 'msg', msg: '어느 품목인지 이름을 넣어 주세요.', preview: '→ 어느 품목인지 이름이 필요해요' };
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
          ? '→ 모두 빠져서 AI 소싱 첫 화면으로 가요'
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
