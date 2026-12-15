// ⓘ 설명 (DESIGN v0.7 §6): the folded box starts closed and is tied to its button for screen readers.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { InfoTitle } from '../../../src/components/common/InfoTitle';

describe('InfoTitle', () => {
  const html = renderToStaticMarkup(
    <InfoTitle className="chart-block__title" title="월별 가격 지수" label="월별 가격 지수 설명" info="읽는 법" />,
  );

  it('puts the ⓘ button inside the heading, closed, with a screen-reader name', () => {
    expect(html).toMatch(/^<h3 class="chart-block__title">월별 가격 지수<button type="button" class="info-btn" aria-expanded="false"/);
    expect(html).toContain('aria-label="월별 가격 지수 설명"');
  });

  it('places the hidden box right after the heading and links it with aria-controls', () => {
    const controls = html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(controls).toBeTruthy();
    expect(html).toContain(`</h3><div class="info-pop" id="${controls}" hidden="">읽는 법</div>`);
  });

  it('can be an h2 for section titles', () => {
    const h2 = renderToStaticMarkup(<InfoTitle as="h2" title="구역" label="구역 설명" info="x" />);
    expect(h2.startsWith('<h2>구역<button')).toBe(true);
  });
});
