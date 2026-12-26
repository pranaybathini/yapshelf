import { useState } from 'react';

type Lane = 'now' | 'ask' | 'never';

const LANES: { id: Lane; name: string; text: string }[] = [
  { id: 'now', name: 'Right away, with an Undo', text: 'Links, tags, groups, stars, projects, prompts and diagrams. Each step is listed in YapShelf under Connections.' },
  { id: 'ask', name: 'After you approve it', text: 'New notes, decisions and other knowledge. They wait as suggestions.' },
  { id: 'never', name: 'Never', text: 'Deleting or archiving a chat or changing what you wrote. An AI app can edit only the items an AI app made.' },
];

const WISHES: { ask: string; lane: Lane; result: string }[] = [
  { ask: 'Link two chats', lane: 'now', result: 'Linked the flat loaf to the starter' },
  { ask: 'Tag a trip', lane: 'now', result: 'Tagged five chats #lisbon' },
  { ask: 'Draw a diagram', lane: 'now', result: 'Drew How a run gets into the app' },
  { ask: 'Write a note', lane: 'ask', result: 'Note: Battery on long runs' },
  { ask: 'Record a decision', lane: 'ask', result: 'Decision: a position every 5 seconds' },
  { ask: 'Delete a chat', lane: 'never', result: 'There is no tool for that' },
  { ask: 'Rewrite my note', lane: 'never', result: 'Your own words are left alone' },
];

/** Ask for something and see what YapShelf does with it. */
export function ChangeSorter() {
  const [wish, setWish] = useState<number>();
  const [answer, setAnswer] = useState<string>();
  const chosen = wish === undefined ? undefined : WISHES[wish]!;
  const ask = (index: number) => {
    setWish(index);
    setAnswer(undefined);
  };
  return (
    <div className="sorter">
      <p id="sorter-ask">Ask your AI app to</p>
      <ul className="player__questions" aria-labelledby="sorter-ask">
        {WISHES.map((w, i) => (
          <li key={w.ask}>
            <button type="button" aria-pressed={wish === i} onClick={() => ask(i)}>
              {w.ask}
            </button>
          </li>
        ))}
      </ul>
      <ul className="sorter__lanes" aria-live="polite">
        {LANES.map((lane) => (
          <li key={lane.id} data-lane={lane.id} data-on={chosen?.lane === lane.id || undefined}>
            <strong>{lane.name}</strong>
            <span>{lane.text}</span>
            {chosen?.lane === lane.id && (
              <div className="sorter__result" key={wish}>
                <p>{answer ?? chosen.result}</p>
                {!answer && lane.id === 'now' && (
                  <button type="button" className="button button--small" onClick={() => setAnswer('Undone. It is as it was before.')}>
                    Undo
                  </button>
                )}
                {!answer && lane.id === 'ask' && (
                  <>
                    <button type="button" className="button button--small" onClick={() => setAnswer('Kept. It is yours now.')}>
                      Approve
                    </button>
                    <button type="button" className="button button--small" onClick={() => setAnswer('Rejected. Nothing was kept.')}>
                      Reject
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
