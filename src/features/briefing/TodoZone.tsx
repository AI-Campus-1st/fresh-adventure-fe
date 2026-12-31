// 이어서 할 일 (캔버스 시안 Home): 질문하기 아래, 보류한 검토·견적 기다리는 검토가 있을 때만 보여요.
// 없으면 처음 온 사람에게 '딸기 예시로 둘러보기'를 보여 줘요. 목업: 이 브라우저 localStorage에 남은 도입 검토만 읽어요.
import { toHash } from '../../app/router';
import { useApi } from '../../hooks/useApi';
import type { ItemsBody } from '../../services/api/intelTypes';
import type { Flow } from '../review/flow';
import { accountPrefix, goLogin, useLogin } from '../auth/login';
import type { SavedRecord } from '../review/RecordStep';
import { startTour, TOUR_ITEM } from '../tour/TourBar';

interface Todo {
  itemId: string;
  kind: 'hold' | 'waiting';
  text: string;
  sub: string;
}

export function readTodos(): Todo[] {
  const out: Todo[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) ?? '';
    const pre = accountPrefix('fa.review.records.'); // 계정마다 따로
    const rec = k.startsWith(pre) ? [k, k.slice(pre.length)] : null;
    if (rec) {
      const list = JSON.parse(localStorage.getItem(k) ?? '[]') as SavedRecord[];
      const last = list[0];
      if (last?.decision === 'hold')
        out.push({
          itemId: rec[1] ?? '',
          kind: 'hold',
          text: `${last.supplierName} ${last.price.toLocaleString('ko-KR')}원${last.condition ? ` → ${last.condition}면 다시 검토` : ''}`,
          sub: `${last.at} 보류 · 기준·비용 저장됨`,
        });
    }
    const fl = k.match(/^fa\.review\.flow\.(.+)$/);
    if (fl) {
      const f = JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<Flow>;
      const waiting = (f.requested ?? []).filter((id) => !f.quotes?.[id]);
      if (waiting.length)
        out.push({
          itemId: fl[1] ?? '',
          kind: 'waiting',
          text: `${waiting.length}곳에 견적 요청 보냄`,
          sub: '회신 오면 ④에서 이어서',
        });
    }
  }
  return out;
}

export function TodoZone() {
  const items = useApi<ItemsBody>('/items');
  const name = (id: string) => (items.state === 'ok' ? items.body.data.find((i) => i.item_id === id)?.item_name_ko : null) ?? id;
  const loggedIn = useLogin();
  let todos: Todo[] = [];
  try {
    todos = readTodos();
  } catch {
    todos = [];
  }
  if (todos.length && !loggedIn) {
    return (
      <section className="todo" aria-label="이어서 할 일">
        <div className="todo__row">
          <div>
            <span>
              <strong>이어서 할 일 {todos.length}건</strong> · 로그인하면 보여요
            </span>
          </div>
          <button type="button" className="btn primary" onClick={() => goLogin('save')}>
            로그인
          </button>
        </div>
      </section>
    );
  }
  if (!todos.length) {
    return (
      <section className="todo todo--first" aria-label="처음 왔을 때">
        <div className="todo__row">
          <div>
            <span>
              <strong>딸기 예시로 둘러보기</strong> · 딸기 상품 인텔리전스(실제 시세)에서 시작해 도입 검토 → 보류 → 다시 검토까지 따라가요. 시장 값은 실제,
              판매가·견적·공급사는 예시 데이터예요.
            </span>
          </div>
          <a className="btn" href={toHash('intel', TOUR_ITEM)} onClick={startTour}>
            예시로 시작
          </a>
        </div>
      </section>
    );
  }
  return (
    <section className="todo" aria-label="이어서 할 일">
      <strong>이어서 할 일 {todos.length}건</strong>
      {todos.map((t) => (
        <div key={`${t.itemId}-${t.kind}`} className="todo__row">
          <div>
            <span>
              <strong>
                {name(t.itemId)} · {t.kind === 'hold' ? '보류' : '견적 기다리는 중'}
              </strong>{' '}
              · {t.text}
            </span>
            <small>{t.sub}</small>
          </div>
          {t.kind === 'hold' ? (
            <a className="btn primary" href={toHash('review', t.itemId, 'recheck')}>
              새 견적 넣기
            </a>
          ) : (
            <a className="btn" href={toHash('review', t.itemId, 'request')}>
              받은 견적 넣기
            </a>
          )}
        </div>
      ))}
    </section>
  );
}
