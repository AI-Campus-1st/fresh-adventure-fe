// Report 마케팅 분석: one season band per item (C5 `variant: 'band'`, `bare`) and one legend and caption under them
// (`SeasonBandLegend`, fe #69), DESIGN §8.5 and §14.6. The report sends only item IDs; the page reads the current
// shipping season (/items) and interest start (/items/{id}/onset, MK02) for each band (fe #64, 김한승).
// Caption period = the seasonality calendar's last 12 months, taken from the first item's price index, so the band
// and the calendar say the same period. The report `as_of` line goes under the caption (DESIGN §14.6 v0.7.7).
import { useMemo, type ReactNode } from 'react';
import {
  SeasonBandLegend,
  SeasonalityCalendar,
  lastTwelvePriceCells,
  toSeasonalityCalendar,
  type ItemsResponse,
  type OnsetResponse,
  type PriceIndexMonthlyResponse,
  type SeasonalityCalendarProps,
} from '../../components/charts';
import { useApi, useApiMany, type Loaded } from '../../hooks/useApi';

interface Props {
  itemIds: string[];
  items: Loaded<ItemsResponse>;
  /** Under the shared caption: the report `as_of` line (refreshed note). */
  asOfLine?: ReactNode;
  /** False inside the report's numbered 마케팅 분석 section, which has its own title. */
  heading?: boolean;
}

type Band = { ok: true; props: SeasonalityCalendarProps } | { ok: false; itemId: string; message: string };

export function ReportBands({ itemIds, items, asOfLine, heading = true }: Props) {
  const onsetPaths = useMemo(() => itemIds.map((id) => `/items/${encodeURIComponent(id)}/onset`), [itemIds]);
  const onsets = useApiMany<OnsetResponse>(onsetPaths);
  const first = itemIds[0];
  const index = useApi<PriceIndexMonthlyResponse>(first ? `/items/${encodeURIComponent(first)}/price-index/monthly` : null);

  const it = items.state === 'ok' ? items.body : null;
  const period = useMemo(() => {
    if (index.state !== 'ok') return null;
    try {
      return lastTwelvePriceCells(index.body).period;
    } catch {
      return null;
    }
  }, [index]);
  const onsetsDone = onsetPaths.every((p) => {
    const s = onsets.get(p)?.state;
    return s === 'ok' || s === 'error';
  });

  const bands = useMemo<Band[] | null>(() => {
    if (!it || !period || !onsetsDone) return null;
    return itemIds.map((id, i) => {
      const item = it.data.find((x) => x.item_id === id);
      if (!item) return { ok: false, itemId: id, message: '품목 목록에 없는 품목이에요.' };
      const on = onsets.get(onsetPaths[i]!);
      const onset = on?.state === 'ok' && on.body.data.item_id === id ? on.body : null;
      try {
        return {
          ok: true,
          props: toSeasonalityCalendar(
            { item, itemsMeta: it.meta, ...(onset ? { onset: onset.data, onsetMeta: onset.meta } : {}) },
            { variant: 'band', period, testId: `report-band-${id}` },
          ),
        };
      } catch (e) {
        return { ok: false, itemId: id, message: e instanceof Error ? e.message : String(e) };
      }
    });
  }, [it, period, onsetsDone, itemIds, onsets, onsetPaths]);

  if (!itemIds.length) return null;
  const failed = items.state === 'error' || index.state === 'error';
  const drawn = bands?.filter((b): b is Extract<Band, { ok: true }> => b.ok) ?? [];
  return (
    <section className="rs-block rp-bands" data-testid="report-bands">
      {heading && <h3>마케팅 분석</h3>}
      {failed ? (
        <p className="load-error">시즌 띠를 불러오지 못했어요.</p>
      ) : !bands ? (
        <p className="muted small">시즌 띠를 불러오는 중…</p>
      ) : (
        <>
          {bands.map((b) =>
            b.ok ? (
              <div key={b.props.itemId} className="rp-band">
                <span className="rp-band__name">{b.props.name}</span>
                <SeasonalityCalendar {...b.props} bare />
              </div>
            ) : (
              <p key={b.itemId} className="load-error">
                {b.itemId} 시즌 띠를 그리지 못했어요. ({b.message})
              </p>
            ),
          )}
          {drawn[0] && <SeasonBandLegend meta={drawn[0].props.meta} testId="report-band-legend" />}
          {asOfLine}
          {onsetPaths.some((p) => onsets.get(p)?.state === 'error') && (
            <p className="muted small">일부 품목의 관심 시작 줄을 불러오지 못했어요.</p>
          )}
        </>
      )}
    </section>
  );
}
