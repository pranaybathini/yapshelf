import { DecisionHistory, Route } from '../../components/diagrams';
import { DocsLayout } from '../../components/DocsLayout';

const TYPES: [string, string, string][] = [
  ['decision', 'Decision', 'A choice that was made. Can be replaced by a later decision.'],
  ['idea', 'Idea', 'A possibility worth coming back to.'],
  ['question', 'Question', 'Something unresolved. Starts open; mark it done when answered.'],
  ['note', 'Note', 'Free-form text you want to keep.'],
  ['learning', 'Learning', 'Something you now understand, such as a concept or a lesson.'],
  ['solution', 'Solution', 'How a problem was solved, ideally with the fix itself.'],
  ['task', 'Task', 'Something to do. Starts open; mark it done.'],
  ['reference', 'Reference', 'A source, link or document worth remembering.'],
];

export default function Knowledge() {
  return (
    <DocsLayout lede={<p>Knowledge items are the conclusions you keep from your conversations, with a record of where each came from.</p>}>
      <h2 id="types">Eight types</h2>
      <dl className="type-list">
        {TYPES.map(([key, label, text]) => (
          <div key={key}>
            <dt>
              <span className={`tag tag--${key}`}>{label}</span>
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p>Each item has a title, Markdown content, an optional comment, tags and optionally a project and a source conversation.</p>

      <h2 id="provenance">Where an item came from</h2>
      <p>Every item records its origin so you always know who or what made it:</p>
      <ul>
        <li>
          <strong>You</strong>, by writing it or by highlighting a passage;
        </li>
        <li>
          <strong>an extractor</strong>, such as the built-in rules or an MCP client, including which one and which version;
        </li>
        <li>
          <strong>an AI client through MCP</strong>, including the client’s name;
        </li>
        <li>
          <strong>an import</strong> from a backup.
        </li>
      </ul>

      <h2 id="review">Suggestions and review</h2>
      <p>
        What you make yourself is approved straight away. A note, a decision or another item that a machine makes, whether an extractor or an AI client, arrives as a{' '}
        <em>suggestion</em>. Approve it to keep it or reject it.
      </p>
      <Route
        label="How a suggestion becomes yours"
        stops={[
          { name: 'A chat', text: 'Has something in it that is worth keeping', then: 'the rules or an AI app find it' },
          { name: 'A suggestion', text: 'Waits in the review queue and is marked as one', then: 'you approve it' },
          { name: 'Your knowledge', text: 'Is found by search, projects and your AI apps' },
        ]}
      />

      <h2 id="duplicates">No duplicates</h2>
      <p>
        YapShelf fingerprints each item by its type, its text (ignoring case, spacing and Markdown marks) and its source conversation.
        Highlighting the same passage twice or running extraction again over the same chat, returns the existing item instead of
        making a copy.
      </p>

      <h2 id="decisions">Decision history</h2>
      <p>
        Decisions change. When one replaces another, YapShelf links them both ways and keeps both. Nothing is overwritten so you can
        always see what was decided before and why it changed.
      </p>
      <DecisionHistory />
      <ul>
        <li>Only decisions can replace decisions.</li>
        <li>A decision can be replaced only once and can replace only one earlier decision. Chains of any length are fine.</li>
        <li>A replacement that would create a loop is refused.</li>
        <li>Replaced decisions are hidden from lists and search by default and shown in the decision’s history.</li>
        <li>Deleting a decision in the middle of a chain reconnects the decisions on either side.</li>
      </ul>
      <p>
        YapShelf can also point out decisions that look like they contradict each other so you can decide which one stands.
      </p>

      <h2 id="extraction">Automatic extraction</h2>
      <p>
        In the reader, “Suggest knowledge from this chat” scans the conversation for decisions, questions, tasks and other items. The
        built-in extractor uses rules and runs entirely offline. Results arrive as suggestions for review and duplicates are
        skipped. For several chats, select them in Library and choose Find knowledge. Enable an installed browser model under Settings to use it for a run.
      </p>
    </DocsLayout>
  );
}
