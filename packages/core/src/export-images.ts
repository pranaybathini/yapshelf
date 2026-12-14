import { strToU8, zipSync, type Zippable } from 'fflate';
import { conversationToMarkdown, markdownFileName, safeFileName } from './markdown';
import type { Conversation } from './schema';

export interface FetchedImage {
  bytes: Uint8Array;
  /** The image's MIME type, such as `image/png`. */
  type: string;
}

/** Fetches one image, or returns null when it cannot be read. Supplied by the host. */
export type ImageFetcher = (url: string) => Promise<FetchedImage | null>;

const IMAGE = /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g;

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

/** The https image links in a conversation's messages, in order, without repeats. */
export function imageUrls(conversation: Conversation): string[] {
  const seen = new Set<string>();
  for (const m of conversation.messages) for (const match of m.content.matchAll(IMAGE)) seen.add(match[2]!);
  return [...seen];
}

export interface ImageExport {
  zip: Uint8Array;
  fileName: string;
  /** Images that were saved into the zip. */
  saved: number;
  /** Images that could not be read, which stay as links in the Markdown. */
  failed: number;
}

/**
 * One zip with the conversation as Markdown and an `images` folder. Images that were
 * fetched are linked by a relative path; the rest keep their original link.
 */
export async function exportConversationWithImages(
  conversation: Conversation,
  fetchImage: ImageFetcher,
  now = new Date(),
): Promise<ImageExport> {
  const urls = imageUrls(conversation);
  const local = new Map<string, string>();
  const files: Zippable = {};
  const base = safeFileName(conversation.title).slice(0, 80);
  let failed = 0;
  for (const url of urls) {
    let image: FetchedImage | null;
    try {
      image = await fetchImage(url);
    } catch {
      image = null;
    }
    if (!image || image.bytes.length === 0) {
      failed++;
      continue;
    }
    const ext = EXTENSIONS[image.type.split(';')[0]!.trim().toLowerCase()] ?? 'img';
    const name = `images/image-${local.size + 1}.${ext}`;
    local.set(url, name);
    files[`${base}/${name}`] = [image.bytes, { level: 0 }];
  }
  const rewritten: Conversation = {
    ...conversation,
    messages: conversation.messages.map((m) => ({
      ...m,
      content: m.content.replace(IMAGE, (whole, alt: string, url: string) => (local.has(url) ? `![${alt}](${local.get(url)})` : whole)),
    })),
  };
  files[`${base}/${markdownFileName(conversation)}`] = strToU8(conversationToMarkdown(rewritten));
  return { zip: zipSync(files, { level: 6, mtime: now }), fileName: `${base}.zip`, saved: local.size, failed };
}
