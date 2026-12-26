import { TextPage, type Heading } from '../components/Layout';
import { GITHUB, MAKER } from '../site/config';

const HEADINGS: Heading[] = [
  { id: 'use', title: 'Using YapShelf' },
  { id: 'data', title: 'Your data' },
  { id: 'sites', title: 'The sites you save from' },
  { id: 'warranty', title: 'No warranty' },
  { id: 'names', title: 'Names' },
  { id: 'changes', title: 'Changes and questions' },
];

export default function Terms() {
  return (
    <TextPage
      title="Terms"
      intro={<p>Last updated 26 December 2026. These terms cover the YapShelf extension, the MCP connector, the workspace on this site and the site itself.</p>}
      headings={HEADINGS}
    >
      <h2 id="use">Using YapShelf</h2>
      <p>
        YapShelf is made by <a href={MAKER.site}>{MAKER.name}</a> as a personal project. It is free software under the GNU General Public License, version 3 or
        later. You may use it for anything, read and change the code and pass it on under the same licence. The{' '}
        <a href={GITHUB.license}>licence text</a> is what counts where this page says it shorter.
      </p>
      <h2 id="data">Your data</h2>
      <p>
        Your library belongs to you. It is on your computer and I cannot see it, which also means that I cannot bring it back for you. Choose a backup folder
        or export your library if you would miss it. The <a href="/privacy/">privacy policy</a> says what is stored where.
      </p>
      <h2 id="sites">The sites you save from</h2>
      <p>
        YapShelf saves chats from your own accounts, at your request. The terms of ChatGPT, Claude, Gemini and the other sites still apply to how you use those
        sites and what you do with their answers. If one of them changes its pages, saving from it can stop working until YapShelf is updated.
      </p>
      <h2 id="warranty">No warranty</h2>
      <p>
        YapShelf comes as it is, without a warranty of any kind, as far as the law allows. The author is not liable for damage or lost data that comes from
        using it. Sections 15 and 16 of the licence say this in full.
      </p>
      <h2 id="names">Names</h2>
      <p>
        ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek, Copilot, Obsidian and other names belong to their owners. They are used here to say what YapShelf
        works with. YapShelf is not affiliated with any of them.
      </p>
      <h2 id="changes">Changes and questions</h2>
      <p>
        If these terms change, the new text appears here with a new date. For questions, <a href="/support/#help">get in touch</a>.
      </p>
    </TextPage>
  );
}
