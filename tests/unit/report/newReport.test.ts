// 1/2 혜인(멘토 피드백 5): 새 리포트 만들기 시작 질문 — 고른 품목으로 채워요.
import { describe, expect, it } from 'vitest';
import { defaultQuestion } from '../../../src/features/report/NewReportCard';

describe('새 리포트 시작 질문', () => {
  it('fills the question from the picked items', () => {
    expect(defaultQuestion([])).toBe('');
    expect(defaultQuestion(['참외'])).toBe('참외 소싱 검토 리포트로 정리해 줘.');
    expect(defaultQuestion(['미나리', '참외', '감자'])).toBe('미나리·참외·감자 비교해서 소싱 검토 리포트로 정리해 줘.');
  });
});
