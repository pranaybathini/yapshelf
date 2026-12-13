import { MCP_PROMPTS, MCP_RESOURCES, MCP_TOOLS, type McpEntry } from '../site/mcp-data';

function EntryList({ entries, label }: { entries: McpEntry[]; label: string }) {
  return (
    <dl className="ref-list" aria-label={label}>
      {entries.map((e) => (
        <div key={e.name} className="ref-list__row">
          <dt>
            <code>{e.name}</code>
            {e.writes && <span className="status status--write">Writes</span>}
          </dt>
          <dd>{e.summary}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tools, resources and prompts, with heading level chosen by the page. */
export function McpReference({ level = 2 }: { level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <>
      <H id="tools">Tools</H>
      <p>Actions the AI client can call. Reads come from your library file; writes go to the inbox described below.</p>
      <EntryList entries={MCP_TOOLS} label="Tools" />
      <H id="resources">Resources</H>
      <p>Documents the client can open by address.</p>
      <EntryList entries={MCP_RESOURCES} label="Resources" />
      <H id="prompts">Prompts</H>
      <p>Ready-made starting points your client can offer you, for example as slash commands.</p>
      <EntryList entries={MCP_PROMPTS} label="Prompts" />
    </>
  );
}
