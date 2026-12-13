import { DocsLayout } from '../../components/DocsLayout';
import { DOCS_ROUTES } from '../../site/routes';

export default function DocsIndex() {
  const guides = DOCS_ROUTES.filter((r) => r.path !== '/docs/');
  return (
    <DocsLayout lede={<p>Everything you need to keep, organise and reuse your AI conversations with YapShelf.</p>}>
      <ul className="doc-cards">
        {guides.map((r) => (
          <li key={r.path}>
            <a href={r.path}>
              <span className="doc-cards__title">{r.title}</span>
              <span className="doc-cards__text">{r.description}</span>
            </a>
          </li>
        ))}
      </ul>
      <p>
        Features described as “in development” belong to version 0.2.0, which is not released yet. The{' '}
        <a href="/changelog/">changelog</a> lists what each version contains.
      </p>
    </DocsLayout>
  );
}
