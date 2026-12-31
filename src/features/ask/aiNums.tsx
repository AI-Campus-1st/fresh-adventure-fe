// 12/31 혜인: AI 답 글 속 숫자를 민트 굵은 글씨로. 글·숫자는 서버 값 그대로, 모양만 바꿔요.
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

// 부호·쉼표·소수점과 바로 붙은 단위(%p, %, 원, 배, kg, 개월, 개, 주차, 주)까지 한 덩어리로.
const NUM = /[+\-−]?\d[\d,]*(?:\.\d+)?(?:%p|%|원|배|kg|개월|개|주차|주)?/g;

export function aiNums(text: string): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(NUM)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(
      <b key={i} className="ai-num">
        {m[0]}
      </b>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : text;
}

// children 가운데 글만 담긴 첫 <p>(답 문장)에만 적용해요.
export function aiNumsInKids(children: ReactNode): ReactNode {
  let done = false;
  return Children.map(children, (c) => {
    if (done || !isValidElement(c) || c.type !== 'p') return c;
    const el = c as ReactElement<{ children?: ReactNode }>;
    if (typeof el.props.children !== 'string') return c;
    done = true;
    return cloneElement(el, undefined, aiNums(el.props.children));
  });
}
