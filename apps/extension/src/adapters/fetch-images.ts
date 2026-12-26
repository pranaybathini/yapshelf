import { bytesToBase64, IMAGE_HOSTS, IMAGE_LIMITS, isImageType, type CapturedImage } from '@yapshelf/core/images';

export interface FetchImagesResult {
  images: CapturedImage[];
  /** Links that could not be read, were too large or are not on a chat site. They stay as links. */
  failed: number;
}

const TIMEOUT_MS = 20_000;
const PARALLEL = 4;

/**
 * Downloads the pictures a chat links to, from the page itself so the browser's own session for
 * that site is used (sent only to the page's own origin) and nothing else is contacted. Only https links on the chat sites are asked
 * for; no referrer is sent. Never throws: a picture that cannot be read counts as failed.
 */
export async function fetchChatImages(urls: string[], fetchFn: typeof fetch = fetch, pageOrigin: string | undefined = globalThis.location?.origin): Promise<FetchImagesResult> {
  const images: CapturedImage[] = [];
  let failed = 0;
  let total = 0;
  const queue = urls.slice(0, IMAGE_LIMITS.count);
  failed += urls.length - queue.length;

  const one = async (url: string) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      failed++;
      return;
    }
    if (parsed.protocol !== 'https:' || !IMAGE_HOSTS.has(parsed.hostname)) {
      failed++;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      // The session only goes to the page's own site; a picture host elsewhere gets an anonymous request,
      // which is also what its CORS rules usually allow.
      const credentials = parsed.origin === pageOrigin ? 'include' : 'omit';
      const res = await fetchFn(parsed.toString(), { credentials, referrerPolicy: 'no-referrer', signal: controller.signal });
      const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
      const declared = Number(res.headers.get('content-length') ?? 0);
      if (!res.ok || !isImageType(type) || declared > IMAGE_LIMITS.perImage) {
        failed++;
        return;
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length === 0 || bytes.length > IMAGE_LIMITS.perImage || total + bytes.length > IMAGE_LIMITS.perChat) {
        failed++;
        return;
      }
      total += bytes.length;
      images.push({ url, type, data: bytesToBase64(bytes) });
    } catch {
      failed++;
    } finally {
      clearTimeout(timer);
    }
  };

  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
      while (next < queue.length) await one(queue[next++]!);
    }),
  );
  return { images, failed };
}

/** Downloads web pictures from their public host: without cookies, and never through a redirect. */
export function fetchWebPictures(urls: string[]): Promise<FetchImagesResult> {
  return fetchChatImages(urls, (url, init) => fetch(url, { ...init, credentials: 'omit', redirect: 'error' }));
}
