// 목표 원가와 한도 (BUSINESS_ANALYTICS v0.19 §5.2.1) and KAMIS 도매가 24개월 비교 (§5.5.2), from be #41 (main #194).
// Every number and sentence is the server's: `target_margin`, `kamis_history` and their `notes`. The screen only places
// them, hides the discount limits while 행사가 is shown (BUSINESS_ANALYTICS v0.18 §5.2.1), and never computes (CLAUDE.md).
import { InfoTitle } from '../../components/common/InfoTitle';
import type { HistoryMonth, KamisHistory, NoteKey, Simulation } from '../../services/api/simulationTypes';
import { useMemo } from 'react';
import { EChart } from '../../components/charts/EChart';
import type { ChartOption } from '../../components/charts/options';
import { CHART } from '../../components/charts/theme';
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

const BAR_COLOR: Record<HistoryMonth['compare'], string> = { lower: '#3cc9a3', equal: '#9bdcc8', higher: '#cfd8e3' };

/**
 * 1/2 혜인: 달별 칸 24개 대신 작은 막대 그래프(① 목표 원가·계산 화면 같이). 막대 = KAMIS 달 도매가(서버 rows), 점선 = 목표 원가,
 * 막대 색 = 서버 `compare` 그대로(싼 달만 민트). 값이 없는 달은 빈 자리로 남겨요. 달별 금액은 마우스를 대면 보여요.
 */
function HistBars({ h, u, mine, mineLabel }: { h: KamisHistory; u: string; mine: number | null; mineLabel: string }) {
  const option = useMemo<ChartOption>(() => {
    const months = windowMonths(h.from_ym, h.to_ym);
    const by = new Map(h.rows.map((r) => [r.ym, r]));
    const last = months.length - 1;
    return {
      animation: false,
      grid: { left: 4, right: 4, top: 10, bottom: 22, containLabel: false },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (ps: unknown) => {
          const p = (Array.isArray(ps) ? ps[0] : ps) as { dataIndex: number } | undefined;
          const r = p ? by.get(months[p.dataIndex]!) : undefined;
          if (!p || !r) return `${months[p?.dataIndex ?? 0] ?? ''} · 값 없음`;
          return `${r.ym} · ${won(Math.round(r.price))}/${u}<br/>${mine === null ? COMPARE_WORD[r.compare] : r.compare === 'lower' ? `${mineLabel}보다 싸요` : r.compare === 'equal' ? `${mineLabel}와 같아요` : `${mineLabel}보다 비싸요`}`;
        },
      },
      xAxis: {
        type: 'category',
        data: months.map((m) => m.slice(2)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: CHART.grid } },
        axisLabel: { color: CHART.axisText, fontSize: 11, interval: (i: number) => i === 0 || i === last || i % 6 === 0 },
      },
      yAxis: { type: 'value', show: false, min: 0 },
      series: [
        {
          type: 'bar',
          barCategoryGap: '28%',
          data: months.map((m) => {
            const r = by.get(m);
            return r ? { value: Math.round(r.price), itemStyle: { color: BAR_COLOR[r.compare], borderRadius: [3, 3, 0, 0] } } : null;
          }),
        },
        ...(mine === null
          ? []
          : [
              {
                type: 'line' as const,
                data: months.map(() => mine),
                symbol: 'none',
                silent: true,
                tooltip: { show: false },
                lineStyle: { color: '#0f6b50', width: 1.5, type: 'dashed' as const },
                z: 5,
              },
            ]),
      ],
    } as ChartOption;
  }, [h, u, mine, mineLabel]);
  return (
    <div className="sim-hbars">
      <EChart option={option} height={120} />
      <ul className="sr-only">
        {h.rows.map((r) => (
          <li key={r.ym}>
            {r.ym} {won(Math.round(r.price))}/{u} {COMPARE_WORD[r.compare]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function KamisHistoryStrip({ sim, mineLabel = '내 매입가', compact = false, heading = '견적 단가를 시세와 비교하기' }: { sim: Simulation; mineLabel?: string; compact?: boolean; heading?: string }) {
  const h: KamisHistory | null | undefined = sim.kamis_history;
  if (!h) return null;
  const u = unitWord(sim.base_unit);
  const pv = sim.assumptions.purchase_price.value;
  const mine = typeof pv === 'number' ? pv : typeof pv === 'string' && pv.trim() !== '' && !Number.isNaN(Number(pv)) ? Number(pv) : null;
  const sayRaw = note(sim, 'kamis_history_result');
  const say = sayRaw && mineLabel !== '내 매입가' ? sayRaw.replace('입력한 매입가', mineLabel) : sayRaw;
  const foot = [note(sim, 'kamis_history'), note(sim, 'kamis_history_mixed')].filter(Boolean).join(' ');
  // 1/2 혜인: ① 오른쪽 칸(compact)은 서버 개수로 짧은 결론 한 줄, 긴 문장과 안내는 ⓘ 안으로.
  const lead =
    compact && h.status !== 'na' && mine !== null
      ? h.months_lower === 0
        ? <>KAMIS 값 있는 {h.months_with_price}개월 동안 <b className="neg">{mineLabel}보다 싼 달이 없었어요</b></>
        : <>KAMIS 값 있는 {h.months_with_price}개월 중 <b className="pos">{h.months_lower}개월</b>이 {mineLabel}보다 쌌어요</>
      : null;
  return (
    <section className="sim-hist" aria-label="KAMIS 도매가 24개월 비교">
      <div className="sim-vh">
        {compact && (say || foot) ? (
          <InfoTitle
            as="h2"
            title={
              <>
                {heading} <small className="sim-h2sub">KAMIS 도매가 24개월</small>
              </>
            }
            label="비교 설명 보기"
            info={
              <>
                {say}
                {say && foot && <br />}
                {foot}
              </>
            }
          />
        ) : (
          <h2>
            {heading} <small className="sim-h2sub">KAMIS 도매가 24개월</small>
          </h2>
        )}
        <span className="small">
          {h.from_ym} ~ {h.to_ym}
        </span>
      </div>
      {h.status === 'na' ? (
        <p className="sim-na">{h.na_reason}</p>
      ) : (
        <>
          {lead ? <p className="sim-lead">{lead}</p> : say && <p className="sim-hist__say">{say}</p>}
          <HistBars h={h} u={u} mine={mine} mineLabel={mineLabel} />
          <ul className="sim-hist__legend">
            <li>
              <i className="lower" />
              {mine === null ? COMPARE_WORD.lower : `${mineLabel} ${wonK(mine)}보다 싼 달`}
            </li>
            <li>
              <i className="higher" />
              {mine === null ? COMPARE_WORD.higher : '비싼 달'}
            </li>
            {mine !== null && (
              <li>
                <i className="line" />
                {mineLabel} {wonK(mine)}
              </li>
            )}
          </ul>
          {/* 12/31 혜인: 최저·최고는 점 그래프에서 보여서 kamis_history_range 줄은 빼요 (점에 마우스를 대면 값) */}
          {!compact && <p className="sim-foot">{foot}</p>}
        </>
      )}
    </section>
  );
}
