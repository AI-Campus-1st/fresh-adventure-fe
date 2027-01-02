// 리포트 비즈니스 분석: 월별 도매 거래량(막대, 위)과 월별 도매 가격(선, 아래)을 같은 달에 맞춰 위아래로 나눠요.
// 단위가 다른 두 값을 한 그림에 겹치지 않아요(DESIGN 8.3 '이중 축은 쓰지 않습니다', fe #105 민지 리뷰 1/2).
// 가로축(달)과 툴팁은 둘이 같이 움직여요. 값은 인텔 C1·C2 어댑터가 만든 그대로예요(새 계산 없음).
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
  height,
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
  const both = !!vs && !!ps;
  const option = useMemo<ChartOption>(() => {
    const priceBy = new Map((ps?.points ?? []).map((p) => [p.ym, p.value]));
    const series: NonNullable<ChartOption['series']> = [];
    // 위아래 두 칸(둘 다 있을 때). 칸마다 제목처럼 범례를 왼쪽 위에 둬요.
    const grids = both
      ? [
          { left: 52, right: 16, top: 26, height: 96 },
          { left: 52, right: 16, top: 160, height: 96 },
        ]
      : [{ left: 52, right: 16, top: 30, bottom: 24 }];
    if (vs)
      series.push({
        type: 'bar',
        name: '거래량 (톤)',
        data: vs.points.map((p) => p.value),
        // 막대는 품목 색을 옅게, 너무 흐리지 않게 35%.
        itemStyle: { color: PALETTE[slot % 4], opacity: 0.35, borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 14,
      });
    if (ps)
      series.push({
        type: 'line',
        name: `가격 (${price!.unitLabel}${price!.series.length > 1 ? ` · ${ps.name}` : ''})`,
        xAxisIndex: both ? 1 : 0,
        yAxisIndex: both ? 1 : 0,
        data: months.map((m) => priceBy.get(m) ?? null),
        connectNulls: false,
        showSymbol: false,
        lineStyle: { width: CHART.lineWidth, color: PALETTE[slot % 4] },
        itemStyle: { color: PALETTE[slot % 4] },
      });
    // 단위는 범례에 있어서 축 이름은 쓰지 않아요(범례와 겹쳤어요).
    const yAxis = (gridIndex: number) => ({
      type: 'value' as const,
      gridIndex,
      scale: gridIndex === 1 || !vs,
      splitNumber: both ? 3 : 5,
      axisLabel: { color: CHART.axisText, fontSize: 11, formatter: (v: number) => NF.format(v) },
      splitLine: { lineStyle: { color: CHART.grid } },
    });
    // 위 칸은 달 이름을 숨기고 아래 칸에만 적어요.
    const xAxis = (gridIndex: number, labels: boolean) => ({
      type: 'category' as const,
      gridIndex,
      data: months.map(ym),
      axisLabel: { show: labels, color: CHART.axisText, fontSize: 11 },
      axisTick: { show: false },
    });
    const legend = (name: string, top: number) => ({
      show: true,
      top,
      left: 0,
      data: [name],
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: CHART.text2, fontSize: 12 },
    });
    const names = series.map((x) => String(x.name));
    return {
      grid: grids,
      legend: both ? [legend(names[0] ?? '', 0), legend(names[1] ?? '', 134)] : legend(names[0] ?? '', 0),
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: unknown) => (typeof v === 'number' ? NF.format(Math.round(v)) : '-'),
      },
      xAxis: both ? [xAxis(0, false), xAxis(1, true)] : xAxis(0, true),
      yAxis: both ? [yAxis(0), yAxis(1)] : yAxis(0),
      series,
    } as ChartOption;
  }, [vs, ps, both, price, months, slot]);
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
      <EChart option={option} height={height ?? (both ? 290 : 230)} />
    </ChartFrame>
  );
}
