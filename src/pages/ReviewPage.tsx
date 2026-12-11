// 도입 검토 (DESIGN §14.5, fe #30). Second demo; results are calculations under the MD's own assumptions,
// and inputs are never filled from market prices (CLAUDE.md, PTS §11.2).
import { PageHead } from '../components/common/PageHead';

export function ReviewPage() {
  return (
    <>
      <PageHead icon="abacus.png" title="도입 검토" description="MD가 넣은 가정으로 손익분기를 계산하고, 의견과 함께 검토 기록으로 남겨요." />
      <p className="muted">2차 시연에서 열려요.</p>
    </>
  );
}
