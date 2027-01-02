// 12/31 혜인: 상품 인텔리전스·후보 비교 끝 '다음 단계'를 두 갈래로 — 리포트(공유·보고) / 도입 검토(공급사·원가).
// 둘은 앞뒤가 아니라 목적이 달라서 같은 크기·같은 무게로 나란히 둬요. 추천 문구는 쓰지 않아요.
import type { ReactNode } from 'react';

interface Branch {
  icon: string;
  title: string;
  when: string;
  children: ReactNode;
}

/** pdf: 1/2 혜인 — 도입 검토 칸 아래 남던 여백에 'PDF로 저장' 블록. 왼쪽 리포트 칸과 높이를 맞춰요. */
export function NextSplit({ report, review, foot, pdf }: { report: Branch; review: Branch; foot?: ReactNode; pdf?: ReactNode }) {
  const card = (b: Branch) => (
    <div key={b.title} className="next-split__card">
      <div className="next-split__head">
        <img src={`/icons/${b.icon}`} alt="" width={28} height={28} />
        <strong>{b.title}</strong>
      </div>
      <p>{b.when}</p>
      <div className="next-split__act">{b.children}</div>
    </div>
  );
  return (
    <section className="next-split" aria-label="다음 단계">
      <h2 className="next-split__title">다음 단계</h2>
      <div className="next-split__grid">
        {card(report)}
        {pdf ? (
          <div className="next-split__col">
            {card(review)}
            {pdf}
          </div>
        ) : (
          card(review)
        )}
      </div>
      {foot && <p className="next-split__foot">{foot}</p>}
    </section>
  );
}
