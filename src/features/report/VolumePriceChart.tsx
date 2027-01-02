// 리포트 비즈니스 분석: 월별 도매 거래량(막대, 왼쪽 축)과 월별 도매 가격(선, 오른쪽 축)을 한 그래프에 겹쳐요 (1/2 혜인,
// 민지 fe #101 브리핑 카드처럼 두 지표를 한 그림에). 값은 인텔 C1·C2 어댑터가 만든 그대로예요(새 계산 없음).
// 가격 품종이 여러 개면 첫 품종 선만 그리고 이름을 범례에 적어요. 가격 자료가 띄엄띄엄이면 거래량만 그리고 한 줄로 알려요.
import { useMemo } from 'react';
import { ChartFrame } from '../../components/charts/ChartFrame';
import { EChart } from '../../components/charts/EChart';
import type { ChartOption } from '../../components/charts/options';
import { CHART, PALETTE } from '../../components/charts/theme';
import type { MonthlyPriceLineProps, MonthlyVolumeLineProps } from '../../components/charts';

const ym = (s: string) => `${s.slice(2, 4)}.${Number(s.slice(5))}`;
const NF = new Intl.NumberFormat('ko-KR');

export function VolumePriceChart({
  volume,
  price,
  priceNote,
  slot = 0,
  height = 230,
}: {
  volume: MonthlyVolumeLineProps | null;
  price: MonthlyPriceLineProps | null;
  /** 가격 선을 못 그릴 때 한 줄 (자료가 띄엄띄엄 등). */
  priceNote?: string | null;
  slot?: number;
  height?: number;
}) {
  const vs = volume?.series[0] ?? null;
  const ps = price?.series[0] ?? null;
  const months = (vs ?? ps)?.points.map((p) => p.ym) ?? [];
  const option = useMemo<ChartOption>(() => {
    const priceBy = new Map((ps?.points ?? []).map((p) => [p.ym, p.value]));
    const series: NonNullable<ChartOption['series']> = [];
    if (vs)
      series.push({
        type: 'bar',
        name: '거래량 (톤)',
        data: vs.points.map((p) => p.value),
        // 막대는 품목 색을 옅게(선보다 뒤로), 너무 흐리지 않게 35%.
        itemStyle: { color: PALETTE[slot % 4], opacity: 0.35, borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 14,
      });
    if (ps)
      series.push({
        type: 'line',
        name: `가격 (${price!.unitLabel}${price!.series.length > 1 ? ` · ${ps.name}` : ''})`,
        yAxisIndex: vs ? 1 : 0,
        data: months.map((m) => priceBy.get(m) ?? null),
        connectNulls: false,
        showSymbol: false,
        lineStyle: { width: CHART.lineWidth, color: PALETTE[slot % 4] },
        itemStyle: { color: PALETTE[slot % 4] },
      });
    // 단위는 범례에 있어서 축 이름은 쓰지 않아요(범례와 겹쳤어요).
    const axis = (right = false) => ({
      type: 'value' as const,
      axisLabel: { color: CHART.axisText, fontSize: 11, formatter: (v: number) => NF.format(v) },
      splitLine: { show: !right, lineStyle: { color: CHART.grid } },
    });
    return {
      grid: { left: 52, right: ps && vs ? 60 : 16, top: 30, bottom: 24 },
      legend: { show: true, top: 0, left: 0, itemWidth: 14, itemHeight: 8, textStyle: { color: CHART.text2, fontSize: 12 } },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: unknown) => (typeof v === 'number' ? NF.format(Math.round(v)) : '-'),
      },
      xAxis: { type: 'category', data: months.map(ym), axisLabel: { color: CHART.axisText, fontSize: 11 }, axisTick: { show: false } },
      yAxis: [...(vs ? [axis()] : []), ...(ps ? [axis(!!vs)] : [])],
      series,
    } as ChartOption;
  }, [vs, ps, price, months, slot]);
  const base = volume ?? price;
  if (!base) return priceNote ? <p className="chart-block__note">{priceNote}</p> : null;
  const captionExtra = volume && price ? [`가격: ${price.meta.source}`] : undefined;
  return (
    <ChartFrame
      meta={base.meta}
      ariaLabel={`${(vs ?? ps)?.name ?? ''} 월별 거래량과 가격`}
      testId={volume?.testId ? `${volume.testId}-combo` : undefined}
      evidence={volume?.evidence}
      captionExtra={captionExtra}
      footnotes={[...(volume?.footnotes ?? []), ...(priceNote ? [priceNote] : [])]}
    >
      <EChart option={option} height={height} />
    </ChartFrame>
  );
}
