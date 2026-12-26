import { useState } from 'react';
import { Route } from '../diagrams';
import { Choice } from './Choice';

const WAYS = [
  { id: 'search', name: 'Search only' },
  { id: 'follow', name: 'Search and follow links' },
] as const;

/** What an AI app finds with a search, and what it finds when it follows the links as well. */
export function SearchOrFollow() {
  const [way, setWay] = useState<(typeof WAYS)[number]['id']>('follow');
  const follow = way === 'follow';
  return (
    <div className="stays">
      <Choice label="How the AI app looks" options={WAYS} value={way} onChange={setWay} />
      <Route
        key={way}
        label="From the question to the answer"
        stops={[
          { name: 'You ask', text: 'Does my race training matter for the trail app?', then: 'search' },
          { name: 'Ten weeks to a half marathon', text: 'Has the words of your question in it', then: follow ? 'your link' : 'no further' },
          { name: 'GPS battery drain on long runs', text: follow ? 'Has the answer and none of those words' : 'Has the answer and is not found', off: !follow },
        ]}
      />
      <p className="stays__text" aria-live="polite">
        {follow
          ? 'You once linked the long run to the battery problem. The AI app sees that link with the first result, opens the second chat and can answer.'
          : 'Search finds the chat with those words in it and stops there. The useful part is one step away and the AI app does not know that it exists.'}
      </p>
    </div>
  );
}
