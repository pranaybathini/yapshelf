import type { ReactNode } from 'react';

/** A laptop drawn with borders and flat shapes. What is on its screen is real and can be used. */
export function Laptop({ children }: { children: ReactNode }) {
  return (
    <div className="laptop">
      <div className="laptop__lid">
        <div className="laptop__screen">{children}</div>
      </div>
      <div className="laptop__base" aria-hidden="true" />
    </div>
  );
}
