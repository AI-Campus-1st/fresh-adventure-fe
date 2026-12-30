// 다른 화면에서 후보 비교로 품목을 담아 보내요 (캔버스 시안: 인텔리전스 '후보 비교에 담기', 리포트 '후보 비교에서 열기').
// 이 브라우저 localStorage에만 둬요. 후보 비교 화면이 열리면 읽어서 후보로 넣어요.
const KEY = 'fa.compare.ids';
export const CMP_EVT = 'fa-cmp';
export const MAX = 4;

export function loadCandidates(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}
export function saveCandidates(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)));
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(CMP_EVT));
}
export const addCandidate = (id: string) => {
  const cur = loadCandidates();
  if (!cur.includes(id)) saveCandidates([...cur, id]);
};
export const setCandidates = (ids: string[]) => saveCandidates(ids);
