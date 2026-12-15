import { describe, expect, it } from 'vitest';
import { parseHash, toHash } from '../../src/app/router';

describe('parseHash', () => {
  it('opens AI 소싱 when the hash is empty', () => {
    expect(parseHash('')).toEqual({ name: 'ai', itemId: null });
    expect(parseHash('#')).toEqual({ name: 'ai', itemId: null });
    expect(parseHash('#/')).toEqual({ name: 'ai', itemId: null });
  });

  it('reads menu screens', () => {
    for (const name of ['ai', 'intel', 'compare', 'review', 'favorites', 'history'] as const) {
      expect(parseHash(`#/${name}`)).toEqual({ name, itemId: null });
    }
  });

  it('reads an item on 상품 인텔리전스 and 도입 검토', () => {
    expect(parseHash('#/intel/F01')).toEqual({ name: 'intel', itemId: 'F01' });
    expect(parseHash('#/review/V08/')).toEqual({ name: 'review', itemId: 'V08' });
  });

  it('rejects unknown screens, extra segments and odd item IDs', () => {
    expect(parseHash('#/nope').name).toBe('notFound');
    expect(parseHash('#/compare/F01').name).toBe('notFound');
    expect(parseHash('#/intel/F01/extra').name).toBe('notFound');
    expect(parseHash('#/intel/<script>').name).toBe('notFound');
    expect(parseHash('#/intel/%E0%A4%A').name).toBe('notFound');
  });
});

describe('toHash', () => {
  it('builds links that parseHash reads back', () => {
    expect(toHash('intel', 'F01')).toBe('#/intel/F01');
    expect(toHash('history')).toBe('#/history');
    expect(parseHash(toHash('review', 'V05'))).toEqual({ name: 'review', itemId: 'V05' });
  });
});
