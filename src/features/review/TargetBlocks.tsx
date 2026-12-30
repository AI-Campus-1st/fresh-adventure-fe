// 목표 원가와 한도 (BUSINESS_ANALYTICS v0.19 §5.2.1) and KAMIS 도매가 24개월 비교 (§5.5.2), from be #41 (main #194).
// Every number and sentence is the server's: `target_margin`, `kamis_history` and their `notes`. The screen only places
// them, hides the discount limits while 행사가 is shown (BUSINESS_ANALYTICS v0.18 §5.2.1), and never computes (CLAUDE.md).
import type { HistoryMonth, KamisHistory, NoteKey, Simulation } from '../../services/api/simulationTypes';
import { pct, unitWord, won, wonK } from './labels';

const note = (s: Simulation, key: NoteKey) => s.notes.find((n) => n.key === key)?.text ?? null;

/**
 * 목표 원가 block: shown whenever the MD typed a 목표 마진, also before 매입가 (the server then gives only 목표 원가). With
 * 매입가 it adds the gap to the quote, the lowest selling price, and the discount and advertising limits.
 * `promo`: the answer is for 행사가, so the discount limits (a cut from 정가) are left out.
 */
export function TargetCost({ sim, promo = false }: { sim: Simulation; promo?: boolean }) {
  const t = sim.target_margin;
  if (!t) return null;
  const u = unitWord(sim.base_unit);
  const hasQuote = typeof sim.assumptions.purchase_price.value === 'number' && sim.status === 'available';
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
      <h2>
        목표 원가 <small>(살 수 있는 최고 매입가)</small>
      </h2>
      {t.status === 'na' ? (
        <p className="sim-na">{t.na_reason}</p>
      ) : (
        <>
          {t.max_purchase_price !== null && (
            <p className="sim-target__num">
              {won(t.max_purchase_price)}
              <span>/{u}</span>
            </p>
          )}
          {note(sim, 'target_cost') && <p className="sim-target__say">{note(sim, 'target_cost')}</p>}
          {note(sim, 'target_gap') && <p className="sim-target__gap">{note(sim, 'target_gap')}</p>}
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
          {(limits || notAdvice) && (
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
 * 24개월 비교: one cell per calendar month, toned by the server's `compare`; months without a price are blank, never
 * filled. Counts and sentences are the server's (`months_*`, `kamis_history_*` notes).
 */
export function KamisHistoryStrip({ sim }: { sim: Simulation }) {
  const h: KamisHistory | null | undefined = sim.kamis_history;
  if (!h) return null;
  const u = unitWord(sim.base_unit);
  const byYm = new Map(h.rows.map((r) => [r.ym, r]));
  const legend: Array<[HistoryMonth['compare'], number]> = [
    ['lower', h.months_lower],
    ['equal', h.months_equal],
    ['higher', h.months_higher],
  ];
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
          <ol className="sim-hist__strip">
            {windowMonths(h.from_ym, h.to_ym).map((ym) => {
              const r = byYm.get(ym);
              const label = r ? `${ym} ${wonK(r.price)}/${u} · ${COMPARE_WORD[r.compare]}` : `${ym} 도매가 없음`;
              return <li key={ym} className={r ? r.compare : 'none'} title={label} aria-label={label} />;
            })}
          </ol>
          <ul className="sim-hist__legend">
            {legend.map(([k, n]) => (
              <li key={k}>
                <i className={k} />
                {COMPARE_WORD[k]} {n}개월
              </li>
            ))}
          </ul>
          {note(sim, 'kamis_history_range') && <p className="sim-hist__range">{note(sim, 'kamis_history_range')}</p>}
          <p className="sim-foot">
            {note(sim, 'kamis_history')} {note(sim, 'kamis_history_mixed')}
          </p>
        </>
      )}
    </section>
  );
}
