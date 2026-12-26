import { Route } from '../../components/diagrams';
import { DocsLayout } from '../../components/DocsLayout';

export default function ProjectsAndHighlights() {
  return (
    <DocsLayout lede={<p>Projects give conversations a home. Highlights mark the parts worth keeping.</p>}>
      <h2 id="projects">Projects</h2>
      <p>
        A project is a named collection of conversations, for example “Kitchen renovation” or “Learning Rust”. Conversations from
        different sites can sit side by side and one conversation can belong to several projects.
      </p>
      <ul>
        <li>Give a project a name, an optional description and a colour.</li>
        <li>Add conversations to it or remove them. Removing a conversation from a project does not delete the conversation.</li>
        <li>Archive a project you are done with; restore it whenever you like.</li>
      </ul>

      <h3 id="deleting">Deleting a project</h3>
      <p>
        Deleting a project never deletes its conversations; they are only unlinked. Its highlights and knowledge are kept and detached
        from the project, unless you choose to delete them too. Its memory and memory history are deleted with it.
      </p>

      <h2 id="memory">Project memory</h2>
      <p>
        Each project has a memory: a short Markdown document that says what the project is, what has been decided and what is still
        open. It is what you would tell a colleague or a new AI chat, to bring them up to speed.
      </p>
      <p>
        You write and edit it. YapShelf can draft one from the project’s conversations and knowledge but a draft is only saved when
        you save it. Every saved version is kept as a revision, with who made it: you or an AI client through MCP.
      </p>

      <h2 id="highlights">Highlights</h2>
      <p>Open a saved conversation and mark a whole message or select a passage inside it, as one of four types:</p>
      <dl className="type-list">
        <div>
          <dt>
            <span className="tag tag--decision">Decision</span>
          </dt>
          <dd>Something you settled. Decisions can later be replaced and both are kept.</dd>
        </div>
        <div>
          <dt>
            <span className="tag tag--idea">Idea</span>
          </dt>
          <dd>Something worth exploring.</dd>
        </div>
        <div>
          <dt>
            <span className="tag tag--question">Question</span>
          </dt>
          <dd>Something still open. Questions can be marked done.</dd>
        </div>
        <div>
          <dt>
            <span className="tag tag--note">Note</span>
          </dt>
          <dd>Anything else you want to find again.</dd>
        </div>
      </dl>
      <p>
        Add a comment to say why it matters and put it in a project. A highlight is a knowledge item like any other so it shows up
        in search, in the project’s decisions and in what the MCP server returns. See <a href="/docs/knowledge/">Knowledge and
        decisions</a>.
      </p>

      <h3 id="anchors">How highlights stay attached</h3>
      <p>
        A highlight stores the message it came from and the exact quoted text. When you save or import the conversation again,
        YapShelf looks for the message by its id, then by the exact quote, then by the quote ignoring spacing, case, smart quotes and
        Markdown marks.
      </p>
      <Route
        label="How a highlight finds its place again"
        stops={[
          { name: 'The message', text: 'By the id it had when you marked it', then: 'not there' },
          { name: 'The exact words', text: 'Anywhere in the chat', then: 'not there' },
          { name: 'Nearly the same words', text: 'Other spacing, capitals or marks', then: 'not there' },
          { name: 'Kept with its quote', text: 'Marked as having no source' },
        ]}
      />
      <p>
        If none of these match, for example because that message was edited away, the highlight is kept with its quote and marked as
        having no source. If you delete a conversation, its highlights are kept the same way. You never lose what you marked and it
        never silently points at the wrong text.
      </p>
    </DocsLayout>
  );
}
