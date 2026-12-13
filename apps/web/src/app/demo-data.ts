import type { KnowledgeType } from '@yapshelf/core/model';
import type { Provider } from '@yapshelf/core/schema';

/**
 * Sample content for "Try with demo data". Written to look like real use, but every id
 * starts with `demo-` and every item is tagged `demo`, so it can be found and removed.
 */

export interface DemoConversation {
  key: string;
  provider: Provider;
  title: string;
  daysAgo: number;
  model?: string;
  /** Alternating turns, starting with the user. */
  turns: string[];
}

export const DEMO_CONVERSATIONS: DemoConversation[] = [
  {
    key: 'trail-data-model',
    provider: 'chatgpt',
    title: 'Trail app data model',
    daysAgo: 41,
    model: 'gpt-4o',
    turns: [
      'I am building a small offline-first app for weekend trail runs. What should the data model look like for routes, runs and waypoints?',
      'A simple model that will grow well:\n\n- **Route**: id, name, distance, elevation gain, the track itself.\n- **Run**: id, route id, start time, duration, and the recorded track.\n- **Waypoint**: id, route id, position, label (water, junction, viewpoint).\n\nFor a first version, store routes as GPX files on disk and keep only an index in the app. GPX is the format every watch and mapping tool understands, so import and export come for free.',
      'Would that make it hard to search routes by distance or elevation later?',
      'Yes, somewhat. You would have to parse every file, or keep the derived numbers in the index and keep them in step with the files. If search matters, a database is the better home for routes.',
    ],
  },
  {
    key: 'offline-storage',
    provider: 'claude',
    title: 'Offline route storage',
    daysAgo: 30,
    turns: [
      'Revisiting storage for the trail app. Should routes live as GPX files, or in the database? I want to filter by distance and elevation.',
      'Given the filtering you want, the database should be the source of truth. Keep routes in SQLite and export GPX on demand. Store the track as an encoded polyline, with distance and elevation gain in their own columns so you can index them.\n\nWhen someone shares a route, generate the GPX at that moment. You lose nothing, and search stays fast.',
      'And importing GPX from my watch?',
      'Parse it once on import, compute distance and elevation gain, and write a row. Keep the original file name in a column if you want to show where it came from.',
    ],
  },
  {
    key: 'map-tiles',
    provider: 'claude',
    title: 'Offline map tiles',
    daysAgo: 24,
    turns: [
      'Which map library should I use for offline maps in the trail app?',
      'MapLibre GL is a good fit: open source, vector tiles, and it can read tiles from a local file. Use MapLibre GL with vector tiles packaged as PMTiles for the regions you run in.\n\nThe open question is how much to cache. A whole country at trail zoom levels can be several gigabytes; a 30 km radius around home is usually a few hundred megabytes.',
      'I will start with one region and measure.',
    ],
  },
  {
    key: 'pace-bug',
    provider: 'chatgpt',
    title: 'Pace calculation bug',
    daysAgo: 9,
    model: 'gpt-4o',
    turns: [
      'My pace sometimes shows as 4:60 per km. Here is the code:\n\n```ts\nconst min = Math.floor(secPerKm / 60);\nconst sec = Math.round(secPerKm % 60);\n```',
      'The seconds are rounded after the minutes are taken, so 299.6 seconds becomes 4 minutes and 60 seconds. Round the total seconds once, then split into minutes and seconds:\n\n```ts\nconst total = Math.round(secPerKm);\nconst min = Math.floor(total / 60);\nconst sec = total % 60;\n```',
      'That fixed it, thanks.',
    ],
  },
  {
    key: 'countertops',
    provider: 'claude',
    title: 'Countertops: quartz or marble',
    daysAgo: 20,
    turns: [
      'We cook a lot, with lemons and red wine. Quartz or marble for the kitchen countertops?',
      'Marble is beautiful but etches with acid and stains easily, so it will show lemon juice and wine within weeks. Quartz is non-porous, needs no sealing and resists stains. For a kitchen that is cooked in every day, choose quartz; if you love the look of marble, pick a quartz with a marble-like vein.',
      'Quartz it is. Any downside?',
      'It does not like direct heat, so use trivets for hot pans, and seams can be more visible than in natural stone.',
    ],
  },
  {
    key: 'electrical',
    provider: 'chatgpt',
    title: 'Induction hob wiring',
    daysAgo: 15,
    model: 'gpt-4o',
    turns: [
      'We are replacing a gas hob with induction. What should I ask the electrician?',
      'Ask whether the hob needs a dedicated circuit and what rating, since most full-size induction hobs draw far more than a normal socket circuit allows. Also ask about the condition of the consumer unit, and whether the cable run from the board is long enough to need a thicker cable. Get the answers in writing with the quote.',
    ],
  },
  {
    key: 'kitchen-budget',
    provider: 'chatgpt',
    title: 'Kitchen budget breakdown',
    daysAgo: 6,
    model: 'gpt-4o',
    turns: [
      'Help me split a kitchen budget: cabinets, countertops, appliances, electrics, labour, and a contingency.',
      'A common split for a mid-range renovation: cabinets 35%, labour 20%, appliances 15%, countertops 10%, electrics and plumbing 10%, and keep 10% as contingency. Hold the contingency back until the walls are open, because that is when surprises appear.',
      'Can the existing extractor duct be reused?',
      'Possibly, if it runs to the outside and is wide enough for the new hood. Check the diameter against the hood’s specification; a narrower duct makes the hood loud and weak.',
    ],
  },
  {
    key: 'rust-lifetimes',
    provider: 'claude',
    title: 'Rust lifetimes, finally',
    daysAgo: 12,
    turns: [
      'I keep fighting the borrow checker over lifetimes. What is a lifetime annotation actually doing?',
      'A lifetime annotation describes how long references must stay valid; it does not change how long values live. When you write `fn longest<\'a>(x: &\'a str, y: &\'a str) -> &\'a str`, you are promising the result will not outlive either input. The compiler checks the promise; it never extends anything.',
      'So the fix is usually to change ownership, not to add annotations?',
      'Often, yes. If the compiler complains, ask who owns the data and whether it should be returned as an owned `String` instead of a borrowed `&str`.',
    ],
  },
  {
    key: 'rust-errors',
    provider: 'chatgpt',
    title: 'Error handling: thiserror or anyhow',
    daysAgo: 5,
    model: 'gpt-4o',
    turns: [
      'Should I use thiserror or anyhow for errors in my Rust project?',
      'Both, in different places. Use thiserror in libraries and anyhow in binaries. Libraries should expose typed errors that callers can match on; applications mostly need to add context and report, which is what anyhow is for.',
    ],
  },
  {
    key: 'lisbon',
    provider: 'claude',
    title: 'Lisbon weekend itinerary',
    daysAgo: 3,
    turns: [
      'Plan a relaxed two-day weekend in Lisbon. We like walking, small museums and good food, not queues.',
      'Day one: Alfama in the morning before it gets busy, lunch near the castle, then the tile museum in the afternoon. Day two: tram or walk to Belém early, then the LX Factory area for lunch and an evening viewpoint at Senhora do Monte. Book the tile museum online; the rest needs no tickets.',
    ],
  },
  {
    key: 'sourdough',
    provider: 'chatgpt',
    title: 'Sourdough hydration maths',
    daysAgo: 1,
    model: 'gpt-4o',
    turns: [
      'My recipe is 500 g flour, 350 g water and 100 g starter at 100% hydration. What is the real hydration?',
      'Count the starter’s flour and water too: 50 g of each. That is 400 g water over 550 g flour, about 72.7% hydration, not the 70% the recipe suggests.',
    ],
  },
];

export interface DemoProject {
  key: string;
  name: string;
  description: string;
  color: 'moss' | 'clay' | 'sky';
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
    conversations: ['trail-data-model', 'offline-storage', 'map-tiles', 'pace-bug'],
    memory:
      '## Goal\nAn offline-first app for weekend trail runs: plan a route, record a run, review it later.\n\n## Decided\n- Routes live in SQLite; GPX is exported on demand.\n- Maps use MapLibre GL with vector tiles packaged as PMTiles.\n\n## Open\n- How much map data to cache offline. Start with one region and measure.',
  },
  {
    key: 'kitchen',
    name: 'Kitchen renovation',
    description: `${DEMO_PROJECT_PREFIX} Replacing the kitchen, gas to induction.`,
    color: 'clay',
    conversations: ['countertops', 'electrical', 'kitchen-budget'],
    memory:
      '## Goal\nA kitchen that is easy to cook in every day.\n\n## Decided\n- Quartz countertops.\n- Keep 10% of the budget as contingency until the walls are open.\n\n## Open\n- Dedicated circuit for the induction hob: waiting on the electrician.',
  },
  {
    key: 'rust',
    name: 'Learning Rust',
    description: `${DEMO_PROJECT_PREFIX} Notes from learning Rust in the evenings.`,
    color: 'sky',
    conversations: ['rust-lifetimes', 'rust-errors'],
    memory: '## Goal\nWrite a small command-line tool in Rust without fighting the borrow checker.\n\n## Learned\n- Lifetimes describe, they do not extend.',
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
    content: 'Show elevation gain per kilometre in the run summary, so hilly runs are not judged on pace alone.',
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
    content: 'Ask the electrician whether the induction hob needs a dedicated circuit, and get the answer in writing with the quote.',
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
];

/** Decision history in the demo: [replaced, replacement]. */
export const DEMO_SUPERSEDES: [string, string][] = [['gpx-files', 'sqlite']];
