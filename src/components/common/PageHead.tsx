// Menu screen head (DESIGN v0.7 §6 화면 머리): icon + menu name + one-line description, data month on the right,
// a divider below.
import type { ReactNode } from 'react';

interface PageHeadProps {
  /** File name in public/icons (Fluent Emoji 3D). Reports never use icons (DESIGN §6.1). */
  icon?: string;
  title: ReactNode;
  description: ReactNode;
  /** Data month from the API (`meta.as_of`), shown as `데이터 기준월 …`. Omitted when unknown. */
  dataMonth?: string | null;
  /** 오른쪽 기준월 옆 버튼 자리(1/2: 상품 인텔리전스 'PDF로 저장'). */
  aside?: ReactNode;
}

export function PageHead({ icon, title, description, dataMonth, aside }: PageHeadProps) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        <h1 className="menu-title">
          {icon && <img className="fx-ic" src={`/icons/${icon}`} alt="" width={30} height={30} />}
          {title}
        </h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {(dataMonth || aside) && (
        <div className="page-head-side">
          {dataMonth && (
            <p className="page-month">
              데이터 기준월 <b>{dataMonth}</b>
            </p>
          )}
          {aside}
        </div>
      )}
    </header>
  );
}
