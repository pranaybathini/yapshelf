import { Badge, Button, Checkbox, Select } from '@yapshelf/ui';
import type { Project } from '@yapshelf/core/model';
import { Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useActions, useBackend, useLibrary, useView } from '../../context';
import { buildContext, CONTEXT_ADAPTER, CONTEXT_TRANSCRIPT_MODES, type ContextPackageOptions } from '../../data/context-adapter';
import { formatNumber } from '../../format';
import { safeFileName } from '@yapshelf/core/markdown';

const TRANSCRIPT_LABELS: Record<NonNullable<ContextPackageOptions['transcripts']>, string> = {
  none: 'No transcripts',
  excerpts: 'Relevant excerpts',
  full: 'Full transcripts',
};

const SIZES = [8_000, 24_000, 60_000, 120_000];

export function ContextTab({ project }: { project: Project }) {
  const library = useLibrary();
  const view = useView();
  const backend = useBackend();
  const actions = useActions();
  const projectConvIds = view.conversationIdsFor(project.id);
  const [memory, setMemory] = useState(true);
  const [decisions, setDecisions] = useState(true);
  const [questions, setQuestions] = useState(true);
  const [transcripts, setTranscripts] = useState<NonNullable<ContextPackageOptions['transcripts']>>('none');
  const [maxChars, setMaxChars] = useState(24_000);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const pkg = useMemo(
    () =>
      buildContext(view, {
        projectId: project.id,
        conversationIds: projectConvIds.filter((id) => !excluded.has(id)),
        includeMemory: memory,
        includeDecisions: decisions,
        includeOpenQuestions: questions,
        transcripts,
        maxChars,
      }),
    [view, project.id, projectConvIds, excluded, memory, decisions, questions, transcripts, maxChars],
  );

  return (
    <div className="ys-context">
      <form className="ys-stack" aria-label="Context package options" onSubmit={(e) => e.preventDefault()}>
        <p className="ys-muted">
          Build one Markdown file with what an AI needs to pick up this project: paste it into any chat. Only approved, current knowledge is included.
        </p>
        <fieldset className="ys-fieldset ys-stack-sm">
          <legend className="ys-field__label">Include</legend>
          <Checkbox label="Project memory" checked={memory} onChange={(e) => setMemory(e.target.checked)} />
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
          label="Size limit"
          value={String(maxChars)}
          onChange={(e) => setMaxChars(Number(e.target.value))}
          options={SIZES.map((s) => ({ value: String(s), label: `${formatNumber(s)} characters` }))}
        />
        {projectConvIds.length ? (
          <fieldset className="ys-fieldset ys-stack-sm">
            <legend className="ys-field__label">Conversations</legend>
            <div className="ys-pick-list ys-pick-list--short">
              {projectConvIds.map((id) => {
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
            <span className="ys-small ys-muted">{formatNumber(pkg.chars)} characters</span>
            {pkg.truncated ? <Badge tone="warn">Truncated</Badge> : null}
          </span>
        </div>
        <pre className="ys-context__text" tabIndex={0} aria-label="Context package text">
          {pkg.markdown}
        </pre>
        <div className="ys-button-row">
          <Button variant="primary" icon={<Copy />} onClick={() => void actions.copyText(pkg.markdown, 'Context copied').catch(() => undefined)}>
            Copy
          </Button>
          <Button
            icon={<Download />}
            onClick={() => backend.download(pkg.markdown, `${safeFileName(`${project.name} context`)}.md`, 'text/markdown')}
          >
            Download .md
          </Button>
        </div>
      </section>
    </div>
  );
}
