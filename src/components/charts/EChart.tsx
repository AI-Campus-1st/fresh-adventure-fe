// Thin React wrapper around one ECharts instance: init on mount with the project theme, setOption on change,
// resize with the container, dispose on unmount. Only the modules the charts use are registered (smaller bundle).

import { useEffect, useRef } from 'react';
import { BarChart, LineChart, RadarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, RadarComponent, TooltipComponent } from 'echarts/components';
import { init, registerTheme, use, type EChartsType } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

import type { ChartOption } from './options';
import { ECHARTS_THEME, THEME_NAME } from './theme';

use([LineChart, BarChart, RadarChart, GridComponent, LegendComponent, RadarComponent, TooltipComponent, SVGRenderer]);
registerTheme(THEME_NAME, ECHARTS_THEME);

export interface EChartProps {
  option: ChartOption;
  height: number;
  /** 12/31: 차트 이벤트 (예: 레이더 축 이름 클릭). */
  onClick?: ((params: { componentType?: string; targetType?: string; name?: string }) => void) | undefined;
}

/** The drawing itself is hidden from screen readers; the frame's label and the table view carry the values. */
export function EChart({ option, height, onClick }: EChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<EChartsType | null>(null);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const instance = init(node, THEME_NAME, { renderer: 'svg' });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(node);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true });
  }, [option]);

  const click = useRef(onClick);
  click.current = onClick;
  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const h = (p: unknown) => click.current?.(p as { componentType?: string; targetType?: string; name?: string });
    c.on('click', h);
    return () => {
      c.off('click', h);
    };
  }, []);

  return <div ref={el} className="fa-chart__canvas" style={{ height }} aria-hidden="true" />;
}
