// @vitest-environment happy-dom
import { act } from 'react';
import { DEMO_CONVERSATIONS } from '../../src/app/demo-data';
import { ChangeSorter } from '../../src/components/flows/ChangeSorter';
import { LibraryFlow } from '../../src/components/flows/LibraryFlow';
import { McpPlayer } from '../../src/components/flows/McpPlayer';
import { QUESTIONS } from '../../src/components/flows/questions';
import { StaysHere } from '../../src/components/flows/StaysHere';
import { HERO_GRAPH } from '../../src/components/hero/graph-data';
import { McpSetup } from '../../src/components/McpSetup';
import { MCP_TOOLS } from '../../src/site/mcp-data';
import { byName, click, show } from './page';

/** Lets the test say when something is in view and whether less movement is wanted. */
function browser({ calm }: { calm: boolean }) {
  let see = () => {};
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        see = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  return { see: () => act(() => see()) };
}

const later = () => document.querySelectorAll('[data-later]').length;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('questions to an AI app', () => {
  it('uses only tools that the connector has and chats that are in the sample library', () => {
    const tools = new Set(MCP_TOOLS.map((t) => t.name));
    for (const call of QUESTIONS.flatMap((q) => q.calls)) expect(tools, call.tool).toContain(call.tool);
    const titles = DEMO_CONVERSATIONS.map((c) => c.title);
    for (const title of ['Ten weeks to a half marathon', 'GPS battery drain on long runs', 'Why the loaf came out flat', 'Keeping a sourdough starter alive']) {
      expect(titles).toContain(title);
      expect(JSON.stringify(QUESTIONS)).toContain(title);
    }
  });

  it('says that a change can be undone or approved the way the connector does it', () => {
    const writes = new Set(MCP_TOOLS.filter((t) => t.writes).map((t) => t.name));
    for (const q of QUESTIONS) {
      const changes = q.calls.some((c) => writes.has(c.tool));
      expect(/Undo|approve/.test(q.after), q.name).toBe(changes);
    }
  });
});

describe('the player', () => {
  it('has everything there from the start and plays once when it is seen', () => {
    vi.useFakeTimers();
    const { see } = browser({ calm: false });
    show(<McpPlayer />);
    expect(later()).toBe(0);
    see();
    expect(later()).toBe(3);
    act(() => vi.advanceTimersByTime(2200));
    expect(later()).toBe(2);
    for (let i = 0; i < 4; i++) act(() => vi.advanceTimersByTime(2200));
    expect(later()).toBe(0);
    expect(byName('button', 'Play again')).toBeTruthy();
  });

  it('goes step by step by hand', () => {
    const { see } = browser({ calm: false });
    show(<McpPlayer />);
    see();
    click(byName('button', 'Next'));
    expect(document.querySelector('[data-now] code')!.textContent).toBe('search_conversations');
    click(byName('button', 'Back'));
    expect(document.querySelector('[data-now]')).toBeNull();
    expect(byName('button', 'Back').hasAttribute('disabled')).toBe(true);
  });

  it('shows the whole of another question at once when less movement is wanted', () => {
    const { see } = browser({ calm: true });
    show(<McpPlayer />);
    see();
    click(byName('button', 'Keep a note'));
    expect(later()).toBe(0);
    expect(document.body.textContent).toContain('create_note');
  });
});

describe('the drawings to choose in', () => {
  it('counts the chats of the app that is chosen', () => {
    show(<LibraryFlow />);
    click(byName('button', 'Gemini'));
    const gemini = HERO_GRAPH.chats.filter((c) => c.app === 'gemini').length;
    expect(document.querySelector('.hub__library p')!.textContent).toContain(`${gemini} of these came from Gemini`);
    expect(document.querySelectorAll('.hub__shelf [data-on]')).toHaveLength(gemini);
    click(byName('button', 'Gemini'));
    expect(document.querySelectorAll('.hub__shelf [data-on]')).toHaveLength(0);
  });

  it('draws something outside your computer only when something leaves it', () => {
    show(<StaysHere />);
    expect(document.querySelector('.stays__outside')).toBeNull();
    click(byName('button', 'With an AI app'));
    expect(document.querySelector('.stays__outside')!.textContent).toContain('The company behind the AI app');
    expect(document.querySelector('.stays__crosses')!.textContent).toBe('only what it looked up');
  });

  it('offers an undo, an approval or nothing', () => {
    show(<ChangeSorter />);
    click(byName('button', 'Link two chats'));
    click(byName('button', 'Undo'));
    expect(document.body.textContent).toContain('It is as it was before');
    click(byName('button', 'Write a note'));
    expect(byName('button', 'Approve')).toBeTruthy();
    click(byName('button', 'Delete a chat'));
    expect(document.querySelectorAll('.sorter__result button')).toHaveLength(0);
  });

  it('shows how to connect one AI app at a time', () => {
    const page = show(<McpSetup />);
    const shown = () => [...page.querySelectorAll('pre')].filter((p) => !p.closest('[hidden]')).length;
    expect(shown()).toBe(0);
    expect(byName('a', 'Download yapshelf.mcpb').closest('[hidden]')).toBeNull();
    click(byName('button', 'Codex'));
    expect(shown()).toBe(1);
    expect(byName('a', 'Download yapshelf.mcpb').closest('[hidden]')).not.toBeNull();
  });
});
