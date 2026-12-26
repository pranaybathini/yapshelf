import { useEffect, useState, type RefObject } from 'react';

/** True once an element is close to the screen, for what is not worth loading before that. */
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), { rootMargin: '600px 0px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return near;
}
