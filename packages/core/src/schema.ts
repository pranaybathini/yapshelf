import { z } from 'zod';

export const PROVIDERS = ['chatgpt', 'claude', 'claude-code', 'gemini', 'grok', 'deepseek', 'perplexity', 'copilot', 'other'] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_LABELS: Record<Provider, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  grok: 'Grok',
  deepseek: 'DeepSeek',
  perplexity: 'Perplexity',
  copilot: 'Copilot',
  claude: 'Claude',
  'claude-code': 'Claude Code',
  other: 'Other chats',
};

export const ROLES = ['user', 'assistant', 'system', 'tool', 'excerpt'] as const;
export type Role = (typeof ROLES)[number];

export const CAPTURE_SOURCES = ['export', 'page-data', 'page-dom', 'selection', 'backup'] as const;
export type CaptureSource = (typeof CAPTURE_SOURCES)[number];

export const SCHEMA_VERSION = 1 as const;

/** Upper bounds keep a broken page or a hostile file from filling the disk. */
export const LIMITS = {
  titleLength: 300,
  messageLength: 2_000_000,
  messagesPerConversation: 20_000,
} as const;

const epochMs = z.number().int().nonnegative().optional();

export const messageSchema = z.object({
  id: z.string().min(1).max(200),
  role: z.enum(ROLES),
  content: z
    .string()
    .max(LIMITS.messageLength)
    .refine((s) => s.trim().length > 0, { message: 'Message is empty' }),
  createdAt: epochMs,
  model: z.string().max(100).optional(),
});

export const conversationSchema = z
  .object({
    id: z.string().min(3).max(260),
    provider: z.enum(PROVIDERS),
    sourceId: z.string().min(1).max(200),
    kind: z.enum(['conversation', 'clip']),
    title: z.string().min(1).max(LIMITS.titleLength),
    url: z
      .string()
      .url()
      .refine((u) => u.startsWith('https://'), { message: 'Only https links are kept' })
      .optional(),
    createdAt: epochMs,
    updatedAt: epochMs,
    savedAt: z.number().int().nonnegative(),
    capturedVia: z.enum(CAPTURE_SOURCES),
    messages: z.array(messageSchema).min(1, 'No messages found').max(LIMITS.messagesPerConversation),
    schemaVersion: z.literal(SCHEMA_VERSION),
  })
  .refine((c) => c.id === conversationId(c.provider, c.sourceId), {
    message: 'Conversation id does not match provider and source id',
    path: ['id'],
  });

export type Message = z.infer<typeof messageSchema>;
export type Conversation = z.infer<typeof conversationSchema>;

export function conversationId(provider: Provider, sourceId: string): string {
  return `${provider}:${sourceId}`;
}

export class ValidationError extends Error {
  constructor(
    message: string,
    readonly issues: string[] = [],
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** Validates a conversation and returns a clean copy, or throws a readable error. */
export function validateConversation(input: unknown): Conversation {
  const result = conversationSchema.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `${i.path.join('.') || 'conversation'}: ${i.message}`);
  throw new ValidationError(describeIssues(result.error.issues), issues);
}

function describeIssues(issues: z.core.$ZodIssue[]): string {
  const first = issues[0];
  if (!first) return 'The conversation is not valid.';
  const path = first.path;
  if (path[0] === 'messages' && path.length === 1) return 'No messages were found in this conversation.';
  if (path[0] === 'messages' && typeof path[1] === 'number' && path[2] === 'content') {
    return `Message ${path[1] + 1} came out empty so the conversation was not saved.`;
  }
  return `The conversation is not valid (${path.join('.') || 'conversation'}: ${first.message}).`;
}

export function cleanTitle(raw: string | undefined | null, fallback = 'Untitled conversation'): string {
  const t = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return fallback;
  return t.length > LIMITS.titleLength ? `${t.slice(0, LIMITS.titleLength - 1)}…` : t;
}

/** Converts seconds or milliseconds or ISO strings into epoch milliseconds. */
export function toEpochMs(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Values below 1e11 are seconds (1e11 s is year 5138; 1e11 ms is 1973).
    return Math.round(value < 1e11 ? value * 1000 : value);
  }
  if (typeof value === 'string') {
    const n = Date.parse(value);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
  return undefined;
}

export function safeHttpsUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
