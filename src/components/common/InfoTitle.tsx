// Title with an ⓘ button (DESIGN v0.7 §6 "ⓘ 설명"). Explanation sentences that need not stay on screen (how to read a
// chart, selection rules, usage hints) fold behind the ⓘ next to the title; pressing it opens a white box right under
// the title and pressing again closes it. Sources, periods, limits, N/A reasons and notices are never folded: put
// those in the body, not in `info`. Printing opens every box (base.css).
import { useId, useState, type ReactNode } from 'react';

interface InfoTitleProps {
  /** Heading level; the box follows the heading as its next sibling. */
  as?: 'h2' | 'h3' | 'p';
  title: ReactNode;
  /** Screen-reader name of the button. Keep it short (`설명 보기`): it is read after the title, so the title need not be repeated. */
  label: string;
  /** The folded explanation. */
  info: ReactNode;
  className?: string;
}

export function InfoTitle({ as: Tag = 'h3', title, label, info, className }: InfoTitleProps) {
  const popId = `info-${useId()}`;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tag className={className}>
        {title}
        <button
          type="button"
          className="info-btn"
          aria-expanded={open}
          aria-controls={popId}
          aria-label={label}
          onClick={() => setOpen((o) => !o)}
        >
          ⓘ
        </button>
      </Tag>
      <div className="info-pop" id={popId} hidden={!open}>
        {info}
      </div>
    </>
  );
}
