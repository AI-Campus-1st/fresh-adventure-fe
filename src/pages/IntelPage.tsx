// 상품 인텔리전스 (DESIGN §14.3). Item data comes from the /v1/items endpoints (next step of J08b).
import { PageHead } from '../components/common/PageHead';

export function IntelPage({ itemId }: { itemId: string | null }) {
  return (
    <>
      <PageHead icon="telescope.png" title="상품 인텔리전스" description="품목 하나의 거래·관심·가격·등급 근거를 한 화면에서 봐요." />
      <p className="muted">{itemId ? `품목 ${itemId} 화면을 준비 중이에요.` : '품목을 고르면 거래·관심·가격 근거가 나와요.'}</p>
    </>
  );
}
