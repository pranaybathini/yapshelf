import { Fragment, useState } from 'react';
import { Choice } from './flows/Choice';
import { MCP_PROMPTS, MCP_RESOURCES, MCP_TOOLS, type McpEntry } from '../site/mcp-data';

/** A long address may go on in the next line after a slash. */
const breakable = (name: string) =>
  name.split(/(?<=\w\}?\/)/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));

function EntryList({ entries, label }: { entries: McpEntry[]; label: string }) {
  return (
    <dl className="ref-list" aria-label={label}>
      {entries.map((e) => (
        <div key={e.name} className="ref-list__row">
          <dt>
            <code>{breakable(e.name)}</code>
            {e.writes && <span className="status status--write">Writes</span>}
          </dt>
          <dd>{e.summary}</dd>
        </div>
      ))}
    </dl>
  );
}

const KINDS = [
  { id: 'all', name: 'All' },
  { id: 'read', name: 'Look things up' },
  { id: 'write', name: 'Change something' },
] as const;

/** The tools, all of them or only those that read or write. */
function Tools() {
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('all');
  return (
    <>
      <Choice label="Which tools" options={KINDS} value={kind} onChange={setKind} />
      <EntryList entries={MCP_TOOLS.filter((t) => kind === 'all' || (kind === 'write') === !!t.writes)} label="Tools" />
    </>
  );
}

/** Tools, resources and prompts, with heading level chosen by the page. */
export function McpReference({ level = 2 }: { level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <>
      <H id="tools">Tools</H>
      <p>Actions the AI client can call. Reads come from your library file. Writes go to the inbox described below.</p>
      <Tools />
      <H id="resources">Resources</H>
      <p>Documents the client can open by address.</p>
      <EntryList entries={MCP_RESOURCES} label="Resources" />
      <H id="prompts">Prompts</H>
      <p>Ready-made starting points your client can offer you, for example as slash commands.</p>
      <EntryList entries={MCP_PROMPTS} label="Prompts" />
    </>
  );
}
