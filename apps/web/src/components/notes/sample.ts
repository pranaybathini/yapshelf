import { DEMO_CONVERSATIONS } from '../../app/demo-data';
import { DEMO_DIAGRAMS, DEMO_NOTES } from '../../app/demo-extras';
import type { Provider } from '@yapshelf/core/schema';

/** The notes of the sample library, for the laptop on the home page. */
export interface SampleNote {
  title: string;
  text: string;
  when: string;
}

/** What a link in a note leads to. */
export interface Linked {
  title: string;
  app?: Provider;
  /** The first question and answer of a chat, or what a diagram shows. */
  words: string[];
  /** The notes that link to it. */
  from: string[];
}

const LINK = /\{\{(chat|diagram):([\w-]+)\}\}/g;
const daysAgo = (days: number) => (days < 7 ? `${days} days ago` : days < 14 ? 'last week' : `${Math.round(days / 7)} weeks ago`);

const titleOf = (kind: string, key: string) => (kind === 'chat' ? DEMO_CONVERSATIONS.find((c) => c.key === key)! : DEMO_DIAGRAMS.find((d) => d.key === key)!).title;

export const NOTES: SampleNote[] = [...DEMO_NOTES]
  .sort((a, b) => a.daysAgo - b.daysAgo)
  .map((n) => ({ title: n.title, when: daysAgo(n.daysAgo), text: n.content.replace(LINK, (_, kind: string, key: string) => `[${titleOf(kind, key)}](${kind}/${key})`) }));

/** The note that is open at first. It has links, to-dos and a quote. */
export const FIRST_NOTE = NOTES.findIndex((n) => n.title.startsWith('Trail app'));

export function linkedTo(address: string, notes: readonly SampleNote[]): Linked | undefined {
  const [kind, key] = address.split('/');
  const from = notes.filter((n) => n.text.includes(`](${address})`)).map((n) => n.title);
  if (kind === 'diagram') {
    const diagram = DEMO_DIAGRAMS.find((d) => d.key === key);
    return diagram && { title: diagram.title, words: ['A diagram on the board. Its shapes can link to chats and notes as well.'], from };
  }
  const chat = DEMO_CONVERSATIONS.find((c) => c.key === key);
  return chat && { title: chat.title, app: chat.provider, words: chat.turns.slice(0, 2).map((turn) => turn.split('\n\n')[0]!), from };
}

/** Ticks a to-do, or takes the tick away. `index` counts them from the top. */
export function ticked(text: string, index: number, done: boolean): string {
  let seen = -1;
  return text.replace(/^(\s*[-*] )\[[ xX]\]/gm, (box, before: string) => (++seen === index ? `${before}[${done ? 'x' : ' '}]` : box));
}

/** What a note starts with, without the marks, for the list. */
export const beginning = (text: string) =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_#>`]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 90);
