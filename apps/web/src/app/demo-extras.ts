import { drawScene, type DemoDrawing } from './demo-scene';
import { THUMBS } from './demo-thumbs';

/**
 * What the sample library has besides chats: notes, diagrams, links, a group, tags, stars and prompts.
 * In a text, `{{chat:key}}` and `{{diagram:key}}` become links to those things.
 */

export interface DemoNote {
  key: string;
  title: string;
  content: string;
  /** The chat it is about, if it is about one. A note needs none. */
  chat?: string;
  project?: string;
  daysAgo: number;
}

export const DEMO_NOTES: DemoNote[] = [
  {
    key: 'trail-state',
    title: 'Trail app: where it stands',
    project: 'trail',
    daysAgo: 8,
    content: [
      'Routes moved into the database after {{chat:offline-storage}} and the import from the watch follows {{chat:watch-import}}.',
      'How it all fits together is in {{diagram:run-import}}.',
      '## Next',
      '- [x] Round the seconds once\n- [x] Smooth the heights before adding them up\n- [ ] Measure one offline region\n- [ ] A setting for long runs: a point every 5 seconds',
      '> If a number looks wrong, check the import first. It was the import every time so far.',
    ].join('\n\n'),
  },
  {
    key: 'electrician',
    title: 'Questions for the electrician',
    chat: 'electrical',
    project: 'kitchen',
    daysAgo: 12,
    content: '1. Does the hob need its own circuit and with what rating?\n2. Is there room for it in the consumer unit?\n3. Who closes the wall afterwards?\n\nHe comes on Thursday. Have {{chat:kitchen-budget}} open for the numbers.',
  },
  {
    key: 'good-bread',
    title: 'Bread that finally worked',
    daysAgo: 5,
    content: '500 g flour, 375 g water, 100 g starter, 10 g salt.\n\nFirst rise **nine hours** in the oven with the light on. Shaped twice. Twenty minutes with the lid, twenty-two without.\n\nNext time: a little more salt and leave it to cool before cutting. Really.',
  },
];

export interface DemoDiagram extends DemoDrawing {
  key: string;
  title: string;
  daysAgo: number;
}

export const DEMO_DIAGRAMS: DemoDiagram[] = [
  {
    key: 'run-import',
    title: 'How a run gets into the app',
    daysAgo: 8,
    boxes: [
      { id: 'watch', text: 'Watch', x: 0, y: 120, colour: 'blue' },
      { id: 'import', text: 'Import', x: 260, y: 120, colour: 'yellow', chat: 'watch-import' },
      { id: 'known', text: 'Seen before?', x: 182, y: 290, colour: 'red', shape: 'diamond' },
      { id: 'database', text: 'SQLite', x: 540, y: 120, colour: 'green', chat: 'offline-storage' },
      { id: 'map', text: 'Map', x: 800, y: 20, colour: 'violet', chat: 'map-tiles' },
      { id: 'summary', text: 'Run summary', x: 800, y: 220, colour: 'violet' },
    ],
    arrows: [
      { from: 'watch', to: 'import', label: 'GPX file' },
      { from: 'import', to: 'known' },
      { from: 'import', to: 'database', label: 'run' },
      { from: 'database', to: 'map' },
      { from: 'database', to: 'summary' },
    ],
  },
  {
    key: 'race-weekend',
    title: 'Race weekend',
    daysAgo: 3,
    boxes: [
      { id: 'friday', text: 'Friday: fly in', x: 0, y: 0, colour: 'blue' },
      { id: 'number', text: 'Collect the number', x: 270, y: 0, colour: 'yellow' },
      { id: 'tiles', text: 'Tile museum', x: 305, y: 150, colour: 'violet' },
      { id: 'race', text: 'Sunday: race', x: 560, y: 0, colour: 'green', shape: 'ellipse' },
      { id: 'lunch', text: 'Long lunch in Alfama', x: 579, y: 170, colour: 'red' },
    ],
    arrows: [
      { from: 'friday', to: 'number' },
      { from: 'number', to: 'tiles' },
      { from: 'number', to: 'race' },
      { from: 'race', to: 'lunch' },
    ],
  },
];

/** The scene and the small picture of a diagram. `chatLink` gives the address of a chat. */
export const sceneOf = (diagram: DemoDiagram, chatLink: (key: string) => string): { scene: string; thumb?: string } => ({
  scene: drawScene(diagram, chatLink),
  thumb: THUMBS[diagram.key],
});

/** Chats linked by hand, some across subjects, which words alone would never connect. */
export const DEMO_LINKS: [string, string][] = [
  ['offline-storage', 'watch-import'],
  ['battery', 'half-plan'],
  ['race-day', 'packing'],
  ['oven', 'kitchen-budget'],
];

/** A group made by hand on the graph. */
export const DEMO_GROUP = { name: 'Bread', chats: ['starter', 'oven', 'flat-loaf', 'sourdough'] };

export const DEMO_TAGS: Record<string, string[]> = {
  running: ['half-plan', 'race-day', 'lisbon-race', 'battery'],
  home: ['countertops', 'electrical', 'tiles', 'oven'],
  'to try': ['lisbon-food', 'tiles', 'rust-cli'],
};

export const DEMO_STARS = ['offline-storage', 'half-plan', 'flat-loaf'];

export const DEMO_PROMPTS: { title: string; body: string }[] = [
  {
    title: 'Compare two options',
    body: 'Compare {{first option}} and {{second option}} for {{what it is for}}.\n\nStart with the one you would pick and why. Then say what would change your mind.',
  },
  {
    title: 'Explain it with an example',
    body: 'Explain {{topic}} to someone who knows {{what I know already}}. One short example first, then the rule behind it.',
  },
  {
    title: 'Look for holes in a plan',
    body: 'Here is my plan:\n\n{{plan}}\n\nWhat is most likely to go wrong and what would I notice first?',
  },
];
