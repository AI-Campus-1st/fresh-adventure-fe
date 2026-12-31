// 주의·안내 아이콘 (12/31 혜인, fe-mock): 글자 뱃지 대신 세모 느낌표(주의, 진한 주황)·동그라미 i(안내, 회색).
// 화면 읽기 프로그램에는 '주의'·'안내' 글자를 그대로 읽어 줘요.
export function NoteIcon({ kind }: { kind: 'warn' | 'info' }) {
  return (
    <span className={`caution__icon caution__icon--${kind}`}>
      {kind === 'warn' ? (
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.2 1.8 20.8h20.4z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 9.5v5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="17.6" r="1.25" fill="#fff" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="7.6" r="1.2" fill="currentColor" />
        </svg>
      )}
      <span className="sr-only">{kind === 'warn' ? '주의' : '안내'}</span>
    </span>
  );
}
