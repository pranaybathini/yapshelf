import { CodeBlock } from '../components/CodeBlock';
import { TextPage, type Heading } from '../components/Layout';
import { GITHUB } from '../site/config';

const PACKAGES = [
  { path: 'packages/core', text: 'The data model, storage, import and export, search, context packages and knowledge logic. Everything else builds on it.' },
  { path: 'packages/ui', text: 'Design tokens and shared React primitives.' },
  { path: 'packages/workspace', text: 'The workspace interface, shared by the extension and the web app.' },
  { path: 'apps/extension', text: 'The browser extension: capture, popup and the library page.' },
  { path: 'apps/web', text: 'This website and the web workspace host.' },
  { path: 'apps/mcp', text: 'The local MCP server.' },
];

const HEADINGS: Heading[] = [
  { id: 'license', title: 'License' },
  { id: 'code', title: 'Where the code is' },
  { id: 'build', title: 'Build it yourself' },
  { id: 'contribute', title: 'Contributing' },
  { id: 'security', title: 'Security' },
  { id: 'principles', title: 'Principles for changes' },
];

export default function OpenSource() {
  return (
    <TextPage
      title="Built in the open"
      intro={
        <p>
          A tool that holds your conversations should be one you can inspect. All of YapShelf’s code is public and contributions are
          welcome.
        </p>
      }
      headings={HEADINGS}
    >
      <h2 id="license">License</h2>
      <p>
        YapShelf is licensed under the GNU General Public License, version 3 or (at your option) any later version
        (GPL-3.0-or-later). See the <a href={GITHUB.license}>full license text</a> in the repository.
      </p>

      <h2 id="code">Where the code is</h2>
      <p>
        The repository is on <a href={GITHUB.repo}>GitHub</a>. It is a pnpm workspace with TypeScript in strict mode, React 19 and
        Vitest:
      </p>
      <dl className="ref-list">
        {PACKAGES.map((p) => (
          <div key={p.path} className="ref-list__row">
            <dt>
              <code>{p.path}</code>
            </dt>
            <dd>{p.text}</dd>
          </div>
        ))}
      </dl>

      <h2 id="build">Build it yourself</h2>
      <p>You need Node 22 and pnpm 10.</p>
      <CodeBlock
        label="Terminal"
        code={['git clone ' + GITHUB.repo + '.git', 'cd yapshelf', 'pnpm install', 'pnpm check   # typecheck, lint, test and build everything'].join('\n')}
      />

      <h2 id="contribute">Contributing</h2>
      <ul>
        <li>
          Found a bug or a conversation that will not save? <a href={GITHUB.newIssue}>Open an issue</a> with the steps to reproduce
          but without pasting private conversation content.
        </li>
        <li>Before a large change, open an issue to discuss it so effort is not wasted.</li>
        <li>
          Keep business logic in <code>packages/core</code>, write tests with the code and run <code>pnpm check</code> before you
          open a pull request.
        </li>
        <li>
          The contribution guide in the repository, <a href={GITHUB.contributing}>CONTRIBUTING.md</a>, has the details.
        </li>
      </ul>

      <h2 id="security">Security</h2>
      <p>
        Please do not report security problems in a public issue. See <a href={GITHUB.security}>SECURITY.md</a> for how to reach the
        maintainer privately.
      </p>

      <h2 id="principles">Principles for changes</h2>
      <ul>
        <li>Local-first: no feature may send data off the device without the user turning it on.</li>
        <li>No telemetry, no analytics, no remote code.</li>
        <li>Imported conversation content is untrusted: shown as text, never run, never treated as instructions.</li>
        <li>Nothing the user made is overwritten silently.</li>
      </ul>
    </TextPage>
  );
}
