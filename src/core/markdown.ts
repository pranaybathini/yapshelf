import { PROVIDER_LABELS, type Conversation, type Role } from './schema';

const ROLE_HEADINGS: Record<Role, string> = {
  user: 'You',
  assistant: 'Assistant',
  system: 'System',
  tool: 'Tool',
  excerpt: 'Excerpt',
};

function isoDate(ms: number | undefined): string | undefined {
  return ms === undefined ? undefined : new Date(ms).toISOString();
}

/** YAML-safe scalar: always double-quoted with escapes. */
function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function roleHeading(conversation: Conversation, role: Role): string {
  if (role === 'assistant') return PROVIDER_LABELS[conversation.provider];
  return ROLE_HEADINGS[role];
}

/** Renders one conversation as a Markdown document with YAML front matter. */
export function conversationToMarkdown(conversation: Conversation): string {
  const front: string[] = [
    '---',
    `title: ${yamlString(conversation.title)}`,
    `provider: ${conversation.provider}`,
    `kind: ${conversation.kind}`,
  ];
  if (conversation.url) front.push(`url: ${yamlString(conversation.url)}`);
  const created = isoDate(conversation.createdAt);
  const updated = isoDate(conversation.updatedAt);
  if (created) front.push(`created: ${created}`);
  if (updated) front.push(`updated: ${updated}`);
  front.push(`saved: ${isoDate(conversation.savedAt)}`);
  front.push(`messages: ${conversation.messages.length}`);
  front.push('---', '');

  const body: string[] = [`# ${conversation.title}`, ''];
  for (const message of conversation.messages) {
    const heading = roleHeading(conversation, message.role);
    const meta = [message.model, isoDate(message.createdAt)].filter(Boolean).join(', ');
    body.push(`## ${heading}${meta ? ` (${meta})` : ''}`, '', message.content.trim(), '');
  }
  return `${front.join('\n')}\n${body.join('\n').trimEnd()}\n`;
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A file name that is safe on Windows, macOS and Linux. */
export function safeFileName(title: string, fallback = 'conversation'): string {
  let name = title
    .normalize('NFKC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
  if (name.length > 80) name = name.slice(0, 80).trim();
  if (!name || RESERVED.test(name)) name = fallback;
  return name;
}

export function markdownFileName(conversation: Conversation): string {
  const date = new Date(conversation.updatedAt ?? conversation.createdAt ?? conversation.savedAt)
    .toISOString()
    .slice(0, 10);
  return `${date} ${safeFileName(conversation.title)}.md`;
}

/** Makes file names unique inside one folder by adding (2), (3) and so on. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${base} (${n})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
