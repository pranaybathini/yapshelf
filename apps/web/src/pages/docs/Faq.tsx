import type { ReactNode } from 'react';
import { DocsLayout } from '../../components/DocsLayout';
import { GITHUB, SITE } from '../../site/config';

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'Does YapShelf send my conversations anywhere?',
    a: (
      <>
        No. Your library stays in your browser. Data leaves only when you export it, connect an AI client through MCP or set up
        a folder for backups or updates. The <a href="/privacy/">privacy policy</a> lists every case.
      </>
    ),
  },
  { q: 'Do I need an account?', a: 'No. There is no account and no YapShelf server.' },
  {
    q: 'Which AI services are supported?',
    a: 'You can save open chats from ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot. Chats can also save by themselves on all of them. The official export files of ChatGPT and Claude can be imported. The other five sites are newer. There YapShelf saves the messages the page has loaded so scroll up in a long chat first. Chats from anywhere else can be imported as Markdown or text.',
  },
  {
    q: 'Do notes and diagrams have to belong to a chat?',
    a: (
      <>
        No. Write or draw whatever you like. Links are there for when they help; see{' '}
        <a href="/docs/notes-and-diagrams/">Notes and diagrams</a>.
      </>
    ),
  },
    {
    q: 'Are notes written in Markdown?',
    a: (
      <>
        Yes, with headings, lists, to-dos, tables, quotes and code. Links to chats, notes and diagrams start with <code>[[</code>. An export
        gives you Markdown files again.
      </>
    ),
  },
  {
    q: 'I already use a notes app. Why add this?',
    a: (
      <>
        Because a notes app only holds what you copy into it. YapShelf is a Chrome extension so it saves the chat from the page, connects it to your other
        chats and lets Claude or Codex look things up in it. You can export your chats as Markdown whenever you like. Here is{' '}
        <a href="/blog/second-brain-chrome-extension/">why an extension is the easy way</a>.
      </>
    ),
  },
  {
    q: 'Is YapShelf an Obsidian alternative?',
    a: (
      <>
        Yes, if the thinking you want to keep happens in AI chats. YapShelf saves and connects those for you and has Markdown notes, a graph and a drawing
        board as well. Here are <a href="/blog/obsidian-alternative-chrome-extension/">the two side by side</a>.
      </>
    ),
  },
  {
    q: 'What happens if I remove the extension?',
    a: (
      <>
        Your browser deletes the library with it. If you chose a backup folder, install YapShelf again, choose “Bring back my library” and
        pick the same folder. An update keeps your library as it is. See{' '}
        <a href="/docs/backup-and-sync/#folder-sync">Backup folder</a>.
      </>
    ),
  },
  {
    q: 'Does the graph use an AI?',
    a: 'No. It counts words, projects and tags on your device and adds the links and groups you make.',
  },
  {
    q: 'ChatGPT and Claude have a memory of their own. Why this?',
    a: 'Their memory stays in their app. YapShelf keeps chats from several apps in one library on your device, which you can read, change, link and export and which any app you connect can use.',
  },
  {
    q: 'Is it free?',
    a: 'Yes. YapShelf is free software under GPL-3.0-or-later. See the license text in the repository.',
  },
  {
    q: 'Where do I get it?',
    a: (
      <>
        From the <a href={SITE.chromeWebStoreUrl}>Chrome Web Store</a>. You can also <a href="/install/#source">build it from source</a>.
      </>
    ),
  },
  {
    q: 'What is the web workspace for?',
    a: 'Trying YapShelf without installing anything, with sample chats or an export file you open. It keeps its own separate library in the browser and cannot see the extension’s.',
  },
  {
    q: 'Can I use YapShelf on several computers?',
    a: (
      <>
        Yes, two. In Settings, open Encrypted copies and choose “Share with another computer”. It goes through a folder that your own cloud
        drive syncs, locked with your passphrase. YapShelf has to be open on both and deletions are not passed on. The{' '}
        <a href="/docs/backup-and-sync/#encrypted">backup guide</a> has the steps.
      </>
    ),
  },
  {
    q: 'What happens to my highlights if a conversation changes?',
    a: 'YapShelf re-attaches them by message id or by the quoted text. If the text is gone, the highlight is kept with its quote and marked as having no source.',
  },
  {
    q: 'What can an AI app change through MCP?',
    a: 'It can link, tag, group and star chats, file them in projects and add prompts and diagrams. You see each step under Connections and can undo it. New notes and decisions wait for your approval. It cannot delete or archive a chat or change what you wrote.',
  },
  {
    q: 'Will my Threadkeep library carry over?',
    a: 'Yes. YapShelf keeps the same database so updating the extension keeps your saved conversations. Threadkeep backups import too.',
  },
  {
    q: 'Something does not save. What should I do?',
    a: (
      <>
        Wait for the reply to finish and try again. If it still fails, <a href={GITHUB.newIssue}>open an issue</a> with the message
        you saw, without pasting private content.
      </>
    ),
  },
];

export default function Faq() {
  return (
    <DocsLayout lede={<p>Short answers. Each links to the longer explanation where there is one.</p>}>
      <dl className="faq">
        {FAQ.map((item) => (
          <div key={item.q}>
            <dt>{item.q}</dt>
            <dd>{item.a}</dd>
          </div>
        ))}
      </dl>
    </DocsLayout>
  );
}
