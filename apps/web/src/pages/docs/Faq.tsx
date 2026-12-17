import type { ReactNode } from 'react';
import { DocsLayout } from '../../components/DocsLayout';
import { GITHUB } from '../../site/config';

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'Does YapShelf send my conversations anywhere?',
    a: (
      <>
        No. Your library stays in your browser. Data leaves only when you export it, connect an AI client through MCP, or set up
        extraction with an AI provider. The <a href="/privacy/">privacy policy</a> lists every case.
      </>
    ),
  },
  { q: 'Do I need an account?', a: 'No. There is no account and no YapShelf server.' },
  {
    q: 'Which AI services are supported?',
    a: 'ChatGPT (chatgpt.com and chat.openai.com) and Claude (claude.ai), both for saving open chats and for importing official exports. Gemini is planned.',
  },
  {
    q: 'Is it free?',
    a: 'Yes. YapShelf is free software under GPL-3.0-or-later. See the license text in the repository.',
  },
  {
    q: 'Why is it not on the Chrome Web Store?',
    a: (
      <>
        The listing is coming soon. Until then, <a href="/install/">install it from source</a>.
      </>
    ),
  },
  {
    q: 'What is the web workspace for?',
    a: 'Trying YapShelf without installing anything, with demo data or an export file you open. It keeps its own separate library in the browser and cannot see the extension’s.',
  },
  {
    q: 'Can I use YapShelf on several computers?',
    a: 'Not with sync yet. Export a backup on one and import it on the other. Optional sync is on the roadmap.',
  },
  {
    q: 'What happens to my highlights if a conversation changes?',
    a: 'YapShelf re-attaches them by message id or by the quoted text. If the text is gone, the highlight is kept with its quote and marked as having no source.',
  },
  {
    q: 'Can an AI client change my notes through MCP?',
    a: 'It can suggest new items and create projects. Suggestions wait for your approval, and an AI client can edit only items an AI client created, never yours.',
  },
  {
    q: 'Will my Threadkeep library carry over?',
    a: 'Yes. YapShelf keeps the same database, so updating the extension keeps your saved conversations. Threadkeep backups import too.',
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
