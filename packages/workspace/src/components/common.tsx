import { Avatar, KnowledgeTypeBadge, Tag } from '@yapshelf/ui';
import type { KnowledgeItem, Project } from '@yapshelf/core/model';
import type { Provider } from '@yapshelf/core/schema';
import type { ReactNode } from 'react';
import { providerAvatar, typeLabel } from '../format';
import { href } from '../router';

export function ProviderAvatar({ provider, size = 'sm' }: { provider: Provider; size?: 'sm' | 'md' }) {
  return <Avatar {...providerAvatar(provider)} size={size} />;
}

/** A small book spine in the colour of where a conversation was saved from. Decorative: the source is named in text beside it. */
export function SourceSpine({ provider }: { provider: Provider }) {
  return <span className="ys-spine" data-src={provider} aria-hidden="true" />;
}

export function TypeBadge({ item }: { item: Pick<KnowledgeItem, 'type'> }) {
  return <KnowledgeTypeBadge type={item.type} label={typeLabel(item.type)} />;
}

export function ProjectTag({ project, onRemove }: { project: Project; onRemove?: () => void }) {
  return (
    <Tag color={project.color ?? 'ink'} onRemove={onRemove} removeLabel={`Remove from ${project.name}`}>
      <a className="ys-plain-link" href={href({ name: 'project', id: project.id, tab: 'overview' })}>
        {project.name}
      </a>
    </Tag>
  );
}

export function ProjectDot({ color }: { color?: Project['color'] }) {
  return <span className="ys-project-dot" style={{ background: `var(--ys-project-${color ?? 'ink'})` }} aria-hidden="true" />;
}

/** Highlights search terms in plain text without HTML injection. */
export function HighlightTerms({ text, terms }: { text: string; terms: readonly string[] }): ReactNode {
  const words = terms.map((t) => t.trim()).filter((t) => t.length > 1);
  if (!words.length) return text;
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(pattern).map((part, i) => (i % 2 === 1 ? <mark key={i} className="ys-term">{part}</mark> : part));
}

export function Section({ title, actions, children, level = 2 }: { title: string; actions?: ReactNode; children: ReactNode; level?: 2 | 3 }) {
  const H = `h${level}` as const;
  return (
    <section className="ys-section">
      <header className="ys-section__header">
        <H className="ys-section__title">{title}</H>
        {actions ? <div className="ys-section__actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}
