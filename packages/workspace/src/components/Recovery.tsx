import { liveQuery } from 'dexie';
import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Input, Select } from '@yapshelf/ui';
import { Inbox } from 'lucide-react';
import { difference, recover, resolveRecovery, sourceKey, type Recovery, type Receipt } from '@yapshelf/core/recovery';
import { imageLinks } from '@yapshelf/core/images';
import { useBackend, useLibrary } from '../context';
import { href } from '../router';
import './recovery.css';

function Report({ receipt: r }: { receipt: Receipt }) {
  return (
    <div className="ys-receipt">
      <small>
        {new Date(r.at).toLocaleString()} · {r.via}
      </small>
      <p>
        {r.count} messages · {r.links} Markdown links · {r.code} code blocks · {r.local}/{r.total} images offline ·{' '}
        {r.bytes.toLocaleString()} bytes
      </p>
      {r.total > r.local && <strong>{r.total - r.local} images unavailable offline. Reopen the original and save again.</strong>}
      {r.warnings.map((warning, i) => (
        <p key={i}>{warning}</p>
      ))}
    </div>
  );
}

export function RecoveryButton({ chatId }: { chatId?: string }) {
  const { repo } = useBackend();
  const db = repo.database;
  const [open, setOpen] = useState(() => !chatId && location.hash === '#/conversations?recovery=1');
  const [count, setCount] = useState(0);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    const sub = liveQuery(() => (chatId ? db.recovery.where('id').equals(chatId).count() : db.recovery.count())).subscribe({
      next: setCount,
      error: () => setProblem(true),
    });
    return () => sub.unsubscribe();
  }, [db, chatId]);
  return (
    <>
      <Button size="sm" icon={<Inbox />} onClick={() => setOpen(true)}>
        {chatId ? 'Save report' : 'Recovery'}
        {count ? ' · ' + count : ''}
      </Button>
      {problem && <span role="alert">Could not read recovery inbox.</span>}
      {open && <RecoveryDialog chatId={chatId} close={() => setOpen(false)} />}
    </>
  );
}

function RecoveryDialog({ chatId, close }: { chatId?: string; close: () => void }) {
  const { repo } = useBackend();
  const db = repo.database;
  const lib = useLibrary();
  const [rows, setRows] = useState<Recovery[]>();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [text, setText] = useState(''),
    [url, setUrl] = useState(''),
    [projectId, setProject] = useState('');
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [tab, setTab] = useState(chatId ? 'Reports' : 'Inbox');
  const [limit, setLimit] = useState(30);
  const [query, setQuery] = useState('');
  const [attention, setAttention] = useState(false);
  const reports = receipts.filter(
    (r) =>
      (!attention || r.local < r.total || r.warnings.length > 0) &&
      (!query.trim() || lib.conversationsById.get(r.id)?.title.toLowerCase().includes(query.trim().toLowerCase())),
  );
  useEffect(() => {
    const sub = liveQuery(async () => ({
      rows: await (chatId ? db.recovery.where('id').equals(chatId) : db.recovery.orderBy('at').reverse()).toArray(),
      reports: await (chatId ? db.receipts.where('id').equals(chatId) : db.receipts.orderBy('at').reverse()).toArray(),
    })).subscribe({
      next: (value) => {
        setRows(value.rows);
        setReceipts(value.reports);
      },
      error: () => setError('Could not read local recovery data.'),
    });
    return () => sub.unsubscribe();
  }, [db, chatId]);
  async function run(fn: () => Promise<void>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not finish this action.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open size="lg" title={chatId ? 'Save report' : 'Recovery'} onClose={close}>
      <div className="ys-recovery">
        <nav aria-label="Recovery tools">
          {['Inbox', 'Reports', ...(chatId ? [] : ['Add excerpt'])].map((t) => (
            <Button
              size="sm"
              key={t}
              aria-pressed={tab === t}
              variant={tab === t ? 'primary' : 'secondary'}
              onClick={() => {
                setTab(t);
                setNotice('');
              }}
            >
              {t}
              {t === 'Inbox' && rows?.length ? ' · ' + rows.length : ''}
            </Button>
          ))}
          <Button className="ys-recovery-close" size="sm" variant="ghost" onClick={close}>
            Close
          </Button>
        </nav>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!rows && !error && <p>Reading local data…</p>}
        {tab === 'Add excerpt' && (
          <>
            <p>
              Paste Markdown or attach files to save a searchable clip. A link alone queues a reminder without downloading the
              chat.
            </p>
            <Input
              label="Source URL (optional)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="ChatGPT or Claude conversation link"
            />
            <label>
              Markdown
              <textarea
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the part you want to keep…"
              />
            </label>
            <label>
              Attach text or images
              <input
                ref={files}
                type="file"
                multiple
                accept=".md,.markdown,.txt,image/png,image/jpeg,image/webp,image/gif,image/avif"
              />
            </label>
            <Select
              label="Project"
              value={projectId}
              onChange={(e) => setProject(e.target.value)}
              options={[
                { value: '', label: 'No project' },
                ...lib.projects.filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Button
              variant="primary"
              busy={busy}
              onClick={() =>
                void run(async () => {
                  await recover(repo, {
                    text,
                    url: url.trim(),
                    projectId: projectId || undefined,
                    files: Array.from(files.current?.files ?? []),
                  });
                  setText('');
                  setUrl('');
                  setTab('Inbox');
                }, 'Saved on this device.')
              }
            >
              Save locally
            </Button>
          </>
        )}
        {tab === 'Reports' && (
          <>
            <p>
              Counts reflect the last successful save on this device. The source may contain more messages than the page exposed.
            </p>
            {rows && !receipts.length && <p>No report yet. Save the chat again to check its contents.</p>}
            {!chatId && receipts.length > 0 && (
              <div className="ys-recovery-actions">
                <Input
                  type="search"
                  label="Filter reports"
                  hideLabel
                  placeholder="Filter by chat title"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(30);
                  }}
                />
                <Button
                  size="sm"
                  aria-pressed={attention}
                  variant={attention ? 'primary' : 'secondary'}
                  onClick={() => {
                    setAttention(!attention);
                    setLimit(30);
                  }}
                >
                  Needs attention
                </Button>
              </div>
            )}
            {receipts.length > 0 && !reports.length && <p>No reports match these filters.</p>}
            {reports.slice(0, limit).map((r) => (
              <section key={r.id}>
                <a onClick={close} href={href({ name: 'conversations', id: r.id })}>
                  {lib.conversationsById.get(r.id)?.title ?? 'Open chat'}
                </a>
                <Report receipt={r} />
              </section>
            ))}
            {limit < reports.length && <Button onClick={() => setLimit(limit + 30)}>More reports</Button>}
          </>
        )}
        {tab === 'Inbox' && (
          <>
            <p>
              Reopen a source and save it again or import an export. YapShelf matches the provider and conversation ID locally.
              Pending changes and reminders stay on this device.
            </p>
            {rows && !rows.length && <p>No outstanding changes.</p>}
            {rows?.map((row) => {
              const candidate = row.candidate;
              const current = lib.conversationsById.get(candidate?.id ?? (row.url ? sourceKey(row.url) : ''));
              const diff = current && candidate ? difference(current, candidate) : null;
              const clip = lib.conversationsById.get(row.id);
              return (
                <section key={row.token}>
                  <small>
                    {candidate ? 'Review changes' : clip ? 'Saved excerpt' : 'Link only'} · {new Date(row.at).toLocaleString()}
                  </small>
                  <h3>{row.title}</h3>
                  {row.url && !candidate && (
                    <a href={row.url} target="_blank" rel="noreferrer">
                      Open source ↗
                    </a>
                  )}
                  {clip && !candidate && (
                    <a onClick={close} href={href({ name: 'conversations', id: clip.id })}>
                      Read excerpt
                    </a>
                  )}
                  {current && (
                    <a onClick={close} href={href({ name: 'conversations', id: current.id })}>
                      Saved chat · {current.title}
                    </a>
                  )}
                  {diff && candidate && current && (
                    <>
                      <p>
                        {diff.added.length} added · {diff.edited.length} edited · {diff.removed.length} removed ·{' '}
                        {imageLinks(current.messages).length} → {imageLinks(candidate.messages).length} image references (
                        {row.pictures.length} new files available)
                      </p>
                      {row.warnings.map((w, i) => (
                        <strong key={i}>{w}</strong>
                      ))}
                      <details>
                        <summary>Compare before replacing</summary>
                        <div className="ys-compare">
                          {[current, candidate].map((c, i) => (
                            <div key={i}>
                              <strong>
                                {i ? 'Incoming' : 'Saved'} · {c.messages.length}
                              </strong>
                              {c.messages.map((m, j) => (
                                <pre key={j}>
                                  {m.role} · {j + 1}
                                  {'\n'}
                                  {m.content}
                                </pre>
                              ))}
                            </div>
                          ))}
                        </div>
                      </details>
                      <p>
                        Replacing uses the incoming messages, including any removals. Projects and saved annotations stay in your
                        library.
                      </p>
                    </>
                  )}
                  <div className="ys-recovery-actions">
                    {current && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => resolveRecovery(repo, row, 'apply', current),
                            candidate
                              ? 'Updated the saved chat.'
                              : 'Matched the full chat. Any excerpt is still in your library.',
                          )
                        }
                      >
                        {candidate ? 'Replace with incoming copy' : 'Confirm match'}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => resolveRecovery(repo, row, 'dismiss'),
                          candidate ? 'Kept your saved copy.' : 'Removed the reminder.',
                        )
                      }
                    >
                      {candidate ? 'Keep saved copy' : 'Dismiss reminder'}
                    </Button>
                  </div>
                </section>
              );
            })}
          </>
        )}
      </div>
    </Dialog>
  );
}
