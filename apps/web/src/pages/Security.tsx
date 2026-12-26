import { TextPage, type Heading } from '../components/Layout';
import { GITHUB } from '../site/config';

const HEADINGS: Heading[] = [
  { id: 'report', title: 'Report a problem' },
  { id: 'chats', title: 'Saved chats cannot run anything' },
  { id: 'access', title: 'What the extension can reach' },
  { id: 'ai', title: 'What an AI app can do' },
  { id: 'limits', title: 'What YapShelf cannot protect' },
];

export default function Security() {
  return (
    <TextPage
      title="Security"
      intro={<p>Your chats can hold private things. This is how YapShelf guards them and where its protection ends.</p>}
      headings={HEADINGS}
    >
      <h2 id="report">Report a problem</h2>
      <p>
        Please report a security problem privately and not in a public issue. On <a href={GITHUB.repo}>GitHub</a>, open the Security tab and choose Report a
        vulnerability. <a href={GITHUB.security}>SECURITY.md</a> says what to include. A small made-up example is enough so leave real chats out.
      </p>

      <h2 id="chats">Saved chats cannot run anything</h2>
      <p>
        Anyone can write text that ends up in a chat so YapShelf treats all of it as untrusted. HTML in a chat is shown as text. Pictures are shown only from
        the copy on your device and never loaded from their link, because loading one would tell a server that you read the chat. Files you import are checked
        for their size and their contents before anything is stored.
      </p>

      <h2 id="access">What the extension can reach</h2>
      <p>
        The extension runs on the chat sites it supports and nowhere else. It does not read cookies, passwords or login tokens. Other extensions and web pages
        cannot send it messages and it contains no code that is loaded from the internet. The <a href="/docs/extension/#permissions">extension guide</a>{' '}
        lists every permission and what it is for.
      </p>

      <h2 id="ai">What an AI app can do</h2>
      <p>
        The MCP connector works on your computer without opening a port. It reads one folder that you chose and passes chats on marked as quoted material so an
        AI app can tell them from your instructions. It cannot delete or archive anything or change what you wrote. New notes and decisions wait for your
        approval and links, tags and other changes can be undone. With <code>--read-only</code> it can only read.
      </p>

      <h2 id="limits">What YapShelf cannot protect</h2>
      <ul>
        <li>Someone who can use your computer account can read your browser profile and your backup folder. Neither is encrypted.</li>
        <li>What an AI app reads is sent to the company behind it, under that company’s terms.</li>
        <li>
          A copy that goes through a cloud drive can be read there, unless you lock it with a passphrase first. The{' '}
          <a href="/docs/backup-and-sync/#encrypted">backup guide</a> shows how.
        </li>
      </ul>
    </TextPage>
  );
}
