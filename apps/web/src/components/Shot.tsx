/** The size of each picture, as made by scripts/shots.mjs with two pixels for one. */
const SIZES = {
  graph: [1976, 1306],
  chat: [1976, 1306],
  note: [1586, 1160],
  diagram: [1616, 1160],
  words: [1794, 1204],
} as const;

export type ShotName = keyof typeof SIZES;
export const isShot = (name: string): name is ShotName => name in SIZES;

const THEMES = ['paper', 'light', 'dark'] as const;

/** A picture of the app with the sample library. Only the one for the theme in use is loaded. */
export function Shot({ name, alt = SHOT_ALT[name] }: { name: ShotName; alt?: string }) {
  const [width, height] = SIZES[name];
  return (
    <div className={`shot shot--${name}`}>
      {THEMES.map((theme) => (
        <img key={theme} className={`shot__${theme}`} src={`/shots/${name}-${theme}.webp`} width={width / 2} height={height / 2} alt={alt} loading="lazy" decoding="async" />
      ))}
    </div>
  );
}

export const SHOT_ALT: Record<ShotName, string> = {
  graph:
    'The graph of the sample library: 28 chats as dots in five colours, with names such as Trail app, Lisbon half marathon and Bread and lines between chats that belong together. Beside it, a list of what is worth a look.',
  chat: 'One chat selected in the graph, GPS battery drain on long runs. Its six connections are bright, everything else is grey and the list beside it says why each one is connected.',
  note: 'The Notes page with a note called Trail app: where it stands. It has links to two chats and a diagram and a to-do list with two of four done.',
  diagram: 'A diagram on the board: a watch sends a GPX file to an import, which saves the run in SQLite, which feeds the map and the run summary.',
  words: 'The words of the sample library as a cloud. Blue words are said more by you, orange ones more by the AI. Beside it, lists of what stands out.',
};
