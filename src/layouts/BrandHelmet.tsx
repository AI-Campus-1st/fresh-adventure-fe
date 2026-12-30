// 로고 헬멧 (12/30 혜인 시안 E-1, fe-mock만): 두더지를 빼고 두더지가 쓰던 유리 헬멧(moleSprite.ts fa-helmet + glassMole 색)을 '시'와 '처'에 걸쳐요.
// 로고는 DESIGN §6.1 팀 결정이라 fe 반영 전 팀 공유 필요. 작은 크기라 램프만 조금 키웠어요(r 11→13).
export function BrandHelmet() {
  return (
    <svg className="brand-helmet" viewBox="42 30 116 62" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="fa-logo-glass" cx="34%" cy="22%" r="85%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".45" stopColor="#b9f3dc" />
          <stop offset="1" stopColor="#8fd3f2" />
        </radialGradient>
        <linearGradient id="fa-logo-hl" x1=".08" y1=".08" x2=".92" y2=".92">
          <stop offset="0" stopColor="#fff" stopOpacity=".78" />
          <stop offset=".4" stopColor="#fff" stopOpacity=".38" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="fa-logo-lamp" cx="40%" cy="35%" r="65%">
          <stop offset="0" stopColor="#fffef6" />
          <stop offset=".6" stopColor="#f2e9b6" />
          <stop offset="1" stopColor="#d3c47c" />
        </radialGradient>
      </defs>
      <path d="M52 84c4-30 24-46 48-46s44 16 48 46c-30-8-66-8-96 0z" fill="url(#fa-logo-glass)" fillOpacity=".82" />
      <path d="M60 78c3-18 17-31 38-34c-12 6-20 16-24 30z" fill="#fff" opacity=".55" />
      <path d="M58 80c1-20 15-35 36-39c-14 8-24 22-28 38z" fill="url(#fa-logo-hl)" />
      <path d="M46 86c34-10 74-10 108 0" stroke="#7fd9c9" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="100" cy="56" r="13" fill="url(#fa-logo-lamp)" stroke="#cfc07a" strokeWidth="2" />
      <path d="M91 57c0-4.7 3-8.3 7.7-9.5c-3 2.4-4.1 5.3-4.5 8.9z" fill="url(#fa-logo-hl)" />
    </svg>
  );
}
