// KPI board: a value that is not computed (DESIGN §7 계산하지 않는 값, 건고추 BS01) shows '-' with its reason and no
// badge; other missing values keep the N/A badge until the next DESIGN version.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { KpiBoard } from '../../../src/features/intel/Kpi';

const REASON = '건고추는 도매시장 경유 거래가 적어(연 약 540톤) 시장 규모를 나타내지 못함';

describe('KpiBoard', () => {
  it("not computed: '-' and the reason sentence, no badge", () => {
    const html = renderToStaticMarkup(<KpiBoard cells={[{ label: '12개월 거래량', value: null, naReason: REASON, notComputed: true }]} />);
    expect(html).toContain('<b class="kpi__value">-</b>');
    expect(html).toContain(REASON);
    expect(html).not.toContain('na-badge');
  });

  it('other missing values keep the N/A badge', () => {
    const html = renderToStaticMarkup(<KpiBoard cells={[{ label: '급상승 관심 (2주)', value: null, naReason: '브리핑(MK04) API 준비 중' }]} />);
    expect(html).toContain('<span class="na-badge">N/A</span>');
  });

  it('a value is shown as it is', () => {
    const html = renderToStaticMarkup(<KpiBoard cells={[{ label: '12개월 거래량', value: '67,114톤' }]} />);
    expect(html).toContain('<b class="kpi__value">67,114톤</b>');
  });
});
