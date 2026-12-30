// 유리 헬멧 두더지 (12/30 혜인, fe-mock만): 원래 시안(moleSprite.ts, reviewMoleArt.ts)은 그대로 두고 색만 바꿔 써요.
// 헬멧 = 반투명 민트→하늘 유리 + 큰 흰 반사, 털은 한 톤 밝은 회갈색. 코·볼·발(분홍)과 모양은 그대로.
// 끄려면 MOLE_GLASS를 false로.
export const MOLE_GLASS = true;

const MAP: Record<string, string> = {
  // 헬멧 그라데이션·띠
  '#eff9ec': '#ffffff',
  '#c2e5b8': '#b9f3dc',
  '#76b26c': '#8fd3f2',
  '#6ca462': '#7fd9c9',
  // 털 (한 톤 밝게)
  '#bdb3ae': '#d6cec9',
  '#877a75': '#a3958f',
  '#564b48': '#766964',
  '#38302e': '#564b47',
  // 도입 검토 두더지 배경 원·반짝이 (옛 연두 → 키 민트)
  '#f2f9f1': '#eefbf6',
  '#e5f4e1': '#dcf6ec',
  '#bfe3b4': '#b2ecd8',
  '#8fcf80': '#5fe0b6',
};

/** 원래 SVG 문자열의 색을 유리 헬멧 톤으로 바꿔요. 헬멧 면을 반투명하게 하고 흰 반사를 한 겹 더해요. */
export function glassMole(svg: string): string {
  if (!MOLE_GLASS) return svg;
  let out = svg.replace(/#[0-9a-fA-F]{6}/g, (c) => MAP[c.toLowerCase()] ?? c);
  out = out.replace(
    'fill="url(#fa-lime)"/>',
    'fill="url(#fa-lime)" fill-opacity=".82"/><path d="M60 78c3-18 17-31 38-34c-12 6-20 16-24 30z" fill="#fff" opacity=".55"/>',
  );
  return out;
}
