import { useState } from 'react';
import { Route } from '../diagrams';
import { Choice } from './Choice';

const CASES = [
  { id: 'done', name: 'The reply is finished' },
  { id: 'writing', name: 'It is still being written' },
  { id: 'empty', name: 'A message comes out empty' },
] as const;

const FOUND = { done: 'Every message is there', writing: 'The last reply is not finished', empty: 'One message has no text' };
const SAID = {
  done: 'The chat is saved. If you saved it before, the new messages are added and the ones you have stay.',
  writing: 'Nothing is saved and you are told to wait for the reply. Half a chat would look like a whole one later.',
  empty: 'Nothing is saved and you are told why. Reload the page and try again.',
};

/** What happens between Save and the library. */
export function SaveCheck() {
  const [now, setNow] = useState<(typeof CASES)[number]['id']>('done');
  const fine = now === 'done';
  return (
    <div className="stays">
      <Choice label="The state of the chat" options={CASES} value={now} onChange={setNow} />
      <Route
        key={now}
        label="From the open chat to your library"
        stops={[
          { name: 'The chat you have open', text: 'Only this page is read', then: 'you save' },
          { name: 'The check', text: FOUND[now], then: fine ? 'all fine' : 'stops here' },
          { name: 'Your library', text: fine ? 'Has the chat, with its pictures' : 'Stays as it was', off: !fine },
        ]}
      />
      <p className="stays__text" aria-live="polite">
        {SAID[now]}
      </p>
    </div>
  );
}
