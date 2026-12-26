import { Button, Dialog, IconButton, Select, Textarea } from '@yapshelf/ui';
import { textStats } from '@yapshelf/core/stats';
import { Check, ClipboardList, Copy, Plus, X } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useActions, useLibrary } from '../context';
import { href } from '../router';
import { plural } from '../format';

interface Passage {
  conversationId: string;
  messageId: string;
}
const same = (a: Passage, b: Passage) => a.conversationId === b.conversationId && a.messageId === b.messageId;
const storageKey = 'yapshelf.passage-brief.v1';

function load(): Passage[] {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(data)
      ? data.filter((p) => p && typeof p.conversationId === 'string' && typeof p.messageId === 'string')
      : [];
  } catch {
    return [];
  }
}

const BriefContext = createContext<{ passages: Passage[]; toggle: (p: Passage) => void } | null>(null);
export function BriefProvider({ children }: { children: ReactNode }) {
  const [passages, setPassages] = useState(load);
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(passages));
    } catch {
      /* Available in memory for this visit. */
    }
  }, [passages]);
  const toggle = (p: Passage) =>
    setPassages((all) => (all.some((a) => same(a, p)) ? all.filter((a) => !same(a, p)) : [...all, p]));
  return <BriefContext.Provider value={{ passages, toggle }}>{children}</BriefContext.Provider>;
}

export function BriefButton({ passage, compact }: { passage: Passage; compact?: boolean }) {
  const brief = useContext(BriefContext)!;
  const added = brief.passages.some((p) => same(p, passage));
  const label = added ? 'Remove from brief' : 'Add to brief';
  const icon = added ? <Check /> : <Plus />;
  return compact ? (
    <IconButton size="sm" label={label} icon={icon} aria-pressed={added} onClick={() => brief.toggle(passage)} />
  ) : (
    <Button size="sm" variant="secondary" aria-pressed={added} icon={icon} onClick={() => brief.toggle(passage)}>
      {label}
    </Button>
  );
}

export function BriefTray() {
  const { passages, toggle } = useContext(BriefContext)!;
  const [open, setOpen] = useState(false);
  const library = useLibrary();
  const actions = useActions();
  const [chatIds, setChats] = useState<string[]>([]);
  const [itemIds, setItems] = useState<string[]>([]);
  const [promptId, setPrompt] = useState('');
  const [goal, setGoal] = useState('');
  const prompt = library.prompts.find((p) => p.id === promptId);
  const chats = library.conversations.filter((c) => chatIds.includes(c.id));
  const highlights = library.items.filter((i) => i.review === 'approved' && !i.supersededBy);
  const selected = highlights.filter((i) => itemIds.includes(i.id));
  const entries = passages.flatMap((p) => {
    const c = library.conversationsById.get(p.conversationId);
    const message = c?.messages.find((m) => m.id === p.messageId);
    return c && message ? [{ ...p, title: c.title, body: message.content, role: message.role }] : [];
  });
  const text = [
    goal.trim(),
    prompt?.body,
    ...chats.map((c) => '## ' + c.title + '\n\n' + c.messages.map((m) => m.role + '\n' + m.content).join('\n\n')),
    ...selected.map((i) => '## ' + i.title + '\n\n' + i.content),
    ...entries.map((p) => '## ' + p.title + '\n\n' + p.role + '\n\n' + p.body),
  ]
    .filter(Boolean)
    .join('\n\n---\n\n');
  const count = entries.length + chats.length + selected.length + Number(!!prompt);
  return (
    <>
      <Button size="sm" variant="secondary" icon={<ClipboardList />} onClick={() => setOpen(true)}>
        Brief ({count})
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Passage brief"
        footer={
          <Button
            disabled={!text}
            icon={<Copy />}
            onClick={() => {
              void actions.copyText(text, 'Brief copied').catch(() => undefined);
            }}
          >
            Copy brief
          </Button>
        }
      >
        <div className="ys-stack ys-brief-fields">
          <Textarea
            label="Goal"
            rows={2}
            placeholder="What should this brief help you do?"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <Select
            label="Prompt template"
            value={promptId}
            onChange={(e) => setPrompt(e.target.value)}
            options={[{ value: '', label: 'No prompt' }, ...library.prompts.map((p) => ({ value: p.id, label: p.title }))]}
          />
          <Select
            label="Add conversation"
            value=""
            onChange={(e) => setChats([...chatIds, e.target.value])}
            options={[
              { value: '', label: 'Choose full transcript' },
              ...library.conversations.filter((c) => !chatIds.includes(c.id)).map((c) => ({ value: c.id, label: c.title })),
            ]}
          />
          <BriefSelections
            label="Selected conversations"
            rows={chats}
            remove={(key) => setChats(chatIds.filter((id) => id !== key))}
          />
          <Select
            label="Add highlight or decision"
            value=""
            onChange={(e) => setItems([...itemIds, e.target.value])}
            options={[
              { value: '', label: 'Choose approved knowledge' },
              ...highlights.filter((i) => !itemIds.includes(i.id)).map((i) => ({ value: i.id, label: i.title })),
            ]}
          />
          <BriefSelections
            label="Selected highlights and decisions"
            rows={selected}
            remove={(key) => setItems(itemIds.filter((id) => id !== key))}
          />
          {text && (
            <details>
              <summary>Preview · ≈ {textStats(text).tokens} tokens</summary>
              <pre className="ys-export-preview">{text}</pre>
            </details>
          )}
        </div>
        {entries.length ? (
          <>
            <p>{plural(entries.length, 'passage')}</p>
            <ol className="ys-brief-list">
              {entries.map((p) => (
                <li key={JSON.stringify([p.conversationId, p.messageId])}>
                  <a
                    href={href({ name: 'conversations', id: p.conversationId, messageId: p.messageId })}
                    onClick={() => setOpen(false)}
                  >
                    {p.title}
                  </a>
                  <IconButton size="sm" icon={<X />} label={`Remove passage from ${p.title}`} onClick={() => toggle(p)} />
                  <p>{p.body}</p>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p>Choose “Add to brief” on a search preview or a message. Your passages stay together in this tab.</p>
        )}
      </Dialog>
    </>
  );
}

function BriefSelections({ label, rows, remove }: {
  label: string;
  rows: { id: string; title: string }[];
  remove: (id: string) => void;
}) {
  if (!rows.length) return null;
  return (
    <ul className="ys-brief-selections" aria-label={label}>
      {rows.map(({ id, title }) => (
        <li key={id}>
          <span>{title}</span>
          <IconButton size="sm" icon={<X />} label={`Remove ${title}`} tooltip={false} onClick={() => remove(id)} />
        </li>
      ))}
    </ul>
  );
}
