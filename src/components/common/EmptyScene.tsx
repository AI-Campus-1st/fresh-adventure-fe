// Empty-screen scene (DESIGN v0.7 §6.1): large tunnel picture with one guiding sentence, centred in the free space.
import type { ReactNode } from 'react';
import { EmptyTunnel } from './Mole';

export function EmptyScene({ children }: { children: ReactNode }) {
  return (
    <div className="empty-scene">
      <EmptyTunnel />
      <p>{children}</p>
    </div>
  );
}
