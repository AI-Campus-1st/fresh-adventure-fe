// 1/2 혜인: PDF로 저장을 모든 기능에서 잘 보이게 — 제목 옆 버튼(PdfButton)과 화면 끝 블록(PdfBlock, '다음 단계' 옆).
// 브라우저 인쇄 창에서 'PDF로 저장'을 고르는 방식이에요. 접힌 추이 그래프는 인쇄 동안만 펼치고, 버튼·메모 칸·11번가 글은
// 인쇄 CSS(shell.css @media print)에서 빠져요.
import type { ReactNode } from 'react';

export function savePdf() {
  const shut = [...document.querySelectorAll<HTMLDetailsElement>('main details.intel-fold:not([open])')];
  shut.forEach((d) => (d.open = true));
  const restore = () => {
    shut.forEach((d) => (d.open = false));
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
}

function PdfIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M12 11v6" />
      <path d="m9 14 3 3 3-3" />
    </svg>
  );
}

/** 제목 옆: 민트 테두리 버튼 (인쇄에서 빠져요). */
export function PdfButton({ label = 'PDF로 저장' }: { label?: string }) {
  return (
    <button type="button" className="btn btn-pdf print-hide" onClick={savePdf}>
      <PdfIcon />
      {label}
    </button>
  );
}

/** 화면 끝 블록: 무엇이 파일에 담기는지 한 줄 + 버튼. '다음 단계' 오른쪽 칸 아래나 리포트 끝에 둬요. */
export function PdfBlock({ what, className = '' }: { what: ReactNode; className?: string }) {
  return (
    <div className={`pdf-block print-hide ${className}`.trim()}>
      <div className="pdf-block__head">
        <span className="pdf-block__ic">
          <PdfIcon />
        </span>
        <strong>PDF로 저장</strong>
      </div>
      <p>{what}</p>
      <button type="button" className="btn primary btn-strong btn-pdf-main" onClick={savePdf}>
        <PdfIcon />
        PDF로 저장
      </button>
    </div>
  );
}
