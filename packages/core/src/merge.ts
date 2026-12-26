import { keepSavedPictures, PICTURE, PICTURE_ADDRESS } from './images';
import type { Conversation, Message } from './schema';

/**
 * Decides whether an incoming copy of a conversation should replace the stored one.
 * A newer provider timestamp wins; with no timestamps to compare, the copy with more
 * messages wins, and a tie goes to the incoming copy (it is the latest save).
 */
export function shouldReplace(existing: Conversation | undefined, incoming: Conversation): boolean {
  if (!existing) return true;
  if (existing.updatedAt !== undefined && incoming.updatedAt !== undefined) {
    if (incoming.updatedAt !== existing.updatedAt) return incoming.updatedAt > existing.updatedAt;
    return incoming.messages.length >= existing.messages.length;
  }
  return incoming.messages.length >= existing.messages.length;
}

/** True when two copies hold the same conversation, ignoring when and how they were saved. */
export function sameContent(a: Conversation, b: Conversation): boolean {
  return (
    a.title === b.title &&
    a.url === b.url &&
    a.updatedAt === b.updatedAt &&
    a.messages.length === b.messages.length &&
    a.messages.every((m, i) => {
      const n = b.messages[i]!;
      return m.id === n.id && m.role === n.role && m.content === n.content && m.model === n.model;
    })
  );
}

/** True when a message was named after its place on the page, because the site gave it no id. */
const countsPlaces = (c: Conversation) =>
  c.messages.some((m) => /^message-\d+$/.test(m.id) || (m.id.startsWith(c.sourceId + '-') && /^\d+$/.test(m.id.slice(c.sourceId.length + 1))));

/** True when every message was named after its words, because the site gives them no id. */
const namedByWords = (messages: readonly Message[]) => messages.every((m) => /^(?:user|assistant)-[0-9a-f]{16}-\d+$/.test(m.id));

/**
 * A message as text to compare. A picture counts by its address alone, which is made of its pixels when it
 * only exists in the tab. Its description can change, and so can the part of an address after “?”.
 */
const gist = (m: Message) => `${m.role} ${m.content.replace(PICTURE, (_, url: string) => `(${url.replace(/[?#].*$/, '')})`).replace(/\s+/g, ' ').trim()}`;
/** The letters of a reply without its marks, to tell one that was still being written. */
const letters = (m: Message) => m.content.replace(/[\s*_`~#>|\\-]+/g, '');

/**
 * The place in the saved copy of every message on the page, or -1. Messages are matched by their words
 * in order: "Thanks" can come up often, and the page may show only the end of the chat.
 */
function placesByWords(saved: readonly Message[], page: readonly Message[]): number[] {
  const [a, b] = [saved.map(gist), page.map(gist)];
  const wide = b.length + 1;
  // How well the first i saved messages and the first j on the page fit: at best, and with those two as a pair.
  // A pair that follows a pair counts double, so a reply stays with its question.
  const best = new Uint32Array((a.length + 1) * wide);
  const pair = new Uint32Array(best.length);
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const [at, before] = [i * wide + j, (i - 1) * wide + j - 1];
      if (a[i - 1] === b[j - 1]) pair[at] = 1 + Math.max(best[before]!, pair[before]! && pair[before]! + 1);
      best[at] = Math.max(pair[at]!, best[at - 1]!, best[at - wide]!);
    }
  const places = b.map(() => -1);
  for (let i = a.length, j = b.length, follows = false; i && j; ) {
    const at = i * wide + j;
    if (follows || (pair[at] && pair[at] === best[at])) {
      places[--j] = --i;
      const before = i * wide + j;
      follows = pair[before]! > 0 && pair[at] === pair[before]! + 2;
    } else if (best[at - wide]! >= best[at - 1]!) i--;
    else j--;
  }
  // A reply right after the same question that only goes on where the saved one stops is the same reply.
  for (let j = 1; j < b.length; j++) {
    const before = places[j - 1]!;
    const [old, now] = [saved[before + 1], page[j]!];
    if (places[j] !== -1 || before < 0 || !old || old.role !== 'assistant' || now.role !== 'assistant' || places.includes(before + 1)) continue;
    const [x, y] = [letters(old), letters(now)];
    if (x && y && (y.startsWith(x) || x.startsWith(y))) places[j] = before + 1;
  }
  return places;
}

/**
 * Keeps the saved text of a message that differs only in the address of a picture. Returns the saved
 * address of each picture by the address it has on the page now.
 */
export function keepSavedText(page: Message[], saved: Message[]): Map<string, string> {
  if (!namedByWords(page) || !namedByWords(saved)) return keepSavedPictures(page, saved);
  const addresses = new Map<string, string>();
  placesByWords(saved, page).forEach((place, i) => {
    const [old, now] = [saved[place], page[i]!];
    if (!old || old.content === now.content || gist(old) !== gist(now)) return;
    const kept = old.content.match(PICTURE_ADDRESS) ?? [];
    now.content.match(PICTURE_ADDRESS)?.forEach((address, n) => addresses.set(address, kept[n]!));
    now.content = old.content;
  });
  return addresses;
}

/** `addNewMessages` for a site that gives messages no id. Everything can be matched, so nothing asks for a review. */
function addByWords(saved: Conversation, incoming: Conversation): Conversation {
  const places = placesByWords(saved.messages, incoming.messages);
  const taken = new Set(saved.messages.map((m) => m.id));
  /** The page counts from the first message it shows, so its name can belong to an earlier one. */
  const named = (m: Message): Message => {
    const [, words, count] = /^(.*)-(\d+)$/.exec(m.id)!;
    let n = Number(count);
    while (taken.has(`${words}-${n}`)) n++;
    taken.add(`${words}-${n}`);
    return { ...m, id: `${words}-${n}` };
  };
  const messages: Message[] = [];
  let next = 0;
  let added: Message[] = [];
  incoming.messages.forEach((m, i) => {
    const place = places[i]!;
    if (place < 0) return void added.push(named(m));
    const old = saved.messages[place]!;
    messages.push(...saved.messages.slice(next, place), ...added, letters(m).length > letters(old).length ? { ...m, id: old.id } : old);
    added = [];
    next = place + 1;
  });
  return { ...saved, ...incoming, messages: [...messages, ...saved.messages.slice(next), ...added] };
}

/**
 * Adds the messages that only the incoming copy has and keeps every saved one. After an edit the new
 * version follows the old one, and parts of a long chat that load later go where they belong.
 * `changed` is the same copy with new words for messages that were already saved, for a review.
 * Returns null when the two copies cannot be matched message by message.
 */
export function addNewMessages(saved: Conversation, incoming: Conversation): { copy: Conversation; changed?: Conversation } | null {
  if (namedByWords(saved.messages) && namedByWords(incoming.messages)) return { copy: addByWords(saved, incoming) };
  if (countsPlaces(saved) || countsPlaces(incoming)) return null;
  const places = new Map(saved.messages.map((m, i) => [m.id, i]));
  const changed = new Map<string, Message>();
  const messages: Message[] = [];
  let next = 0;
  let unknown: Message[] = [];
  const same = (a: Message | undefined, b: Message | undefined) => !!a && !!b && a.role === b.role && a.content === b.content;
  // Joins what each copy has between two messages they share.
  const join = (end: number) => {
    const kept = saved.messages.slice(next, end);
    // An export can name a message differently than the page does.
    let known = 0;
    while (same(kept[known], unknown[known])) known++;
    messages.push(...kept, ...unknown.slice(known));
    unknown = [];
  };
  for (const m of incoming.messages) {
    const place = places.get(m.id);
    if (place === undefined) {
      unknown.push(m);
      continue;
    }
    if (place < next) return null;
    join(place);
    const old = saved.messages[place]!;
    messages.push(old);
    if (!same(old, m)) changed.set(m.id, m);
    next = place + 1;
  }
  join(saved.messages.length);
  const updatedAt = Math.max(saved.updatedAt ?? 0, incoming.updatedAt ?? 0) || undefined;
  const copy = { ...saved, ...incoming, updatedAt, messages };
  return changed.size ? { copy, changed: { ...copy, messages: messages.map((m) => changed.get(m.id) ?? m) } } : { copy };
}
