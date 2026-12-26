import { SITES } from '@yapshelf/core/hosts';
import { useBackend } from '../context';
import { SourceSpine } from './common';

/** The sites that chats can be saved from. Each one opens in a new tab. */
export function SiteLinks() {
  const { openExternal } = useBackend();
  return (
    <ul className="ys-sites" aria-label="Sites">
      {SITES.map((site) => (
        <li key={site.provider}>
          <button type="button" onClick={() => openExternal(site.url)}>
            <SourceSpine provider={site.provider} />
            {site.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
