import { buildExport, buildVault, DEFAULT_EXPORT_OPTIONS, EXPORT_FORMATS, FORMAT_INFO, plannedFiles, renderEntries, type ExportEntry, type ExportFormat, type ExportOptions } from '@yapshelf/core/exporters/index';
import { Button, Checkbox, Input, PageHeader, Select } from '@yapshelf/ui';
import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useBackend, useLibrary } from '../context';
import { PROVIDERS, type Provider } from '@yapshelf/core/schema';
import { conversationStats } from '@yapshelf/core/stats';
import { changedSince, lastExportAt, noteExport } from '../data/export-state';
import { noteBackup } from '../data/actions';
import { formatDateTime, formatNumber, plural, providerLabel } from '../format';
import { conversationTime } from '../data/store';

const PRESETS: { id: string; label: string; hint: string; formats: ExportFormat[] }[] = [
  { id: 'archive', label: 'Read and archive', hint: 'PDF and HTML', formats: ['pdf', 'html'] },
  { id: 'backup', label: 'Backup', hint: 'JSON', formats: ['json'] },
  { id: 'writing', label: 'Writing and notes', hint: 'Markdown', formats: ['md'] },
  { id: 'research', label: 'Research and analysis', hint: 'CSV and JSON', formats: ['csv', 'json'] },
  { id: 'share', label: 'Share', hint: 'PDF and Word', formats: ['pdf', 'docx'] },
];

type Scope = 'selected' | 'project' | 'provider' | 'changed' | 'all';

export function ExportCenter({ ids, projectId }: { ids?: string[]; projectId?: string }) {
  const library = useLibrary();
  const backend = useBackend();
  const [scope, setScope] = useState<Scope>(ids?.length ? 'selected' : projectId ? 'project' : 'all');
  const [project, setProject] = useState(projectId ?? library.projects.find((p) => !p.archivedAt)?.id ?? '');
  // Only the sources this library holds, in the usual order.
  const providers = useMemo(() => {
    const used = new Set(library.conversations.map((c) => c.provider));
    return PROVIDERS.filter((p) => used.has(p));
  }, [library.conversations]);
  const [picked, setPicked] = useState<Provider>();
  const provider = picked && providers.includes(picked) ? picked : providers[0];
  const [formats, setFormats] = useState<ExportFormat[]>(['md']);
  const [options, setOptions] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const [name, setName] = useState('');
  const [previewFormat, setPreviewFormat] = useState<'md' | 'txt'>('md');
  const [busy, setBusy] = useState(false);
  const [related, setRelated] = useState(true);
  // Read once per visit and again after each export, so the scope reflects what was just written.
  const [since, setSince] = useState(lastExportAt);

  const chosen = useMemo(() => {
    const all = library.conversations;
    if (scope === 'selected') return all.filter((c) => ids?.includes(c.id));
    if (scope === 'project') {
      const inProject = new Set(library.projectConversations.filter((l) => l.projectId === project).map((l) => l.conversationId));
      return all.filter((c) => inProject.has(c.id));
    }
    if (scope === 'provider') return all.filter((c) => c.provider === provider);
    if (scope === 'changed') return all.filter((c) => changedSince(c, since));
    return all;
  }, [library.conversations, library.projectConversations, scope, project, provider, ids, since]);

  const entries = useMemo<ExportEntry[]>(
    () => [...chosen].sort((a, b) => conversationTime(b) - conversationTime(a)).map((conversation) => ({ conversation, highlights: library.itemsByConversation.get(conversation.id) ?? [] })),
    [chosen, library.itemsByConversation],
  );
  const files = useMemo(() => (entries.length && formats.length ? plannedFiles({ entries, formats }) : []), [entries, formats]);
  const messages = entries.reduce((n, e) => n + e.conversation.messages.length, 0);
  const totals = useMemo(() => entries.reduce((t, e) => {
    const s = conversationStats(e.conversation);
    return { words: t.words + s.words, tokens: t.tokens + s.tokens };
  }, { words: 0, tokens: 0 }), [entries]);

  const preview = useMemo(() => {
    if (!entries[0]) return '';
    const text = new TextDecoder().decode(renderEntries([entries[0]], previewFormat, options));
    return text.length > 4000 ? `${text.slice(0, 4000)}\n…` : text;
  }, [entries, previewFormat, options]);

  const toggle = (f: ExportFormat) => setFormats((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));
  const flag = (key: keyof ExportOptions) => (e: React.ChangeEvent<HTMLInputElement>) => setOptions((o) => ({ ...o, [key]: e.currentTarget.checked }));

  const run = async (vault = false) => {
    setBusy(true);
    try {
      const file = vault
        ? buildVault({
            entries,
            meta: [...library.meta.values()],
            projects: library.projects,
            projectConversations: library.projectConversations,
            related: related ? 5 : 0,
            options,
            baseName: name,
          })
        : buildExport({ entries, formats, options, baseName: name });
      backend.download(file.data, file.name, file.mime);
      const at = Date.now();
      if (scope === 'all' || scope === 'changed') {
        noteBackup(at, backend);
        noteExport(at);
        setSince(at);
      }
    } finally {
      setBusy(false);
    }
  };

  const archiveNote = formats.includes('pdf') ? 'PDF uses the standard Western European font set; other scripts show as “?” there and stay intact in the other formats.' : undefined;

  return (
    <div className="ys-page ys-stack-lg">
      <PageHeader title="Export" description="Download conversations as real files. Everything is built in your browser; nothing is uploaded." />

      <section className="ys-section" aria-labelledby="ex-what">
        <h2 id="ex-what" className="ys-section__title">What to export</h2>
        <div className="ys-grid-2">
          <Select
            label="Scope"
            value={scope}
            onChange={(e) => setScope(e.currentTarget.value as Scope)}
            options={[
              ...(ids?.length ? [{ value: 'selected', label: `Selected conversations (${ids.length})` }] : []),
              { value: 'all', label: 'Whole library' },
              { value: 'changed', label: since ? 'New or changed since my last export' : 'New or changed (no earlier export on this device)' },
              { value: 'project', label: 'A project' },
              { value: 'provider', label: 'One provider' },
            ]}
          />
          {scope === 'project' ? (
            <Select label="Project" value={project} onChange={(e) => setProject(e.currentTarget.value)} options={library.projects.map((p) => ({ value: p.id, label: p.name }))} />
          ) : scope === 'provider' ? (
            <Select label="Provider" value={provider} onChange={(e) => setPicked(e.currentTarget.value as Provider)} options={providers.map((p) => ({ value: p, label: providerLabel(p) }))} />
          ) : null}
        </div>
        <p className="ys-muted ys-small" role="status">
          {plural(entries.length, 'conversation')}, {plural(messages, 'message')}, {formatNumber(totals.words)} words, ≈ {formatNumber(totals.tokens)} tokens (estimate).
          {scope === 'changed' && since ? ` Last export from this browser: ${formatDateTime(since)}.` : ''}
          {scope === 'changed' && !entries.length ? ' Nothing new or changed.' : ''}
        </p>
      </section>

      <section className="ys-section" aria-labelledby="ex-format">
        <h2 id="ex-format" className="ys-section__title">Format</h2>
        <div className="ys-button-row" role="group" aria-label="Presets">
          {PRESETS.map((p) => (
            <Button key={p.id} size="sm" variant="secondary" onClick={() => setFormats(p.formats)} title={p.hint}>
              {p.label}
            </Button>
          ))}
        </div>
        <ul className="ys-format-grid">
          {EXPORT_FORMATS.map((f) => (
            <li key={f}>
              <label className={`ys-format${formats.includes(f) ? ' is-on' : ''}`}>
                <input type="checkbox" checked={formats.includes(f)} onChange={() => toggle(f)} />
                <span className="ys-format__name">{FORMAT_INFO[f].label} <span className="ys-format__ext">.{FORMAT_INFO[f].ext}</span></span>
                <span className="ys-format__sum">{FORMAT_INFO[f].summary}</span>
              </label>
            </li>
          ))}
        </ul>
        {archiveNote ? <p className="ys-muted ys-small">{archiveNote}</p> : null}
      </section>

      <section className="ys-section" aria-labelledby="ex-opts">
        <h2 id="ex-opts" className="ys-section__title">Include</h2>
        <div className="ys-grid-2">
          <Checkbox label="Details (provider, dates, link)" checked={options.metadata} onChange={flag('metadata')} />
          <Checkbox label="Timestamps on messages" checked={options.timestamps} onChange={flag('timestamps')} />
          <Checkbox label="Highlights and knowledge" checked={options.highlights} onChange={flag('highlights')} />
          <Checkbox label="Code blocks" checked={options.codeBlocks} onChange={flag('codeBlocks')} />
          <Checkbox label="Contents list (Markdown, HTML)" checked={options.toc} onChange={flag('toc')} />
        </div>
        <Input label="File name" hint="Optional. Leave blank to name files after each conversation." value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={80} />
      </section>

      <section className="ys-section" aria-labelledby="ex-vault">
        <h2 id="ex-vault" className="ys-section__title">Notes vault</h2>
        <p className="ys-muted ys-small">
          For Obsidian, Logseq or Notion: one Markdown note per conversation with your tags, projects and private notes as properties and a note per project. Uses the choices under Include.
        </p>
        <Checkbox label="Link related conversations with [[links]]" checked={related} onChange={(e) => setRelated(e.currentTarget.checked)} />
        <div className="ys-button-row">
          <Button variant="secondary" icon={<Download />} disabled={!entries.length || busy} onClick={() => void run(true)}>
            Download notes vault (.zip)
          </Button>
        </div>
      </section>

      <section className="ys-section" aria-labelledby="ex-prev">
        <div className="ys-section__header">
          <h2 id="ex-prev" className="ys-section__title">Preview</h2>
          <Select label="Preview as" hideLabel value={previewFormat} onChange={(e) => setPreviewFormat(e.currentTarget.value as 'md' | 'txt')} options={[{ value: 'md', label: 'Markdown' }, { value: 'txt', label: 'Plain text' }]} />
        </div>
        {preview ? <pre className="ys-export-preview" tabIndex={0} aria-label="Preview of the first conversation">{preview}</pre> : <p className="ys-muted">Nothing to preview yet.</p>}
      </section>

      <div className="ys-export-bar">
        <p className="ys-muted ys-small" role="status">
          {files.length ? (files.length === 1 ? `1 file: ${files[0]!.path}` : `${files.length} files in one .zip`) : 'Choose conversations and a format.'}
        </p>
        <Button variant="primary" icon={<Download />} disabled={!files.length || busy} onClick={() => void run(false)}>
          {busy ? 'Building…' : 'Download'}
        </Button>
      </div>
    </div>
  );
}
