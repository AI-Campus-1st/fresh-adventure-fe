// 목표 원가와 한도 (BUSINESS_ANALYTICS v0.19 §5.2.1) and KAMIS 도매가 24개월 비교 (§5.5.2), from be #41 (main #194).
// Every number and sentence is the server's: `target_margin`, `kamis_history` and their `notes`. The screen only places
// them, hides the discount limits while 행사가 is shown (BUSINESS_ANALYTICS v0.18 §5.2.1), and never computes (CLAUDE.md).
import { InfoTitle } from '../../components/common/InfoTitle';
import type { HistoryMonth, KamisHistory, NoteKey, Simulation } from '../../services/api/simulationTypes';
import { pct, unitWord, won, wonK } from './labels';

const note = (s: Simulation, key: NoteKey) => s.notes.find((n) => n.key === key)?.text ?? null;

/**
 * 목표 원가 block: shown whenever the MD typed a 목표 마진, also before 매입가 (the server then gives only 목표 원가). With
 * 매입가 it adds the gap to the quote, the lowest selling price, and the discount and advertising limits.
 * `promo`: the answer is for 행사가, so the discount limits (a cut from 정가) are left out.
 */
export function TargetCost({ sim, promo = false, beforeQuote = false }: { sim: Simulation; promo?: boolean; beforeQuote?: boolean }) {
  const t = sim.target_margin;
  if (!t) return null;
  const u = unitWord(sim.base_unit);
  const hasQuote = !beforeQuote && typeof sim.assumptions.purchase_price.value === 'number' && sim.status === 'available';
  const rows: Array<[string, string | null, string | null]> = [];
  if (hasQuote) {
    if (t.min_selling_price !== null) rows.push(['최저 판매가', `${won(t.min_selling_price)}/${u}`, '목표 마진을 맞추는 가장 낮은 판매가']);
    if (!promo) {
      rows.push([
        '할인 한도 (목표 마진)',
        t.discount_limit_pct === null ? null : pct(t.discount_limit_pct),
        t.discount_limit_pct === null ? note(sim, 'target_discount') : '광고비를 쓰지 않을 때',
      ]);
      rows.push([
        '할인 한도 (손해 안 보는 선)',
        t.break_even_discount_limit_pct === null ? null : pct(t.break_even_discount_limit_pct),
        t.break_even_discount_limit_pct === null ? note(sim, 'target_discount_no_loss') : '광고비를 쓰지 않을 때',
      ]);
    }
    rows.push([
      '광고비 한도',
      t.ad_limit === null ? null : `${won(t.ad_limit)}${t.ad_limit_pct === null ? '' : ` (매출의 ${pct(t.ad_limit_pct)})`}`,
      t.ad_limit === null ? note(sim, 'target_ad') : '할인하지 않을 때',
    ]);
  }
  const limits = promo ? null : note(sim, 'target_limits');
  const notAdvice = note(sim, 'target_not_advice');
  return (
    <section className="sim-target" aria-label="목표 원가">
      {/* 12/31 혜인: 할인·광고비 한도 읽는 법(target_limits)은 제목 옆 ⓘ로. '권하는 뜻 아님'(not_advice)은 늘 보여요. */}
      {limits && t.status !== 'na' && rows.length > 0 ? (
        <InfoTitle
          as="h2"
          title={
            <>
              목표 원가 <small>(살 수 있는 최고 매입가)</small>
            </>
          }
          label="한도 읽는 법 보기"
          info={limits}
        />
      ) : (
        <h2>
          목표 원가 <small>(살 수 있는 최고 매입가)</small>
        </h2>
      )}
      {t.status === 'na' ? (
        <p className="sim-na">{t.na_reason}</p>
      ) : (
        <>
          {/* 12/31 혜인: 서버 문장(target_cost)에 같은 숫자가 있으면 큰 숫자는 빼요 */}
          {t.max_purchase_price !== null && !note(sim, 'target_cost') && (
            <p className="sim-target__num">
              {won(t.max_purchase_price)}
              <span>/{u}</span>
            </p>
          )}
          {note(sim, 'target_cost') && <p className="sim-target__say">{note(sim, 'target_cost')}</p>}
          {hasQuote && note(sim, 'target_gap') && <p className="sim-target__gap">{note(sim, 'target_gap')}</p>}
          {rows.length > 0 && (
            <dl className="sim-target__rows">
              {rows.map(([label, value, sub]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {value !== null && <b>{value}</b>}
                    {sub && <span>{sub}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {promo && hasQuote && <p className="sim-foot">행사가를 볼 때는 할인 한도를 보여 주지 않아요. 할인 한도는 정가 기준이에요.</p>}
          {rows.length > 0 ? notAdvice && <p className="sim-foot">{notAdvice}</p> : (limits || notAdvice) && (
            <p className="sim-foot">
              {limits} {notAdvice}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** "2024-12" … "2026-11": the calendar months of the window, so a month without a price stays an empty cell. */
export function windowMonths(from: string, to: string): string[] {
  const idx = (ym: string) => {
    const [y = 0, m = 1] = ym.split('-').map(Number);
    return y * 12 + m - 1;
  };
  const out: string[] = [];
  for (let i = idx(from); i <= idx(to); i++) out.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  return out;
}

const COMPARE_WORD: Record<HistoryMonth['compare'], string> = {
  lower: '도매가가 매입가보다 낮은 달',
  equal: '같은 달',
  higher: '도매가가 매입가보다 높은 달',
};

/**
 * 12/31 혜인: KAMIS 달별 칸. 도매가가 있는 달만, 시간 순서로, 칸마다 월·가격을 글자로. 달이 끊기면(출하 없는 달) 줄을 나눠요.
 * 칸 색은 서버의 `compare` 그대로 (매입가보다 싼 달 = 진한 바탕). 빈 달은 칸을 만들지 않아요.
 */
function HistChips({ h, u }: { h: KamisHistory; u: string }) {
  const idx = (ym: string) => {
    const [y = 0, m = 1] = ym.split('-').map(Number);
    return y * 12 + m - 1;
  };
  const rows = [...h.rows].sort((p, q) => idx(p.ym) - idx(q.ym));
  const groups: HistoryMonth[][] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    const prev = last?.[last.length - 1];
    if (last && prev && idx(r.ym) - idx(prev.ym) === 1) last.push(r);
    else groups.push([r]);
  }
  return (
    <div className="sim-hchips">
      {groups.map((g) => (
        <ol key={g[0]!.ym} className="sim-hchips__row">
          {g.map((r) => (
            <li key={r.ym} className={r.compare} title={COMPARE_WORD[r.compare]}>
              <span>{r.ym.slice(2)}</span>
              <b>
                {wonK(Math.round(r.price))}
                <small>/{u}</small>
              </b>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

/**
 * 24개월 비교: one cell per calendar month, toned by the server's `compare`; months without a price are blank, never
 * filled. Counts and sentences are the server's (`months_*`, `kamis_history_*` notes).
 */
export function KamisHistoryStrip({ sim }: { sim: Simulation }) {
  const h: KamisHistory | null | undefined = sim.kamis_history;
  if (!h) return null;
  const u = unitWord(sim.base_unit);
  const pv = sim.assumptions.purchase_price.value;
  const mine = typeof pv === 'number' ? pv : typeof pv === 'string' && pv.trim() !== '' && !Number.isNaN(Number(pv)) ? Number(pv) : null;
  return (
    <section className="sim-hist" aria-label="KAMIS 도매가 24개월 비교">
      <div className="sim-vh">
        <h2>KAMIS 도매가 24개월과 비교</h2>
        <span className="small">
          {h.from_ym} ~ {h.to_ym}
        </span>
      </div>
      {h.status === 'na' ? (
        <p className="sim-na">{h.na_reason}</p>
      ) : (
        <>
          {note(sim, 'kamis_history_result') && <p className="sim-hist__say">{note(sim, 'kamis_history_result')}</p>}
          <HistChips h={h} u={u} />
          <ul className="sim-hist__legend">
            <li>
              <i className="lower" />
              {mine === null ? COMPARE_WORD.lower : `내 매입가 ${wonK(mine)}보다 싼 달`}
            </li>
            <li>
              <i className="higher" />
              {mine === null ? COMPARE_WORD.higher : '비싼 달'}
            </li>
          </ul>
          {/* 12/31 혜인: 최저·최고는 점 그래프에서 보여서 kamis_history_range 줄은 빼요 (점에 마우스를 대면 값) */}
          <p className="sim-foot">
            {note(sim, 'kamis_history')} {note(sim, 'kamis_history_mixed')}
          </p>
        </>
      )}
    </section>
  );
}
