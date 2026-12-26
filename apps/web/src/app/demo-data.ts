import type { KnowledgeType } from '@yapshelf/core/model';

export { DEMO_CONVERSATIONS, type DemoConversation } from './demo-chats';

/**
 * Sample content for "Try with demo data". Written to look like real use, but every id
 * starts with `demo-` and every item is tagged `demo`, so it can be found and removed.
 */

export interface DemoProject {
  key: string;
  name: string;
  description: string;
  color: 'moss' | 'clay' | 'sky' | 'plum';
  conversations: string[];
  memory: string;
}

export const DEMO_PROJECT_PREFIX = 'Demo project.';

export const DEMO_PROJECTS: DemoProject[] = [
  {
    key: 'trail',
    name: 'Trail app',
    description: `${DEMO_PROJECT_PREFIX} An offline-first app for weekend trail runs.`,
    color: 'moss',
    conversations: ['trail-data-model', 'offline-storage', 'map-tiles', 'pace-bug', 'watch-import', 'offline-maps-others', 'battery', 'elevation-gain'],
    memory:
      '## Goal\nAn offline-first app for weekend trail runs: plan a route, record a run, review it later.\n\n## Decided\n- Routes live in SQLite; GPX is exported on demand.\n- Maps use MapLibre GL with vector tiles packaged as PMTiles.\n\n## Open\n- How much map data to cache offline. Start with one region and measure.',
  },
  {
    key: 'kitchen',
    name: 'Kitchen renovation',
    description: `${DEMO_PROJECT_PREFIX} Replacing the kitchen, gas to induction.`,
    color: 'clay',
    conversations: ['countertops', 'electrical', 'kitchen-budget', 'cabinet-layout', 'extractor', 'tiles'],
    memory:
      '## Goal\nA kitchen that is easy to cook in every day.\n\n## Decided\n- Quartz countertops.\n- Keep 10% of the budget as contingency until the walls are open.\n\n## Open\n- Dedicated circuit for the induction hob: waiting on the electrician.',
  },
  {
    key: 'rust',
    name: 'Learning Rust',
    description: `${DEMO_PROJECT_PREFIX} Notes from learning Rust in the evenings.`,
    color: 'sky',
    conversations: ['rust-lifetimes', 'rust-errors', 'rust-cli', 'rust-traits'],
    memory: '## Goal\nWrite a small command-line tool in Rust without fighting the borrow checker.\n\n## Learned\n- Lifetimes describe, they do not extend.',
  },
  {
    key: 'race',
    name: 'Lisbon half marathon',
    description: `${DEMO_PROJECT_PREFIX} Training for a race and a weekend around it.`,
    color: 'plum',
    conversations: ['half-plan', 'race-day', 'lisbon-race', 'lisbon', 'lisbon-food', 'packing'],
    memory:
      '## Goal\nRun a half marathon in Lisbon and enjoy the weekend around it.\n\n## Decided\n- Three runs a week, long runs on trails.\n- Collect the number on Saturday.\n\n## Open\n- How to get to the start on Sunday morning.',
  },
];

export interface DemoItem {
  key: string;
  type: KnowledgeType;
  project?: string;
  /** Highlights: the conversation, the turn index and an exact passage from that turn. */
  source?: { conversation: string; turn: number; passage?: string };
  /** For items that are not highlights. */
  content?: string;
  title?: string;
  comment?: string;
}

export const DEMO_ITEMS: DemoItem[] = [
  {
    key: 'gpx-files',
    type: 'decision',
    project: 'trail',
    title: 'Store routes as GPX files on disk',
    source: { conversation: 'trail-data-model', turn: 1, passage: 'For a first version, store routes as GPX files on disk and keep only an index in the app.' },
  },
  {
    key: 'sqlite',
    type: 'decision',
    project: 'trail',
    title: 'Store routes in SQLite, export GPX on demand',
    source: { conversation: 'offline-storage', turn: 1, passage: 'Keep routes in SQLite and export GPX on demand.' },
    comment: 'Replaces the GPX-files plan: we need to filter by distance and elevation.',
  },
  {
    key: 'maplibre',
    type: 'decision',
    project: 'trail',
    title: 'Use MapLibre GL with PMTiles',
    source: { conversation: 'map-tiles', turn: 1, passage: 'Use MapLibre GL with vector tiles packaged as PMTiles for the regions you run in.' },
  },
  {
    key: 'cache-size',
    type: 'question',
    project: 'trail',
    title: 'How much map data should be cached offline?',
    source: { conversation: 'map-tiles', turn: 1, passage: 'The open question is how much to cache.' },
  },
  {
    key: 'pace-fix',
    type: 'solution',
    project: 'trail',
    title: 'Round total seconds once, then split',
    source: { conversation: 'pace-bug', turn: 1 },
  },
  {
    key: 'elevation-idea',
    type: 'idea',
    project: 'trail',
    content: 'Show elevation gain per kilometre in the run summary so hilly runs are not judged on pace alone.',
  },
  {
    key: 'quartz',
    type: 'decision',
    project: 'kitchen',
    title: 'Quartz countertops',
    source: { conversation: 'countertops', turn: 1, passage: 'For a kitchen that is cooked in every day, choose quartz' },
  },
  {
    key: 'circuit',
    type: 'task',
    project: 'kitchen',
    content: 'Ask the electrician whether the induction hob needs a dedicated circuit and get the answer in writing with the quote.',
  },
  {
    key: 'contingency',
    type: 'note',
    project: 'kitchen',
    title: 'Hold back the contingency',
    source: { conversation: 'kitchen-budget', turn: 1, passage: 'Hold the contingency back until the walls are open, because that is when surprises appear.' },
  },
  {
    key: 'duct',
    type: 'question',
    project: 'kitchen',
    title: 'Can the existing extractor duct be reused?',
    source: { conversation: 'kitchen-budget', turn: 2 },
  },
  {
    key: 'lifetimes',
    type: 'learning',
    project: 'rust',
    title: 'Lifetimes describe, they do not extend',
    source: {
      conversation: 'rust-lifetimes',
      turn: 1,
      passage: 'A lifetime annotation describes how long references must stay valid; it does not change how long values live.',
    },
  },
  {
    key: 'errors',
    type: 'decision',
    project: 'rust',
    title: 'thiserror in libraries, anyhow in binaries',
    source: { conversation: 'rust-errors', turn: 1, passage: 'Use thiserror in libraries and anyhow in binaries.' },
  },
  {
    key: 'climb-threshold',
    type: 'solution',
    project: 'trail',
    title: 'Count a climb only above 3 m',
    source: { conversation: 'elevation-gain', turn: 1, passage: 'Smooth the heights first, then count a climb only when it passes a threshold of about 3 m.' },
  },
  {
    key: 'three-runs',
    type: 'decision',
    project: 'race',
    title: 'Three runs a week, long run at the weekend',
    source: { conversation: 'half-plan', turn: 1, passage: 'Three runs a week are enough: an easy run, a run with some tempo in it and a long run at the weekend.' },
  },
  {
    key: 'start-line',
    type: 'question',
    project: 'race',
    content: 'How do we get to the start on Sunday morning, on the other side of the river?',
  },
  {
    key: 'nothing-new',
    type: 'learning',
    project: 'race',
    title: 'Nothing new on race day',
    source: { conversation: 'race-day', turn: 1, passage: 'Nothing new.' },
  },
  {
    key: 'first-rise',
    type: 'learning',
    title: 'Watch the dough, not the clock',
    source: { conversation: 'flat-loaf', turn: 1, passage: 'until the dough has grown by half and wobbles when you move the bowl, whatever the clock says.' },
  },
];

/** Decision history in the demo: [replaced, replacement]. */
export const DEMO_SUPERSEDES: [string, string][] = [['gpx-files', 'sqlite']];
