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
    expect(parseHash('#/intel/garlic')).toEqual({ name: 'intel', itemId: 'garlic' });
    expect(parseHash('#/review/strawberry/')).toEqual({ name: 'review', itemId: 'strawberry' });
  });

  it('rejects unknown screens, extra segments and odd item IDs', () => {
    expect(parseHash('#/nope').name).toBe('notFound');
    expect(parseHash('#/compare/garlic').name).toBe('notFound');
    expect(parseHash('#/intel/garlic/extra').name).toBe('notFound');
    expect(parseHash('#/intel/<script>').name).toBe('notFound');
    expect(parseHash('#/intel/%E0%A4%A').name).toBe('notFound');
  });
});

describe('toHash', () => {
  it('builds links that parseHash reads back', () => {
    expect(toHash('intel', 'garlic')).toBe('#/intel/garlic');
    expect(toHash('history')).toBe('#/history');
    expect(parseHash(toHash('review', 'onion'))).toEqual({ name: 'review', itemId: 'onion' });
  });
});
