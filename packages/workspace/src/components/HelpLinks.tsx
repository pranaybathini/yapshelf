import { HELP_LINKS } from '@yapshelf/core/hosts';

/** Where to get help, the code and the blog. Each one opens in a new tab. */
export function HelpLinks() {
  return (
    <ul className="ys-help-links" aria-label="YapShelf on the web">
      {HELP_LINKS.map((link) => (
        <li key={link.name}>
          <a href={link.url} target="_blank" rel="noreferrer">
            {link.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
