// 시연용 예시 공급사 한 벌(12/31 fe #94 선진 리뷰 4·5): ② 목록(dev/exampleApi.ts), `?seed=1` 예시 기록(seed.ts),
// 받은 견적함 예시 회신(demoReplies.ts)이 모두 이 표를 써요. 그래서 이름·번호·단가가 화면마다 같아요.
// 이름·지역·메일은 지어낸 것이고 실제 업체가 아니에요. 브라우저 코드와 개발 서버 둘 다 불러 써서 다른 파일을 import하지 않아요.

export interface DemoSupplier {
  id: string; // be #43 supplier_id 모양
  name: string;
  type: string; // be #43 업체 유형 3가지 중 하나
  hasEmail: boolean;
  factor: number | null; // 표에 고정 단가가 없는 품목: KAMIS 도매가 × 배수(null = 가격 없음)
  day: string; // 등록일 MM-DD (2026년)
  region: string;
  moq: number | null; // kg(수박은 개)
}

// 예시 C는 목록에 없는 '직접 추가한 업체'라 여기 없어요(seed.ts).
export const DEMO_SUPPLIERS: readonly DemoSupplier[] = [
  { id: 'S901', name: '예시 A 농원', type: '농업법인·농협', hasEmail: true, factor: 1.06, day: '12-22', region: '충남', moq: 100 },
  { id: 'S902', name: '예시 B 영농조합', type: '농업법인·농협', hasEmail: true, factor: 1.13, day: '12-18', region: '경남', moq: 150 },
  { id: 'S903', name: '예시 D 농장', type: '그 밖의 업체', hasEmail: true, factor: 1.02, day: '12-21', region: '경북', moq: 200 },
  { id: 'S904', name: '예시 E 작목반', type: '농업법인·농협', hasEmail: true, factor: 0.96, day: '12-19', region: '경북', moq: 50 },
  { id: 'S905', name: '예시 F 산지유통', type: '그 밖의 업체', hasEmail: true, factor: 1.1, day: '11-20', region: '전북', moq: 500 },
  { id: 'S906', name: '예시 G 공판장', type: '도매시장 법인', hasEmail: true, factor: null, day: '12-15', region: '전북', moq: null },
  { id: 'S907', name: '예시 H 청과', type: '도매시장 법인', hasEmail: false, factor: 1.21, day: '11-28', region: '서울', moq: 20 },
];

/**
 * 예시 기록에 쓰는 품목은 등록 단가(원/kg)를 고정해요: 데이터를 새로 받아 KAMIS 값이 바뀌어도 ②와 ③의 단가가 어긋나지 않게.
 * 딸기는 11월 KAMIS 도매 27,395원/kg·소매 32,467원/kg 근처로 맞췄어요(선진 리뷰 5).
 */
export const DEMO_PRICES: Record<string, Record<string, number>> = {
  F01: { S901: 29040, S902: 30960 },
  F05: { S903: 9000, S904: 9800 },
  V03: { S905: 690 },
};

export function demoSupplier(id: string): DemoSupplier | undefined {
  return DEMO_SUPPLIERS.find((s) => s.id === id);
}
