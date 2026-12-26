import { Cover } from '../../components/Cover';
import { DocsLayout } from '../../components/DocsLayout';
import { coverName, DOCS_ROUTES } from '../../site/routes';

export default function DocsIndex() {
  const guides = DOCS_ROUTES.filter((r) => r.path !== '/docs/');
  return (
    <DocsLayout lede={<p>How to keep, connect and reuse your AI chats with YapShelf.</p>}>
      <ul className="cards cards--two">
        {guides.map((r) => (
          <li key={r.path}>
            <a href={r.path}>
              <Cover name={coverName(r)!} />
              <h2>{r.title}</h2>
              <p>{r.description}</p>
            </a>
          </li>
        ))}
      </ul>
      <p>
        Longer guides with examples are on the <a href="/blog/">blog</a> and the <a href="/changelog/">changelog</a> lists what each version contains.
      </p>
    </DocsLayout>
  );
}
