import { Badge, Button, Checkbox, EmptyState, isTypingTarget, Kbd, Select, SplitView } from '@yapshelf/ui';
import { KNOWLEDGE_TYPES, ORIGINS, REVIEW_STATES, type KnowledgeItem } from '@yapshelf/core/model';
import { Check, Library, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TypeBadge } from '../components/common';
import { ItemFormDialog } from '../components/ItemDialogs';
import { useActions, useLibrary } from '../context';
import { formatNumber, ORIGIN_LABELS, REVIEW_LABELS, relativeTime, typeLabel } from '../format';
import { href, navigate } from '../router';
import { ItemDetail } from './ItemDetail';

const PAGE = 100;

export function KnowledgeView({ selectedId, queue }: { selectedId?: string; queue: boolean }) {
  const library = useLibrary();
  const actions = useActions();
  const [type, setType] = useState('');
  const [review, setReview] = useState('');
  const [projectId, setProjectId] = useState('');
  const [origin, setOrigin] = useState('');
  const [showReplaced, setShowReplaced] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [undo, setUndo] = useState<{ id: string; title: string }>();

  const suggested = useMemo(() => library.items.filter((i) => i.review === 'suggested'), [library.items]);
  const filtered = useMemo(
    () =>
      (queue ? suggested : library.items).filter(
        (i) =>
          (!type || i.type === type) &&
          (queue || !review || i.review === review) &&
          (!projectId || (projectId === '__none' ? !i.projectId : i.projectId === projectId)) &&
          (!origin || i.origin === origin) &&
          (showReplaced || queue || !i.supersededBy),
      ),
    [queue, suggested, library.items, type, review, projectId, origin, showReplaced],
  );
  const page = filtered.slice(0, limit);
  const selectedChecked = page.filter((i) => checked.has(i.id)).map((i) => i.id);

  const toggle = (id: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const open = (id: string | undefined) => navigate({ name: 'knowledge', queue: true, id }, { replace: true });
  const index = selectedId ? page.findIndex((i) => i.id === selectedId) : -1;

  // Keyboard triage: J/K or the arrows move, A approves, X rejects, U undoes the last one.
  const latest = useRef({ page, index, queue, undo });
  useEffect(() => {
    latest.current = { page, index, queue, undo };
  });
  const lastKey = useRef({ key: '', at: 0 });
  useEffect(() => {
    if (!queue) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const afterG = lastKey.current.key === 'g' && Date.now() - lastKey.current.at < 1500;
      lastKey.current = { key: k, at: Date.now() };
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || afterG || isTypingTarget(e.target) || document.querySelector('[role="dialog"]')) return;
      const { page: rows, index: at, undo: last } = latest.current;
      if (k === 'j' || k === 'arrowdown') {
        if (!rows.length) return;
        e.preventDefault();
        open(rows[Math.min(at + 1, rows.length - 1)]!.id);
      } else if (k === 'k' || k === 'arrowup') {
        if (!rows.length) return;
        e.preventDefault();
        open(rows[Math.max(at - 1, 0)]!.id);
      } else if ((k === 'a' || k === 'x') && at >= 0) {
        e.preventDefault();
        const item = rows[at]!;
        const next = rows[at + 1] ?? rows[at - 1];
        void actions
          .review([item.id], k === 'a' ? 'approved' : 'rejected')
          .then(() => {
            setUndo({ id: item.id, title: item.title });
            open(next?.id);
          })
          .catch(() => undefined);
      } else if (k === 'u' && last) {
        e.preventDefault();
        void actions
          .review([last.id], 'suggested')
          .then(() => {
            setUndo(undefined);
            open(last.id);
          })
          .catch(() => undefined);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [queue, actions]);

  const bulk = async (state: 'approved' | 'rejected') => {
    try {
      await actions.review(selectedChecked, state);
      setChecked(new Set());
    } catch {
      // Reported in the notice region.
    }
  };

  const list = (
    <div className="ys-conv-list">
      <div className="ys-conv-list__head">
        <div className="ys-inline ys-inline--between">
          <h1 className="ys-conv-list__title">Knowledge</h1>
          <Button size="sm" icon={<Plus />} onClick={() => setCreating(true)}>
            New item
          </Button>
        </div>
        <nav className="ys-segmented" aria-label="Knowledge views">
          <a href={href({ name: 'knowledge' })} aria-current={!queue ? 'page' : undefined}>
            All items
          </a>
          <a href={href({ name: 'knowledge', queue: true })} aria-current={queue ? 'page' : undefined}>
            Review queue {suggested.length ? <Badge tone="accent">{formatNumber(suggested.length)}</Badge> : null}
          </a>
        </nav>
        <div className="ys-filters">
          <div className="ys-filters__row">
            <Select label="Type" hideLabel value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'All types' }, ...KNOWLEDGE_TYPES.map((t) => ({ value: t, label: typeLabel(t) }))]} />
            {!queue ? (
              <Select label="Review state" hideLabel value={review} onChange={(e) => setReview(e.target.value)} options={[{ value: '', label: 'Any state' }, ...REVIEW_STATES.map((r) => ({ value: r, label: REVIEW_LABELS[r] }))]} />
            ) : null}
          </div>
          <div className="ys-filters__row">
            <Select
              label="Project"
              hideLabel
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={[{ value: '', label: 'Any project' }, { value: '__none', label: 'No project' }, ...library.projects.map((p) => ({ value: p.id, label: p.name }))]}
            />
            <Select label="Origin" hideLabel value={origin} onChange={(e) => setOrigin(e.target.value)} options={[{ value: '', label: 'Any origin' }, ...ORIGINS.map((o) => ({ value: o, label: ORIGIN_LABELS[o] }))]} />
          </div>
          {!queue ? <Checkbox label="Show replaced decisions" checked={showReplaced} onChange={(e) => setShowReplaced(e.target.checked)} /> : null}
        </div>
        {queue && page.length ? (
          <p className="ys-small ys-muted ys-queue-hint" aria-label="Keyboard shortcuts">
            <Kbd>J</Kbd> <Kbd>K</Kbd> move · <Kbd>A</Kbd> approve · <Kbd>X</Kbd> reject{undo ? <> · <Kbd>U</Kbd> undo “{undo.title.slice(0, 28)}”</> : null}
            {index >= 0 ? ` · ${index + 1} of ${formatNumber(page.length)}` : ''}
          </p>
        ) : null}
        {queue && page.length ? (
          <div className="ys-bulk" role="group" aria-label="Bulk review">
            <Checkbox
              label={selectedChecked.length ? `${formatNumber(selectedChecked.length)} selected` : 'Select all shown'}
              checked={selectedChecked.length === page.length}
              onChange={(e) => setChecked(e.target.checked ? new Set(page.map((i) => i.id)) : new Set())}
            />
            <Button size="sm" variant="primary" icon={<Check />} disabled={!selectedChecked.length} onClick={() => void bulk('approved')}>
              Approve selected
            </Button>
            <Button size="sm" icon={<X />} disabled={!selectedChecked.length} onClick={() => void bulk('rejected')}>
              Reject selected
            </Button>
          </div>
        ) : null}
      </div>
      <div className="ys-scroll">
        {page.length ? (
          <ul className="ys-item-list" aria-label={queue ? 'Waiting for review' : 'Knowledge items'}>
            {page.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                selected={item.id === selectedId}
                queue={queue}
                checked={checked.has(item.id)}
                onCheck={(on) => toggle(item.id, on)}
              />
            ))}
          </ul>
        ) : (
          <div className="ys-pad">
            <EmptyState
              level={2}
              icon={<Library />}
              title={queue ? 'Nothing to review' : library.items.length ? 'No matches' : 'No knowledge yet'}
              description={
                queue
                  ? 'Suggestions from AI clients and extraction wait here until you approve them.'
                  : library.items.length
                    ? 'Try another filter.'
                    : 'Highlight passages in a conversation, or add a note.'
              }
            />
          </div>
        )}
        {filtered.length > limit ? (
          <div className="ys-pad">
            <Button onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, filtered.length - limit)} more</Button>
          </div>
        ) : null}
      </div>
      <ItemFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );

  const detail = selectedId ? (
    <ItemDetail id={selectedId} onDeleted={() => navigate(queue ? { name: 'knowledge', queue: true } : { name: 'knowledge' })} />
  ) : (
    <div className="ys-pad">
      <EmptyState
        icon={<Library />}
        title={queue ? 'Review suggestions' : 'Your knowledge'}
        description={
          queue
            ? 'Approve what is right, edit what is close, reject the rest. Nothing suggested is used in context packages until you approve it.'
            : 'Decisions, ideas, questions and notes from your conversations. Choose one to see where it came from.'
        }
      />
    </div>
  );

  return <SplitView list={list} detail={detail} showDetail={!!selectedId} />;
}

function ItemRow({
  item,
  selected,
  queue,
  checked,
  onCheck,
}: {
  item: KnowledgeItem;
  selected: boolean;
  queue: boolean;
  checked: boolean;
  onCheck: (on: boolean) => void;
}) {
  const library = useLibrary();
  const actions = useActions();
  const project = item.projectId ? library.projects.find((p) => p.id === item.projectId) : undefined;
  return (
    <li className={`ys-item-row${selected ? ' is-selected' : ''}`}>
      {queue ? (
        <input
          type="checkbox"
          className="ys-checkbox__input"
          aria-label={`Select “${item.title}”`}
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
        />
      ) : null}
      <div className="ys-item-row__body">
        <a className="ys-item-row__title" href={href({ name: 'knowledge', id: item.id, queue })} aria-current={selected ? 'true' : undefined}>
          {item.title}
        </a>
        <span className="ys-item-row__meta">
          <TypeBadge item={item} />
          <span>{ORIGIN_LABELS[item.origin]}</span>
          {project ? <span>{project.name}</span> : null}
          <span>{relativeTime(item.updatedAt)}</span>
          {item.supersededBy ? <Badge>Replaced</Badge> : null}
          {!queue && item.review !== 'approved' ? <Badge tone={item.review === 'suggested' ? 'warn' : 'danger'}>{REVIEW_LABELS[item.review]}</Badge> : null}
        </span>
      </div>
      {queue ? (
        <span className="ys-row-actions">
          <Button size="sm" variant="ghost" onClick={() => void actions.review([item.id], 'approved').catch(() => undefined)} aria-label={`Approve “${item.title}”`}>
            Approve
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void actions.review([item.id], 'rejected').catch(() => undefined)} aria-label={`Reject “${item.title}”`}>
            Reject
          </Button>
        </span>
      ) : null}
    </li>
  );
}
