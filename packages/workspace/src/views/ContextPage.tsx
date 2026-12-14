import { PageHeader } from '@yapshelf/ui';
import { ContextBuilder } from '../components/ContextBuilder';
import { useLibrary } from '../context';
import { plural } from '../format';

/** A context package for conversations picked in the library, with no project needed. */
export function ContextPage({ ids }: { ids: string[] }) {
  const library = useLibrary();
  const present = ids.filter((id) => library.conversationsById.has(id));
  return (
    <div className="ys-page ys-stack-lg">
      <PageHeader
        title="Context package"
        description={`A brief built from ${plural(present.length, 'conversation')}, ready to paste into any AI.`}
      />
      <ContextBuilder
        conversationIds={present}
        fileTitle="Context from selected conversations"
        intro="Decisions, open questions and short excerpts from the conversations you picked. Only approved knowledge is included."
      />
    </div>
  );
}
