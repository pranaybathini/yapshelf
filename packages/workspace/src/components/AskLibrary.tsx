import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Input } from '@yapshelf/ui';
import { answerPrompt, evidence } from '@yapshelf/core/knowledge/answers';
import { useLibrary } from '../context';
import { useMeaning } from '../data/useMeaning';
import { complete, modelEnabled } from '../data/local-model';
import { href } from '../router';

type Sources = ReturnType<typeof evidence>;
type Turn = { question: string; sources: Sources; answer?: string };

export function AskLibrary({ query, provider, project }: { query: string; provider: string; project: string }) {
  const library = useLibrary();
  const [text, setText] = useState(query);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const previous = turns.at(-1)?.question ?? '';
  const search = useMeaning(true, library, text.trim() ? text + ' ' + previous : '', provider, project, 50);
  const ask = async (generate: boolean) => {
    if (!search.result || busy) return;
    const sources = evidence(search.result.hits, library.conversationsById, library.items);
    setError('');
    if (!sources.length) {
      setError('No matching messages or approved items. Try different words.');
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    let answer;
    try {
      if (generate)
        answer = await complete({
          ...answerPrompt(
            text,
            sources.map((s) => s.text),
            previous,
          ),
          signal: abort.signal,
        });
    } catch {
      setError('The on-device model could not answer. Showing the matching passages.');
    } finally {
      setBusy(false);
    }
    setTurns([...turns, { question: text, sources, answer }]);
    setText('');
  };
  return (
    <div className="ys-stack ys-ask">
      <p className="ys-small ys-muted">
        Searches messages and approved knowledge by meaning, using your provider and project filters. Follow-ups include the previous
        question. Closing clears this session.
      </p>
      {turns.map(({ question, sources, answer }, i) => (
        <section key={i} className="ys-stack">
          <h3>{question}</h3>
          {answer && (
            <>
              <p>{answer}</p>
              <small>Generated locally. Check claims and citations against the passages.</small>
            </>
          )}
          {sources.map(({ hit, text }, j) => (
            <details key={j} open={!answer && j === 0}>
              <summary>
                [{j + 1}] {hit.title}
              </summary>
              <blockquote>{text}</blockquote>
              <a
                href={
                  hit.itemId
                    ? href({ name: 'knowledge', id: hit.itemId })
                    : href({ name: 'conversations', id: hit.conversationId!, messageId: hit.messageId })
                }
              >
                Open source {j + 1}
              </a>
            </details>
          ))}
        </section>
      ))}
      <Input
        label={turns.length ? 'Follow-up question' : 'Question'}
        maxLength={1000}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="ys-button-row">
        <Button disabled={!search.result || busy || !text.trim()} onClick={() => void ask(false)}>
          Show passages
        </Button>
        {modelEnabled() && (
          <Button variant="primary" busy={busy} disabled={!search.result || !text.trim()} onClick={() => void ask(true)}>
            Answer on device
          </Button>
        )}
      </div>
      {text.trim() && !search.result && !search.failed && <p role="status">Searching…</p>}
      {(error || search.failed) && <p role="alert">{search.failed ? 'Local meaning search is unavailable.' : error}</p>}
    </div>
  );
}

export function AskButton(props: Parameters<typeof AskLibrary>[0]) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Ask library
      </Button>
      {open && (
        <Dialog open title="Ask your library" size="lg" onClose={() => setOpen(false)}>
          <AskLibrary {...props} />
        </Dialog>
      )}
    </>
  );
}
