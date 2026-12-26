import { lazy, Suspense, useRef } from 'react';
import { Laptop } from '../Laptop';
import { Shot } from '../Shot';
import { useNear } from '../use-near';

const NotesApp = lazy(() => import('./NotesApp'));

/** The notes of the sample library on a laptop. A picture of them stands in until the page is close to it. */
export function NotesDemo() {
  const place = useRef<HTMLDivElement>(null);
  const near = useNear(place);
  const picture = <Shot name="note" />;
  return (
    <div className="notes-demo" ref={place}>
      <Laptop>{near ? <Suspense fallback={picture}><NotesApp /></Suspense> : picture}</Laptop>
    </div>
  );
}
