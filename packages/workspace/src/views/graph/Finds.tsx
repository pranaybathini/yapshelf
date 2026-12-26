import type { Find } from '@yapshelf/core/finds';
import { clusterTitle } from '@yapshelf/core/graph';
import { formatDate, plural, providerLabel } from '../../format';
import type { Listing } from './lanes';

const quoted = (label: string) => `“${clusterTitle({ label })}”`;

function wordsFor(find: Find): { title: string; detail: string } {
  switch (find.kind) {
    case 'growing':
      return { title: `${quoted(find.topic)} is growing`, detail: `${find.count} of its ${find.of} chats are from the last ${find.days} days.` };
    case 'quiet':
      return { title: `${quoted(find.topic)} went quiet`, detail: `Nothing new since ${formatDate(find.since)}.` };
    case 'bridge':
      return { title: `One chat ties ${find.topics} topics together`, detail: find.title };
    case 'twice':
      return { title: `The same subject in ${providerLabel(find.providers[0])} and ${providerLabel(find.providers[1])}`, detail: find.titles[0] === find.titles[1] ? find.titles[0] : find.titles.join(' · ') };
    case 'unanswered':
      return { title: `${plural(find.ids.length, 'chat')} without an answer`, detail: 'The last message is yours.' };
    case 'alone':
      return { title: `${plural(find.ids.length, 'chat')} linked to nothing`, detail: 'Link them yourself or add a tag.' };
  }
}

export function Finds({ finds, onSelect, onOpen }: { finds: Find[]; onSelect: (id: string) => void; onOpen: (listing: Listing) => void }) {
  return (
    <section aria-labelledby="graph-finds">
      <h2 id="graph-finds" className="ys-section__title">
        Worth a look
      </h2>
      <ul className="ys-topics">
        {finds.map((find) => {
          const { title, detail } = wordsFor(find);
          return (
            <li key={find.kind}>
              <button type="button" onClick={() => (find.kind === 'bridge' ? onSelect(find.ids[0]) : onOpen({ title, detail, ids: find.ids }))}>
                <span className="ys-finds__text">
                  {title}
                  <small>{detail}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
