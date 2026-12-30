// Screen side of C6 GradeRadar (DESIGN §8.6, CHART_INTERFACE C6, fe #72·#84): turns the responses the screens already
// load into the adapter's input. 4-1 uses its own /grade; 후보 비교 reads each candidate's /grade (useCandidates), so
// the /grades shape is put together from those (same cohort and values, BI04 C6: /grades = /grade).
// MK01 `· 근거 일부` needs each item's /evidence mk01_rel row (DESIGN v0.7.10); without it the mark stays.
import { evidenceRowOf, mergeApiMeta, toGradeRadar, type ApiMeta, type EvidenceResponse, type EvidenceRow, type GradeRadarProps, type GradesResponse, type ItemGradeResponse } from '../../components/charts';
import type { GradeBody } from '../../services/api/gradeTypes';
import type { EvidenceBody } from '../../services/api/intelTypes';

export type RadarBuild = { ok: true; props: GradeRadarProps } | { ok: false; message: string };

function attempt(make: () => GradeRadarProps): RadarBuild {
  try {
    return { ok: true, props: make() };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

function mk01Rows(list: { itemId: string; evidence: EvidenceBody | null }[]): Partial<Record<string, EvidenceRow>> {
  const out: Partial<Record<string, EvidenceRow>> = {};
  for (const { itemId, evidence } of list) {
    if (!evidence) continue;
    const row = evidenceRowOf(evidence as unknown as EvidenceResponse, 'mk01_rel');
    if (row) out[itemId] = row;
  }
  return out;
}

/** 4-1: one item. `evidence` null = /evidence failed, so the partial mark is kept. */
export function singleRadar(grade: GradeBody, evidence: EvidenceBody | null): RadarBuild {
  const id = grade.data.item_id;
  return attempt(() =>
    toGradeRadar(grade as unknown as ItemGradeResponse, {
      variant: 'single',
      evidence: mk01Rows([{ itemId: id, evidence }]),
      testId: 'intel-c6',
    }),
  );
}

/** 후보 비교: 2–4 candidates in chip order, from their /grade responses. */
export function compareRadar(cands: { grade: GradeBody; evidence: EvidenceBody | null }[]): RadarBuild {
  return attempt(() => {
    const first = cands[0];
    if (!first) throw new Error('GradeRadar compare takes 2–4 items, got 0');
    // 등급을 숨긴 서버 이유('가중치에 따라…')는 차트 아래 줄에서 빼요 (상품 인텔리전스와 같게, 12/31).
    const why = first.grade.data.cohort.display_reason;
    const meta = mergeApiMeta(cands.map((c) => c.grade.meta as ApiMeta));
    const grades = {
      data: { cohort: first.grade.data.cohort, units: first.grade.data.units, items: cands.map((c) => c.grade.data) },
      meta: why ? { ...meta, notes: (meta.notes ?? []).filter((n: string) => n !== why) } : meta,
    } as unknown as GradesResponse;
    return toGradeRadar(grades, {
      variant: 'compare',
      itemIds: cands.map((c) => c.grade.data.item_id),
      evidence: mk01Rows(cands.map((c) => ({ itemId: c.grade.data.item_id, evidence: c.evidence }))),
      testId: 'cmp-c6',
    });
  });
}
