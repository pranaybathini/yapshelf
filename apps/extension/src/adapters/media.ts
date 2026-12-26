import { IMAGE_LIMITS, isImageType, type CapturedImage } from '@yapshelf/core/images';

// Never persist session-specific blob URLs or embed data URLs in message text.
const temporary = new WeakMap<HTMLImageElement, string>();
export function destination(raw: string, base: string) {
  if (!raw.trim()) return '';
  try {
    const u = new URL(raw, base.startsWith('https:') ? base : undefined);
    if (!['https:', 'http:', 'mailto:'].includes(u.protocol) || u.username || u.password) return '';
    return u.href.replaceAll('(', '%28').replaceAll(')', '%29');
  } catch {
    return '';
  }
}
export function pictureKey(img: HTMLImageElement, base: string) {
  const raw =
    (img.hasAttribute('srcset') || img.closest('picture') ? img.currentSrc : '') ||
    img.getAttribute('src') ||
    img.getAttribute('data-src') ||
    img.getAttribute('srcset')?.split(/[\s,]/)[0] ||
    '';
  if (raw.startsWith('blob:') || /^data:image\/(png|jpeg|gif|webp|avif);base64,/i.test(raw)) {
    let key = temporary.get(img);
    if (!key) {
      key = 'https://local.yapshelf.invalid/' + crypto.randomUUID();
      temporary.set(img, key);
    }
    return key;
  }
  const url = destination(raw, base);
  return url.startsWith('https:') ? url : '';
}

/** Give images already loading on the page a shared deadline. Never assign a source. */
export async function waitForPictures(doc: Document, urls: string[]) {
  if (!urls.length) return;
  const wanted = new Set(urls);
  const pending: Promise<void>[] = [];
  for (const img of doc.querySelectorAll('img')) {
    if (img.complete || !img.currentSrc || !wanted.delete(pictureKey(img, doc.URL))) continue;
    pending.push(img.decode().catch(() => undefined));
    if (!wanted.size) break;
  }
  if (!pending.length) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(pending),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, 1500); }),
  ]);
  clearTimeout(timer);
}

/** Recover already decoded pixels when a provider URL expires or only exists in this tab. */
export function displayedPictures(doc: Document, urls: string[], used: number): CapturedImage[] {
  const wanted = new Set(urls);
  const saved: CapturedImage[] = [];
  for (const img of doc.querySelectorAll('img')) {
    if (!wanted.size || used >= IMAGE_LIMITS.perChat) break;
    const url = pictureKey(img, doc.URL);
    if (!wanted.has(url)) continue;
    try {
      const src = img.currentSrc || img.src;
      const data = src.match(/^data:(image\/[\w+.-]+);base64,([\w+/=]+)$/i);
      let picture: CapturedImage;
      if (data && isImageType(data[1]!)) picture = { url, type: data[1]!, data: data[2]! };
      else {
        const width = img.naturalWidth,
          height = img.naturalHeight;
        if (!img.complete || !width || !height || width * height > 16000000) continue;
        const canvas = doc.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, 0, 0);
        picture = { url, type: 'image/png', data: canvas.toDataURL('image/png').split(',')[1] ?? '' };
      }
      const size = Math.ceil(picture.data.length * 0.75);
      if (!size || size > IMAGE_LIMITS.perImage || used + size > IMAGE_LIMITS.perChat) continue;
      saved.push(picture);
      wanted.delete(url);
      used += size;
    } catch {
      /* Cross-origin canvases are intentionally unreadable. Keep the link. */
    }
  }
  return saved;
}
