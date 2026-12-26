import { HELP_LINKS } from '@yapshelf/core/hosts';

/** Where to get help, the code and the blog, in a new tab. Quiet text in the sidebar, buttons in a panel. */
export function HelpLinks({ label = 'YapShelf on the web', buttons = false }: { label?: string; buttons?: boolean }) {
  return (
    <ul className="ys-help-links" aria-label={label}>
      {HELP_LINKS.map((link) => (
        <li key={link.name}>
          <a className={buttons ? 'ys-button ys-button--secondary ys-button--md' : undefined} href={link.url} target="_blank" rel="noreferrer">
            {link.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
