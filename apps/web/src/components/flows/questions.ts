/** What people ask an AI app that is connected to the sample library, with what it calls and finds. */
export interface Question {
  /** Short, for the button. */
  name: string;
  ask: string;
  /** The tools the AI app calls, what comes back and what that step is for. */
  calls: { tool: string; found: string; why: string }[];
  answer: string;
  /** Where to find what it did, if it changed something. */
  after: string;
}

export const QUESTIONS: Question[] = [
  {
    name: 'Join two subjects',
    ask: 'Does my race training matter for the trail app?',
    calls: [
      { tool: 'search_conversations', found: 'Ten weeks to a half marathon', why: 'It searches your chats for the words in the question.' },
      { tool: 'get_connections', found: 'You linked it to GPS battery drain on long runs', why: 'It asks what that chat is connected to. A search alone would stop before this.' },
    ],
    answer: 'Yes. Your long runs grow to 18 km and recording every second drains the battery. Take a position every 3 to 5 seconds instead.',
    after: 'It answers from two of your chats. Nothing in your library changed.',
  },
  {
    name: 'Recall a decision',
    ask: 'What did we decide about storing routes and why?',
    calls: [{ tool: 'get_project_decisions', found: 'Store routes in SQLite, export GPX on demand. It replaced: Store routes as GPX files on disk', why: 'It reads the decisions that stand in the project, each with the one it replaced.' }],
    answer: 'Routes go into SQLite and a GPX file is made when you export one. Your first plan was GPX files on disk and you replaced it.',
    after: 'It knows what was decided and what no longer counts.',
  },
  {
    name: 'Tidy up',
    ask: 'Put my baking chats in one group and link the flat loaf to the starter.',
    calls: [
      { tool: 'organize_chats', found: 'Four chats grouped as Bread', why: 'It leaves the change in your backup folder. YapShelf checks it and makes the group.' },
      { tool: 'link_items', found: 'Why the loaf came out flat, linked to Keeping a sourdough starter alive', why: 'The link goes the same way.' },
    ],
    answer: 'Done. The four baking chats are in a group and the two are linked.',
    after: 'Both changes are listed under Connections in YapShelf, each with an Undo.',
  },
  {
    name: 'Keep a note',
    ask: 'Write down what we worked out about the battery.',
    calls: [{ tool: 'create_note', found: 'Battery on long runs, waiting for you', why: 'It suggests a note. Your library is not changed yet.' }],
    answer: 'I suggested a note called Battery on long runs. You can approve it in YapShelf.',
    after: 'A note or a decision is only kept after you approve it.',
  },
];
