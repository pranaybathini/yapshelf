/** What the YapShelf MCP server exposes. Shared by the MCP page and the MCP docs. */

export interface McpEntry {
  name: string;
  summary: string;
  writes?: boolean;
}

export const MCP_TOOLS: McpEntry[] = [
  { name: 'search_conversations', summary: 'Full-text search over saved conversations and their messages, with snippets.' },
  { name: 'get_conversation', summary: 'One conversation’s messages, returned as quoted data with its source and date.' },
  { name: 'search_knowledge', summary: 'Search decisions, ideas, questions, notes, learnings, solutions, tasks and references.' },
  { name: 'get_project', summary: 'A project’s name, description, conversations and knowledge counts.' },
  {
    name: 'get_project_context',
    summary: 'A ready-to-use context package: project memory, current decisions, open questions and excerpts, within a size limit.',
  },
  { name: 'get_project_decisions', summary: 'The decisions that currently stand in a project, each with what it replaced.' },
  { name: 'save_knowledge', summary: 'Suggests a new knowledge item. It waits for your approval.', writes: true },
  { name: 'create_note', summary: 'Suggests a note, for example a summary of the session. It waits for your approval.', writes: true },
  { name: 'create_project', summary: 'Creates a project, recorded in your activity log as made by an AI client.', writes: true },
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
];

export const MCP_PROMPTS: McpEntry[] = [
  { name: 'continue_project', summary: 'Pick up a project where you left off, with its memory and current decisions.' },
  { name: 'research_history', summary: 'Look through past conversations for what you already know about a topic.' },
  { name: 'review_decisions', summary: 'Go through a project’s decisions and point out ones that conflict or look stale.' },
  { name: 'summarize_project', summary: 'Draft an updated project memory for you to review and save.' },
  { name: 'find_previous_solution', summary: 'Find how you solved a similar problem before, with the source conversation.' },
  { name: 'capture_session', summary: 'At the end of a session, suggest the decisions and notes worth keeping.' },
];

export const LIBRARY_PLACEHOLDER = '/path/to/your/YapShelf folder';

/** Configuration for clients, using the published package. */
export const MCP_CONFIG = {
  claudeDesktop: JSON.stringify(
    {
      mcpServers: {
        yapshelf: { command: 'npx', args: ['-y', '@yapshelf/mcp', '--library', LIBRARY_PLACEHOLDER] },
      },
    },
    null,
    2,
  ),
  claudeCode: `claude mcp add yapshelf -- npx -y @yapshelf/mcp --library "${LIBRARY_PLACEHOLDER}"`,
  cursor: JSON.stringify(
    {
      mcpServers: {
        yapshelf: { command: 'npx', args: ['-y', '@yapshelf/mcp', '--library', LIBRARY_PLACEHOLDER] },
      },
    },
    null,
    2,
  ),
  fromSource: `node /path/to/yapshelf/apps/mcp/dist/index.js --library "${LIBRARY_PLACEHOLDER}"`,
  fromSourceDesktop: JSON.stringify(
    {
      mcpServers: {
        yapshelf: {
          command: 'node',
          args: ['/path/to/yapshelf/apps/mcp/dist/index.js', '--library', LIBRARY_PLACEHOLDER],
        },
      },
    },
    null,
    2,
  ),
} as const;
