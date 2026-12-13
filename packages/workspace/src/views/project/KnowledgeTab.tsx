import { Button, EmptyState, Select } from '@yapshelf/ui';
import { KNOWLEDGE_TYPES, type Project } from '@yapshelf/core/model';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TypeBadge } from '../../components/common';
import { ItemFormDialog } from '../../components/ItemDialogs';
import { useView } from '../../context';
import { ORIGIN_LABELS, REVIEW_LABELS, relativeTime, typeLabel } from '../../format';
import { href } from '../../router';

export function KnowledgeTab({ project }: { project: Project }) {
  const view = useView();
  const [type, setType] = useState('');
  const [creating, setCreating] = useState(false);
  const items = view
    .itemsFor(project.id)
    .filter((i) => i.review !== 'rejected' && !i.supersededBy && (!type || i.type === type))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="ys-stack">
      <div className="ys-inline ys-inline--between">
        <Select
          label="Type"
          hideLabel
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[{ value: '', label: 'All types' }, ...KNOWLEDGE_TYPES.map((t) => ({ value: t, label: typeLabel(t) }))]}
          fieldClassName="ys-narrow"
        />
        <Button icon={<Plus />} onClick={() => setCreating(true)}>
          Add item
        </Button>
      </div>
      {items.length ? (
        <ul className="ys-item-list">
          {items.map((item) => (
            <li key={item.id} className="ys-item-row">
              <div className="ys-item-row__body">
                <a className="ys-item-row__title" href={href({ name: 'knowledge', id: item.id })}>
                  {item.title}
                </a>
                <span className="ys-item-row__meta">
                  <TypeBadge item={item} />
                  <span>{ORIGIN_LABELS[item.origin]}</span>
                  {item.review === 'suggested' ? <span>{REVIEW_LABELS.suggested}</span> : null}
                  <span>{relativeTime(item.updatedAt)}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState level={3} title="No knowledge here yet" description="Highlights from this project's conversations and items you add appear here." />
      )}
      <ItemFormDialog open={creating} onClose={() => setCreating(false)} defaults={{ projectId: project.id }} />
    </div>
  );
}
