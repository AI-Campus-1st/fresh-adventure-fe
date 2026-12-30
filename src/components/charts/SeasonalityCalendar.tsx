// C5 SeasonalityCalendar — 1–12 month calendar (CHART_INTERFACE §4 C5, DESIGN v0.6 §8.5).
// calendar: rows 관심 시작 (when MK02 is connected) · 출하 · 가격 (최근 12개월, same cells and colours as C3).
// band (sourcing report): one row of 12, lime = shipping month, brown = interest start month, half and half when both;
// no interest start (MK02 na) = one grey line under the band.
// Only values already fixed are shown; nothing is computed here. No arrow or sentence links interest and shipping.

import { DEFAULT_HEATMAP_BREAKS, INTEREST_NA_LABEL } from './adapters';
import { ChartFrame } from './ChartFrame';
import { captionText } from './display';
import { HeatLegend } from './HeatLegend';
import { heatCellClass, heatCellText } from './PriceIndexHeatmap';
import type { ChartSourceMeta, SeasonalityCalendarProps } from './types';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const BASIS_LABEL = { shopping: '쇼핑', search: '검색' } as const; // MK02 basis: shopping clicks or search

function onsetText(p: SeasonalityCalendarProps): string | null {
  const i = p.interest;
  if (i.status !== 'available') return null;
  return `${p.name} · 예년 관심이 오르기 시작하는 때 ${i.onsetMonth}월 ${i.weekLabel}쯤 (${BASIS_LABEL[i.basis]} 기준)`;
}

function Band(props: SeasonalityCalendarProps) {
  const ship = new Set(props.shipping.months);
  const onsetMonth = props.interest.status === 'available' ? props.interest.onsetMonth : null;
  const onset = onsetText(props);
  return (
    <div className="fa-scroll">
      <table className="fa-season fa-season--band">
        <caption className="fa-sr">{props.ariaLabel}</caption>
        <thead>
          <tr>
            {MONTHS.map((m) => (
              <th scope="col" key={m}>
                {m}월
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {MONTHS.map((m) => {
              const shipping = ship.has(m);
              const start = onsetMonth === m;
              const parts = [shipping ? `${m}월 출하` : null, start ? onset : null].filter((t): t is string => Boolean(t));
              const cls = start && shipping ? 'fa-sb-both' : start ? 'fa-sb-onset' : shipping ? 'fa-sb-ship' : '';
              return (
                <td
                  key={m}
                  className={`fa-season__cell ${cls}`}
                  title={parts.join(' · ') || undefined}
                  data-month={m}
                  data-shipping={shipping}
                  data-onset={start}
                >
                  {parts.length > 0 && <span className="fa-sr">{parts.join(' · ')}</span>}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
      {props.interest.status === 'na' && (
        // No interest start (무·양파): one grey line under the band, same sentence as the calendar; no hatching or
        // warning. Visible text, not a tooltip, so it stays in the downloaded report (fe #64, 지혜인).
        <p className="fa-season__note" title={props.interest.naReason} data-status="na">
          {`관심 시작: ${INTEREST_NA_LABEL}`}
        </p>
      )}
    </div>
  );
}

function Calendar(props: SeasonalityCalendarProps) {
  const breaks = props.breaks ?? DEFAULT_HEATMAP_BREAKS;
  const ship = new Set(props.shipping.months);
  const { interest, shipping } = props;
  const onset = onsetText(props);
  const priceByMonth = new Map((props.price ?? []).map((c) => [c.month, c]));
  return (
    <div className="fa-scroll">
      <table className="fa-season">
        <caption className="fa-sr">{props.ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col" className="fa-season__name">
              <span className="fa-sr">구분</span>
            </th>
            {MONTHS.map((m) => (
              <th scope="col" key={m}>
                {m}월
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {interest.status !== 'pending' && (
            <tr data-row="interest">
              <th scope="row" className="fa-season__name">
                관심 시작
              </th>
              {interest.status === 'na' ? (
                // Normal gap (무·양파): one text cell, no hatching, no warning (DESIGN §16.2)
                <td className="fa-season__text" colSpan={12} title={interest.naReason} data-status="na">
                  {INTEREST_NA_LABEL}
                </td>
              ) : (
                MONTHS.map((m) =>
                  m === interest.onsetMonth ? (
                    <td key={m} className="fa-season__cell fa-sc-onset" title={onset ?? undefined} data-month={m} data-onset="true">
                      {interest.weekLabel}
                      <span className="fa-sr"> · {onset}</span>
                    </td>
                  ) : (
                    <td key={m} className="fa-season__cell" data-month={m} />
                  ),
                )
              )}
            </tr>
          )}
          {!!props.holidays?.length && (
            <tr data-row="holiday">
              <th scope="row" className="fa-season__name">
                명절
              </th>
              {MONTHS.map((m) => {
                const h = props.holidays!.filter((x) => x.month === m);
                return h.length ? (
                  <td key={m} className="fa-season__cell fa-sc-holiday" title={h.map((x) => `${x.label} ${x.date}`).join(' · ')} data-month={m} data-holiday="true">
                    {h.map((x) => x.label).join('·')}
                  </td>
                ) : (
                  <td key={m} className="fa-season__cell" data-month={m} />
                );
              })}
            </tr>
          )}
          <tr data-row="shipping">
            <th scope="row" className="fa-season__name">
              출하
            </th>
            {shipping.status === 'na' ? (
              <td className="fa-season__text" colSpan={12} data-status="na">
                -{shipping.naReason ? ` (${shipping.naReason})` : ''}
              </td>
            ) : (
              MONTHS.map((m) =>
                ship.has(m) ? (
                  <td key={m} className="fa-season__cell fa-sc-ship" title={`${props.name} · ${m}월 출하`} data-month={m} data-shipping="true">
                    <span className="fa-sr">{m}월 출하</span>
                  </td>
                ) : (
                  <td key={m} className="fa-season__cell" data-month={m} data-shipping="false" />
                ),
              )
            )}
          </tr>
          <tr data-row="price">
            <th scope="row" className="fa-season__name">
              가격 <span className="fa-season__sub">최근 12개월</span>
            </th>
            {MONTHS.map((m) => {
              const cell = priceByMonth.get(m);
              if (!cell) return <td key={m} className="fa-season__cell" data-month={m} />;
              const text = heatCellText(cell); // carries the year: one row mixes two years
              return (
                <td
                  key={m}
                  className={`fa-season__cell fa-heatmap__cell ${heatCellClass(cell, breaks)}`}
                  title={text}
                  data-month={m}
                  data-ym={cell.ym}
                  data-status={cell.status}
                  data-value={cell.indexPct ?? ''}
                >
                  <span className="fa-sr">{text}</span>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function SeasonalityCalendar(props: SeasonalityCalendarProps) {
  const band = props.variant === 'band';
  const showOnset = props.interest.status === 'available';
  const legend = band ? (
    <BandLegend showOnset={showOnset} />
  ) : (
    <p className="fa-legend">
      {showOnset && (
        <span className="fa-legend__item">
          <i className="fa-sw fa-sc-onset" aria-hidden="true" />
          예년에 관심이 오르기 시작하는 주
        </span>
      )}
      <span className="fa-legend__item">
        <i className="fa-sw fa-sc-ship" aria-hidden="true" />
        출하되는 달
      </span>
      <span className="fa-legend__item">
        <HeatLegend breaks={props.breaks ?? DEFAULT_HEATMAP_BREAKS} short />
      </span>
    </p>
  );
  const bare = band && props.bare === true;
  return (
    <ChartFrame
      meta={props.meta}
      ariaLabel={props.ariaLabel}
      testId={props.testId}
      evidence={props.evidence}
      legend={bare ? undefined : legend}
      hideCaption={bare}
    >
      {band ? <Band {...props} /> : <Calendar {...props} />}
    </ChartFrame>
  );
}

/** Band legend: shipping always; interest start and both when `showOnset` (the item has a start, or the shared legend). */
function BandLegend({ showOnset }: { showOnset: boolean }) {
  return (
    <p className="fa-legend">
      <span className="fa-legend__item">
        <i className="fa-sw fa-sb-ship" aria-hidden="true" />
        출하되는 달
      </span>
      {showOnset && (
        <>
          <span className="fa-legend__item">
            <i className="fa-sw fa-sb-onset" aria-hidden="true" />
            관심이 오르기 시작하는 달
          </span>
          <span className="fa-legend__item">
            <i className="fa-sw fa-sb-both" aria-hidden="true" />
            둘 다
          </span>
        </>
      )}
    </p>
  );
}

export interface SeasonBandLegendProps {
  /** Caption source: the `meta` of the bands above (same `/items` and `/onset` sources and period). */
  meta: ChartSourceMeta;
  testId?: string;
}

/**
 * One legend and caption under a stack of `bare` season bands (report, DESIGN §14.6, fe #64). Always the three band
 * items, even when some rows (무·양파) have no interest start; same caption text as a single band.
 */
export function SeasonBandLegend(props: SeasonBandLegendProps) {
  return (
    <div className="fa-season-legend" data-testid={props.testId}>
      <BandLegend showOnset />
      <p className="fa-chart__caption">{captionText(props.meta)}</p>
      {props.meta.notes?.map((n) => (
        <p key={n} className="fa-chart__note">
          {n}
        </p>
      ))}
    </div>
  );
}
