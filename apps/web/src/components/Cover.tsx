import { coverOf } from '../blog/posts';

/**
 * The picture of a post or a guide. In a list the title beside it says it all, so there it has no text of its own.
 * `first` is for the one at the top of a page, which should not wait.
 */
export function Cover({ name, alt = '', first }: { name: string; alt?: string; first?: boolean }) {
  const { large, small } = coverOf(name);
  return (
    <img
      className="cover"
      src={first ? large : small}
      srcSet={`${small} 800w, ${large} 1200w`}
      sizes={first ? '(max-width: 900px) 100vw, 864px' : '(max-width: 700px) 100vw, 400px'}
      width={1200}
      height={630}
      alt={alt}
      loading={first ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}
