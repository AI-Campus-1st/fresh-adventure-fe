// 소싱 기준 충족·소싱 유형 (main #190, be #38). Fake values only: item-level results are not published in tests.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { conditionLines, SCREEN_LABEL, ScreeningBlock, screeningLine, screenShown } from '../../../src/features/intel/Screening';
import { screenRows } from '../../../src/pages/ComparePage';
import type { GradeCohort, Screening, SourcingProfile } from '../../../src/services/api/gradeTypes';

const screening: Screening = {
  level: 'T2',
  label: '하위 1/4 지표 없음',
  meaning: '세 지표 모두 백분위 25 이상이고, 50 미만인 지표가 있어요',
  conditions: [
    { input_id: 'bs01', threshold: 50, passed: true },
    { input_id: 'bs02', threshold: 50, passed: false },
    { input_id: 'mk01_rel', threshold: 50, passed: true },
    { input_id: 'bs01', threshold: 25, passed: true },
    { input_id: 'bs02', threshold: 25, passed: true },
    { input_id: 'mk01_rel', threshold: 25, passed: true },
  ],
  limiting_inputs: ['bs02'],
  method_version: 'sg01-model-e-0.1',
  status_label: '탐색 기준 · 검증 전',
};
const profile: SourcingProfile = { kind: 'combined', inputs: ['bs01', 'mk01_rel'], name: '성장·관심형', note: '구매 추천이 아니에요.' };
const html = (item: Parameters<typeof ScreeningBlock>[0]['item']) => renderToStaticMarkup(<ScreeningBlock item={item} />);

describe('소싱 기준 충족·소싱 유형', () => {
  it('draws nothing when be #38 is off (fields missing) or the item is N/A (null)', () => {
    expect(html({})).toBe('');
    expect(html({ screening: null, profile: null })).toBe('');
    expect(screeningLine({})).toBeNull();
    expect(screenShown({} as GradeCohort)).toEqual({ screening: false, profile: false });
  });

  it('shows the label, meaning, type and conditions with 탐색 기준 · 검증 전, not the level code', () => {
    const h = html({ screening, profile });
    for (const t of [screening.label, screening.meaning, '소싱 유형: 성장·관심형', profile.note, '탐색 기준 · 검증 전']) expect(h).toContain(t);
    expect(h).toContain('미충족: 가격 안정성');
    expect(h).toContain('백분위가 가장 낮은 지표: 가격 안정성');
    expect(h).not.toContain('>T2<');
  });

  it('keeps the exploratory label when only the type is on', () => {
    expect(html({ screening: null, profile })).toContain(SCREEN_LABEL);
  });

  it('groups the conditions by threshold, highest first', () => {
    expect(conditionLines(screening)).toEqual([
      { threshold: 50, passed: ['bs01', 'mk01_rel'], failed: ['bs02'] },
      { threshold: 25, passed: ['bs01', 'bs02', 'mk01_rel'], failed: [] },
    ]);
  });
});

describe('후보 비교 rows', () => {
  const cand = (cohort: object, item: object = {}) => ({ grade: { state: 'ok', body: { data: { na_reason: null, cohort, ...item }, meta: { notes: [] } } } }) as never;
  const on = { screening_enabled: true, profile_enabled: true };

  it('adds no row while be #38 is off or nothing has loaded', () => {
    expect(screenRows([undefined])).toEqual([]);
    expect(screenRows([cand({})])).toEqual([]);
  });

  it('adds the two labelled rows; an N/A candidate shows its reason', () => {
    const a = cand(on, { screening, profile });
    const na = cand(on, { screening: null, profile: null, na_reason: '거래 성장률 값이 없어요' });
    const rows = screenRows([na, a]);
    expect(rows.map((r) => r.label)).toEqual(['소싱 기준 충족', '소싱 유형']);
    for (const r of rows) expect(r.tag!([na, a])).toEqual(['탐색 기준 · 검증 전']);
    expect(rows.map((r) => r.cell(a, undefined).text)).toEqual([screening.label, profile.name]);
    expect(rows[0]!.cell(na, undefined)).toEqual({ text: '-', note: '거래 성장률 값이 없어요' });
  });

  it('adds only the part that is on', () => {
    expect(screenRows([cand({ screening_enabled: false, profile_enabled: true })]).map((r) => r.label)).toEqual(['소싱 유형']);
  });
});
