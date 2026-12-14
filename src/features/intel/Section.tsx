// A big section of the page (DESIGN v0.7 §14.3 5): title with a 2px brown rule below, 56px above.
import type { ReactNode } from 'react';

/** `icon`: file name in public/icons (Fluent Emoji 3D, 30px), as in the prototype section titles. */
export function Section({ id, title, icon, children }: { id: string; title: string; icon?: string; children: ReactNode }) {
  return (
    <section className="intel-sec" aria-labelledby={id}>
      <h2 id={id} className="intel-sec__title">
        {icon && <img className="fx-ic" src={`/icons/${icon}`} alt="" width={30} height={30} />}
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A part that waits for an API the backend does not have yet. Says so plainly instead of showing sample values. */
export function Pending({ children }: { children: ReactNode }) {
  return <p className="pending">{children}</p>;
}
