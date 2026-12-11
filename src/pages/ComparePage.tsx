// 후보 비교 (DESIGN §14.4). Uses POST /v1/comparisons when the backend provides it.
import { PageHead } from '../components/common/PageHead';

export function ComparePage() {
  return (
    <>
      <PageHead icon="balance_scale.png" title="후보 비교" description="2–4개 품목을 같은 관찰 기간과 단위로 비교해요." />
      <p className="muted">비교 화면을 준비 중이에요.</p>
    </>
  );
}
