import { currentBranch, parseClaudeExport } from '../../src/core/import/claude';
import { CLAUDE_ID_1, CLAUDE_ID_2, claudeExport, claudePageConversation } from '../fixtures/data';
import { claudeConversationToModel } from '../../src/core/import/claude';

describe('Claude export parser', () => {
  const { conversations, skipped } = parseClaudeExport(claudeExport, 5);

  it('parses conversations and skips empty ones', () => {
    expect(conversations.map((c) => c.sourceId)).toEqual([CLAUDE_ID_1, CLAUDE_ID_2]);
    expect(skipped).toBe(1);
  });

  it('renders text blocks, artifacts and attachments, and leaves out thinking', () => {
    const c = conversations[0]!;
    expect(c.messages[0]!.content).toBe('Plan three days in Lisbon\n\n*Attached: flights.pdf*');
    const reply = c.messages[1]!.content;
    expect(reply).toContain('Day 1: Alfama and the castle.');
    expect(reply).toContain('**Itinerary**\n\n```markdown\n| Day | Plan |');
    expect(reply).not.toContain('internal');
    expect(c.url).toBe(`https://claude.ai/chat/${CLAUDE_ID_1}`);
    expect(c.createdAt).toBe(Date.parse('2024-11-20T10:00:00Z'));
  });

  it('falls back to the text field when there are no content blocks', () => {
    const c = conversations[1]!;
    expect(c.title).toBe('Untitled conversation');
    expect(c.messages.map((m) => m.content)).toEqual(['Hello', 'Hi! How can I help?']);
  });
});

describe('Claude page data', () => {
  it('keeps only the branch that ends at the current leaf', () => {
    const c = claudeConversationToModel(claudePageConversation, 9, 'page-data')!;
    expect(c.messages.map((m) => m.id)).toEqual(['p-u1', 'p-a1', 'p-u2', 'p-a2']);
    expect(c.messages[1]!.content).toContain('CREATE INDEX');
    expect(c.messages[1]!.model).toBe('claude-sonnet-4-5');
    expect(c.capturedVia).toBe('page-data');
  });

  it('sorts by index when there is no tree', () => {
    const list = currentBranch(
      [
        { uuid: 'b', index: 1 },
        { uuid: 'a', index: 0 },
      ],
      undefined,
    );
    expect(list.map((m) => m.uuid)).toEqual(['a', 'b']);
  });
});
