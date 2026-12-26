import { useState } from 'react';
import { Route, type Stop } from '../diagrams';
import { Choice } from './Choice';

type Case = 'own' | 'ai' | 'two';

interface Scene {
  name: string;
  inside: Stop[];
  outside: Stop[];
  /** What crosses the line around your computer. */
  crosses?: string;
  text: string;
}

const BROWSER = { name: 'YapShelf in your browser', text: 'Your whole library' };

const SCENES: Record<Case, Scene> = {
  own: {
    name: 'By itself',
    inside: [{ ...BROWSER, then: 'copies to' }, { name: 'A folder you choose', text: 'Brings it back after a reinstall' }],
    outside: [],
    text: 'Nothing leaves your computer. There is no YapShelf server and no account so there is nowhere to send it.',
  },
  ai: {
    name: 'With an AI app',
    inside: [
      { ...BROWSER, then: 'copies to' },
      { name: 'A folder you choose', text: 'A plain copy of your library', then: 'is read by' },
      { name: 'The MCP connector', text: 'Started by your AI app, without a network port' },
    ],
    crosses: 'only what it looked up',
    outside: [{ name: 'The company behind the AI app', text: 'Reads it as part of your chat with it' }],
    text: 'The passages an AI app looks up become part of your chat with it. They go where the rest of that chat goes. You decide which apps to connect.',
  },
  two: {
    name: 'Two computers',
    inside: [{ ...BROWSER, then: 'locks with your passphrase' }, { name: 'A folder of your cloud drive', text: 'Files that only your passphrase opens' }],
    crosses: 'locked files',
    outside: [
      { name: 'Your cloud drive', text: 'Carries them and cannot read them', then: 'on to' },
      { name: 'Your other computer', text: 'Opens them with the same passphrase' },
    ],
    text: 'This is off until you turn it on. YapShelf never talks to your cloud drive. It only writes to a folder that the drive already keeps in step.',
  },
};

const CASES = (Object.keys(SCENES) as Case[]).map((id) => ({ id, name: SCENES[id].name }));

/** What stays on your computer and what does not, for the three ways to use YapShelf. */
export function StaysHere({ first = 'own' }: { first?: Case }) {
  const [now, setNow] = useState(first);
  const { inside, outside, crosses, text } = SCENES[now];
  return (
    <div className="stays">
      <Choice label="How you use YapShelf" options={CASES} value={now} onChange={setNow} />
      <div className="stays__map" key={now} data-out={outside.length || undefined}>
        <Route inside="On your computer" label="On your computer" stops={inside} />
        {crosses && (
          <p className="stays__crosses">
            <span>{crosses}</span>
          </p>
        )}
        {outside.length > 0 && (
          <div className="stays__outside">
            <p className="boundary__name">Outside</p>
            <Route label="Outside your computer" stops={outside} />
          </div>
        )}
      </div>
      <p className="stays__text" aria-live="polite">
        {text}
      </p>
    </div>
  );
}
