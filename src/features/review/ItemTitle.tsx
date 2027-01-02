// 단계 제목 안 품목 고르기 (1/1 혜인): '[딸기 ▾] 목표 원가', '[딸기 ▾] 공급사 찾기'처럼 모든 단계가 같아요.
// 보이는 건 품목 이름 상자, 그 위에 투명한 품목 select(ItemPicker)를 덮어요(스타일은 review.css .ts-title).
import type { ReactNode } from 'react';

export function ItemTitle({ itemName, picker }: { itemName: string; picker?: ReactNode }) {
  if (!picker) return <>{itemName}</>;
  return (
    <span className="ts-title__pick">
      <span className="ts-title__name" aria-hidden="true">
        {itemName}
      </span>
      {picker}
    </span>
  );
}
