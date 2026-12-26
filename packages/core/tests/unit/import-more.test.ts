import { importFromBytes, ImportError } from '../../src/import/files';

const bytes = (s: string) => new TextEncoder().encode(s);
const line = (o: unknown) => JSON.stringify(o);

const session = [
  line({ type: 'summary', summary: 'Fix the login bug' }),
  line({ type: 'user', uuid: 'u1', sessionId: 's-123', timestamp: '2026-03-01T10:00:00Z', message: { role: 'user', content: 'Why does login fail?' } }),
  line({ type: 'user', uuid: 'meta', sessionId: 's-123', isMeta: true, message: { role: 'user', content: 'caveat text' } }),
  line({ type: 'user', uuid: 'cmd', sessionId: 's-123', message: { role: 'user', content: '<command-name>/clear</command-name>' } }),
  line({
    type: 'assistant',
    uuid: 'a1',
    sessionId: 's-123',
    timestamp: '2026-03-01T10:00:09Z',
    message: { role: 'assistant', model: 'claude-x', content: [{ type: 'thinking', text: 'hmm' }, { type: 'text', text: 'Let me look.' }, { type: 'tool_use', name: 'Read' }] },
  }),
  line({ type: 'user', uuid: 'tr', sessionId: 's-123', message: { role: 'user', content: [{ type: 'tool_result', content: 'file text' }] } }),
  line({ type: 'assistant', uuid: 'a2', sessionId: 's-123', isSidechain: true, message: { role: 'assistant', content: [{ type: 'text', text: 'side' }] } }),
  line({ type: 'assistant', uuid: 'a3', sessionId: 's-123', timestamp: '2026-03-01T10:01:00Z', message: { role: 'assistant', content: [{ type: 'text', text: 'The token expires early.' }] } }),
].join('\n');

describe('Claude Code sessions', () => {
  it('keeps only what was said, titled from the summary', () => {
    const r = importFromBytes(bytes(session), 'abc.jsonl');
    expect(r.kind).toBe('claude-code');
    const [c] = r.conversations;
    expect(c).toMatchObject({ id: 'claude-code:s-123', provider: 'claude-code', title: 'Fix the login bug', capturedVia: 'export' });
    expect(c!.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'Why does login fail?'],
      ['assistant', 'Let me look.'],
      ['assistant', 'The token expires early.'],
    ]);
    expect(c!.createdAt).toBe(Date.parse('2026-03-01T10:00:00Z'));
    expect(c!.messages[1]!.model).toBe('claude-x');
  });

  it('titles from the first prompt when there is no summary, and counts damaged lines', () => {
    const noSummary = session.split('\n').slice(1).join('\n') + '\n{broken';
    const r = importFromBytes(bytes(noSummary), 's.jsonl');
    expect(r.conversations[0]!.title).toBe('Why does login fail?');
    expect(r.skipped).toBe(1);
  });

  it('says so when a session has no messages', () => {
    const empty = line({ type: 'summary', summary: 'x', sessionId: 's' });
    expect(() => importFromBytes(bytes(empty), 'e.jsonl')).toThrow(ImportError);
  });
});

describe('Markdown and text transcripts', () => {
  const md = ['Some intro that is ignored.', '', '## You', 'What is a monad?', '', '## Assistant', 'A monad is a design pattern.', '', '```', 'You: not a turn', '```', '', '**You:** Thanks', '**Gemini:** Welcome'].join('\n');

  it('reads speaker lines, ignores fenced code, and names the chat after the file', () => {
    const r = importFromBytes(bytes(md), 'monads.md');
    expect(r.kind).toBe('transcript');
    const [c] = r.conversations;
    expect(c).toMatchObject({ provider: 'other', title: 'monads' });
    expect(c!.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(c!.messages[1]!.content).toContain('You: not a turn');
    expect(c!.messages[2]!.content).toBe('Thanks');
  });

  it('gives the same id for the same text, so a second import updates instead of duplicating', () => {
    const a = importFromBytes(bytes(md), 'a.md').conversations[0]!;
    const b = importFromBytes(bytes(md), 'a.md').conversations[0]!;
    expect(a.id).toBe(b.id);
  });

  it('does not mistake ordinary prose for a transcript', () => {
    expect(() => importFromBytes(bytes('A short story.\nQ is a letter.\nNothing else.'), 'notes.txt')).toThrow(/was not recognised/);
  });

  it('does not split a reply at lines that merely look like a speaker, such as "A:", "Q:" or "Answer:"', () => {
    const text = ['You: Give me a quiz', 'Assistant: Here you go:', 'Q: What is 2+2?', 'A: 4', 'Answer: four', 'Me: not me either', 'You: Thanks', 'Gemini: Welcome'].join('\n');
    const r = importFromBytes(bytes(text), 'quiz.txt');
    const messages = r.conversations[0]!.messages;
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(messages[1]!.content).toBe('Here you go:\nQ: What is 2+2?\nA: 4\nAnswer: four\nMe: not me either');
  });

  it('still reads a chat written as Q: and A:', () => {
    const r = importFromBytes(bytes('Q: Why is the sky blue?\nA: Rayleigh scattering.\nQ: And sunsets?\nA: The same, at a long angle.'), 'qa.txt');
    expect(r.conversations[0]!.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  });

  it('round-trips YapShelf Markdown-style turns', () => {
    const text = 'You: hello\n\nAssistant: hi there\n';
    const r = importFromBytes(bytes(text), 'x.txt');
    expect(r.conversations[0]!.messages).toHaveLength(2);
  });
});

describe('YapShelf Markdown export', () => {
  it('can be imported back as a chat', async () => {
    const { renderEntries } = await import('../../src/exporters');
    const { DEFAULT_EXPORT_OPTIONS } = await import('../../src/exporters/types');
    const c = {
      id: 'chatgpt:abc12345',
      provider: 'chatgpt' as const,
      sourceId: 'abc12345',
      kind: 'conversation' as const,
      title: 'Round trip',
      savedAt: 1,
      capturedVia: 'export' as const,
      schemaVersion: 1 as const,
      messages: [
        { id: 'm1', role: 'user' as const, content: 'Hello there' },
        { id: 'm2', role: 'assistant' as const, content: 'Hi!', model: 'gpt-4o' },
      ],
    };
    const text = new TextDecoder().decode(renderEntries([{ conversation: c, highlights: [] }], 'md', DEFAULT_EXPORT_OPTIONS));
    const r = importFromBytes(bytes(text), 'Round trip.md');
    expect(r.conversations[0]!.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'Hello there'],
      ['assistant', 'Hi!'],
    ]);
  });
});

it.each(['Grok','DeepSeek','Gemini','Perplexity','Copilot'])('imports a labeled %s transcript offline',label=>{
  const result=importFromBytes(bytes('You: Question\n'+label+': A reply'),'chat.md');
  expect(result.conversations[0]?.messages[1]).toMatchObject({role:'assistant',content:'A reply'});
});
