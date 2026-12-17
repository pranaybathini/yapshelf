/**
 * Pictures kept with a saved chat. The messages keep their original image links; the bytes live in
 * the `images` table, keyed by chat and link, so exports and re-imports of the chat are unchanged.
 */

export const IMAGE_LIMITS = {
  /** The largest single picture kept. Larger ones stay as links. */
  perImage: 10 * 1024 * 1024,
  /** The most picture bytes kept for one chat in one save. */
  perChat: 30 * 1024 * 1024,
  /** The most pictures kept for one chat. */
  count: 200,
} as const;

/** Where chat pictures live. Only these hosts are ever asked for a picture. */
export const IMAGE_HOSTS: ReadonlySet<string> = new Set(['images.openai.com', 'chatgpt.com', 'claude.ai']);

/** Only raster formats. SVG is left out because it can carry scripts and links. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'] as const;

export function isImageType(type: string): boolean {
  return (IMAGE_TYPES as readonly string[]).includes(type.split(';')[0]!.trim().toLowerCase());
}

export interface StoredImage {
  conversationId: string;
  /** The https address the message links to. */
  url: string;
  type: string;
  bytes: Uint8Array;
  size: number;
  savedAt: number;
}

/** What the page hands over: the bytes as base64, because browser messages cannot carry binary. */
export interface CapturedImage {
  url: string;
  type: string;
  data: string;
}

const IMAGE_MARKDOWN = /!\[[^\]]*\]\((https:\/\/[^\s)]+)\)/g;

/** The https image links in a chat's messages, in order, without repeats. */
export function imageLinks(messages: { content: string }[]): string[] {
  const seen = new Set<string>();
  for (const m of messages) for (const match of m.content.matchAll(IMAGE_MARKDOWN)) seen.add(match[1]!);
  return [...seen];
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export function base64ToBytes(data: string): Uint8Array {
  const bin = atob(data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Checks pictures from an untrusted page: only links the chat actually has, only real image types, within limits. */
export function acceptImages(
  conversationId: string,
  messages: { content: string }[],
  captured: CapturedImage[],
  savedAt: number,
): { accepted: StoredImage[]; rejected: number } {
  const allowed = new Set(imageLinks(messages));
  const accepted: StoredImage[] = [];
  const seen = new Set<string>();
  let total = 0;
  let rejected = 0;
  for (const c of captured) {
    if (typeof c?.url !== 'string' || typeof c.type !== 'string' || typeof c.data !== 'string') {
      rejected++;
      continue;
    }
    if (!allowed.has(c.url) || seen.has(c.url) || !isImageType(c.type) || accepted.length >= IMAGE_LIMITS.count) {
      rejected++;
      continue;
    }
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(c.data);
    } catch {
      rejected++;
      continue;
    }
    if (bytes.length === 0 || bytes.length > IMAGE_LIMITS.perImage || total + bytes.length > IMAGE_LIMITS.perChat) {
      rejected++;
      continue;
    }
    seen.add(c.url);
    total += bytes.length;
    accepted.push({
      conversationId,
      url: c.url,
      type: c.type.split(';')[0]!.trim().toLowerCase(),
      bytes,
      size: bytes.length,
      savedAt,
    });
  }
  return { accepted, rejected };
}

/** Stable keys keep a reopened blob or data image from looking like an edited reply. */
export async function stabilizePictures(messages: { content: string }[], pictures: StoredImage[]) {
  const keys = new Map<string, string>();
  for (const picture of pictures) {
    if (new URL(picture.url).hostname !== 'local.yapshelf.invalid') continue;
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(picture.bytes));
    const key = new URL(picture.url);
    key.pathname = '/' + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    keys.set(picture.url, key.href);
    picture.url = key.href;
  }
  if (keys.size)
    for (const m of messages)
      m.content = m.content.replace(IMAGE_MARKDOWN, (full: string, url: string) =>
        keys.has(url) ? full.replace(url, keys.get(url)!) : full,
      );
}
