import { Badge, Button, Checkbox, Select } from '@yapshelf/ui';
import { safeFileName } from '@yapshelf/core/markdown';
import { textStats } from '@yapshelf/core/stats';
import { Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ContextMeter } from '../components/ContextMeter';
import { useActions, useBackend, useLibrary, useView } from '../context';
import { buildContext, CONTEXT_ADAPTER, CONTEXT_TRANSCRIPT_MODES, type ContextPackageOptions } from '../data/context-adapter';
import { formatNumber } from '../format';
import { useAppearance } from '../theme';

const TRANSCRIPT_LABELS: Record<NonNullable<ContextPackageOptions['transcripts']>, string> = {
  none: 'No transcripts',
  excerpts: 'Relevant excerpts',
  full: 'Full transcripts',
};

/** Token budgets. The package builder works in characters, at about four characters to a token. */
const BUDGETS = [2_000, 6_000, 15_000, 30_000, 60_000];
const CHARS_PER_TOKEN = 4;

/**
 * Builds a Markdown brief to paste into any AI. Used for a whole project, or for any set of
 * conversations picked in the library. Shows the size as an estimated token count against the
 * chosen context window, so it is clear whether it will fit.
 */
export function ContextBuilder({
  projectId,
  conversationIds,
  fileTitle,
  intro,
}: {
  projectId?: string;
  conversationIds: string[];
  fileTitle: string;
  intro: string;
}) {
  const library = useLibrary();
  const view = useView();
  const backend = useBackend();
  const actions = useActions();
  const [appearance, setAppearance] = useAppearance();
  const [memory, setMemory] = useState(true);
  const [decisions, setDecisions] = useState(true);
  const [questions, setQuestions] = useState(true);
  const [transcripts, setTranscripts] = useState<NonNullable<ContextPackageOptions['transcripts']>>(projectId ? 'none' : 'excerpts');
  const [budget, setBudget] = useState(BUDGETS[2]!);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const pkg = useMemo(
    () =>
      buildContext(view, {
        projectId,
        conversationIds: conversationIds.filter((id) => !excluded.has(id)),
        includeMemory: memory,
        includeDecisions: decisions,
        includeOpenQuestions: questions,
        transcripts,
        maxChars: budget * CHARS_PER_TOKEN,
        title: projectId ? undefined : fileTitle,
      }),
    [view, projectId, conversationIds, excluded, memory, decisions, questions, transcripts, budget, fileTitle],
  );
  const tokens = useMemo(() => textStats(pkg.markdown).tokens, [pkg.markdown]);

  return (
    <div className="ys-context">
      <form className="ys-stack" aria-label="Context package options" onSubmit={(e) => e.preventDefault()}>
        <p className="ys-muted">{intro}</p>
        <fieldset className="ys-fieldset ys-stack-sm">
          <legend className="ys-field__label">Include</legend>
          {projectId ? <Checkbox label="Project memory" checked={memory} onChange={(e) => setMemory(e.target.checked)} /> : null}
          <Checkbox label="Current decisions" checked={decisions} onChange={(e) => setDecisions(e.target.checked)} />
          <Checkbox label="Open questions and tasks" checked={questions} onChange={(e) => setQuestions(e.target.checked)} />
        </fieldset>
        <Select
          label="Conversation text"
          value={transcripts}
          onChange={(e) => setTranscripts(e.target.value as typeof transcripts)}
          options={CONTEXT_TRANSCRIPT_MODES.map((m) => ({ value: m, label: TRANSCRIPT_LABELS[m] }))}
          hint={CONTEXT_ADAPTER === 'fallback' ? 'Relevant excerpts arrive with the full context builder.' : undefined}
        />
        <Select
          label="Keep it under"
          value={String(budget)}
          onChange={(e) => setBudget(Number(e.target.value))}
          options={BUDGETS.map((s) => ({ value: String(s), label: `≈ ${formatNumber(s)} tokens` }))}
          hint="Anything over is cut at a clean boundary, and the package says so."
        />
        {conversationIds.length ? (
          <fieldset className="ys-fieldset ys-stack-sm">
            <legend className="ys-field__label">Conversations</legend>
            <div className="ys-pick-list ys-pick-list--short">
              {conversationIds.map((id) => {
                const c = library.conversationsById.get(id);
                if (!c) return null;
                return (
                  <Checkbox
                    key={id}
                    label={c.title}
                    checked={!excluded.has(id)}
                    onChange={(e) =>
                      setExcluded((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.delete(id);
                        else next.add(id);
                        return next;
                      })
                    }
                  />
                );
              })}
            </div>
          </fieldset>
        ) : null}
      </form>

      <section className="ys-context__preview" aria-labelledby="ys-context-preview">
        <div className="ys-inline ys-inline--between">
          <h2 id="ys-context-preview" className="ys-section__title">
            Preview
          </h2>
          <span className="ys-inline">
            <span className="ys-small ys-muted">
              ≈ {formatNumber(tokens)} tokens, {formatNumber(pkg.chars)} characters
            </span>
            {pkg.truncated ? <Badge tone="warn">Cut to fit</Badge> : null}
          </span>
        </div>
        <ContextMeter tokens={tokens} window={appearance.contextWindow} onChange={(w) => setAppearance({ contextWindow: w })} />
        <pre className="ys-context__text" tabIndex={0} aria-label="Context package text">
          {pkg.markdown}
        </pre>
        <div className="ys-button-row">
          <Button variant="primary" icon={<Copy />} onClick={() => void actions.copyText(pkg.markdown, 'Context copied').catch(() => undefined)}>
            Copy
          </Button>
          <Button icon={<Download />} onClick={() => backend.download(pkg.markdown, `${safeFileName(fileTitle)}.md`, 'text/markdown')}>
            Download .md
          </Button>
        </div>
      </section>
    </div>
  );
}
