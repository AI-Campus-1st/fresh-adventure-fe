// 12/31 혜인: 즐겨찾기 검색 칸 — 아래 고정 질문 칸(ask-glass)과 같은 알약 모양.
export function SearchPill({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="ask-glass search-pill">
      <svg className="ask-glass__ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input aria-label={label} value={value} autoComplete="off" placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="search-pill__x" aria-label="지우기" title="지우기" onClick={() => onChange('')}>
          ×
        </button>
      )}
    </div>
  );
}
