/** What the YapShelf MCP server exposes. Shared by the MCP page and the MCP docs. */

export interface McpEntry {
  name: string;
  summary: string;
  writes?: boolean;
}

export const MCP_TOOLS: McpEntry[] = [
  { name: 'library_overview', summary: 'What is in your library: chats per app and month, projects, topics and the words that come up most.' },
  { name: 'list_conversations', summary: 'The chats of a period, a project, a topic, an app or a tag, newest first. For “what did I talk about last week?”.' },
  { name: 'search_conversations', summary: 'Full-text search over saved conversations and their messages, with snippets. Can be limited to a period.' },
  { name: 'get_conversation', summary: 'One conversation’s messages, returned as quoted data with its source and date.' },
  { name: 'search_knowledge', summary: 'Search decisions, ideas, questions, notes, learnings, solutions, tasks and references.' },
  { name: 'get_knowledge', summary: 'One note, decision or other item in full with what it links to or the words in a diagram.' },
  {
    name: 'get_connections',
    summary: 'What a chat, note, decision, diagram or project is connected to and why: your links, what points at it, what was kept from it, one step further and chats close in wording.',
  },
  { name: 'get_project', summary: 'A project’s name, description, conversations and knowledge counts.' },
  {
    name: 'get_project_context',
    summary: 'A ready-to-use context package: project memory, current decisions, open questions and excerpts, within a size limit.',
  },
  { name: 'get_project_decisions', summary: 'The decisions that currently stand in a project, each with what it replaced.' },
  { name: 'save_knowledge', summary: 'Suggests a new knowledge item. It waits for your approval.', writes: true },
  { name: 'create_note', summary: 'Suggests a note, for example a summary of the session. It waits for your approval.', writes: true },
  { name: 'create_project', summary: 'Creates a project, recorded in your activity log as made by an AI client.', writes: true },
  { name: 'link_items', summary: 'Links two chats or a note with a chat, a note or a diagram. Takes a link away again when you ask.', writes: true },
  {
    name: 'organize_chats',
    summary: 'Tags, groups, stars or files chats in a project, up to 100 in one step. It cannot archive or delete.',
    writes: true,
  },
  { name: 'create_diagram', summary: 'Draws a diagram from boxes and arrows and a box can lead to a chat or a note. You move things from there.', writes: true },
  { name: 'save_prompt', summary: 'Adds a prompt to your prompt library, ready to insert with “/”.', writes: true },
  {
    name: 'update_knowledge',
    summary: 'Edits an item’s title, content, status or tags. Only items an AI client created; never yours.',
    writes: true,
  },
];

export const MCP_RESOURCES: McpEntry[] = [
  { name: 'yapshelf://profile', summary: 'A short overview of your library: counts, projects and recent activity.' },
  { name: 'yapshelf://projects', summary: 'Every project, with its description and size.' },
  { name: 'yapshelf://projects/{id}', summary: 'One project in detail.' },
  { name: 'yapshelf://projects/{id}/memory', summary: 'The project’s current memory, in Markdown.' },
  { name: 'yapshelf://projects/{id}/decisions', summary: 'The project’s current decisions and their history.' },
  { name: 'yapshelf://conversations/{id}', summary: 'One conversation, as quoted data.' },
  { name: 'yapshelf://notes/{id}', summary: 'One of your notes, with what it links to.' },
  { name: 'yapshelf://diagrams/{id}', summary: 'The words in one of your diagrams.' },
];

export const MCP_PROMPTS: McpEntry[] = [
  { name: 'continue_project', summary: 'Pick up a project where you left off, with its memory and current decisions.' },
  { name: 'prepare_project_handoff', summary: 'Write a short, source-linked handoff of a project for another AI client to continue.' },
  { name: 'research_history', summary: 'Look through past conversations for what you already know about a topic.' },
  { name: 'review_decisions', summary: 'Go through a project’s decisions and point out ones that conflict or look stale.' },
  { name: 'summarize_project', summary: 'Draft an updated project memory for you to review and save.' },
  { name: 'find_previous_solution', summary: 'Find how you solved a similar problem before, with the source conversation.' },
  { name: 'capture_session', summary: 'At the end of a session, suggest the decisions and notes worth keeping.' },
];

export const LIBRARY_PLACEHOLDER = '/path/to/your/YapShelf folder';

/** The connector, built with the site. */
export const CONNECTOR = { bundle: '/downloads/yapshelf.mcpb', script: '/downloads/yapshelf-mcp.mjs' } as const;
const SCRIPT = `${LIBRARY_PLACEHOLDER}/yapshelf-mcp.mjs`;

/** Configuration for clients, with the connector kept in the backup folder. */
export const MCP_CONFIG = {
  claudeCode: `claude mcp add yapshelf -- node "${SCRIPT}" --library "${LIBRARY_PLACEHOLDER}"`,
  codex: `codex mcp add yapshelf -- node "${SCRIPT}" --library "${LIBRARY_PLACEHOLDER}"`,
  json: JSON.stringify({ mcpServers: { yapshelf: { command: 'node', args: [SCRIPT, '--library', LIBRARY_PLACEHOLDER] } } }, null, 2),
} as const;
