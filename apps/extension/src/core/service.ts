import { firstLine } from '../adapters/dom';
import { providerForUrl } from '@yapshelf/core/hosts';
import type { Repository } from '@yapshelf/core/db';
import type {
  CaptureResponse,
  ContentRequest,
  PageRequest,
  ProbeResponse,
  ProbeTabResponse,
  SaveTabResponse,
  SelectionResponse,
} from './protocol';
import {
  cleanTitle,
  conversationId,
  PROVIDERS,
  safeHttpsUrl,
  validateConversation,
  ValidationError,
  type Conversation,
  type Provider,
} from '@yapshelf/core/schema';

/**
 * Background logic, kept free of extension APIs so it can be tested directly.
 * The background entrypoint wires these functions to chrome.* events.
 */
export interface ServiceDeps {
  repo: Repository;
  /** Sends a message to the content script in a tab; rejects when none is listening. */
  sendToTab: <T>(tabId: number, message: ContentRequest) => Promise<T>;
  /** The tab's URL, when the extension may see it (only on supported sites). */
  tabUrl: (tabId: number) => Promise<string | undefined>;
  now: () => number;
  randomId: () => string;
}

const RELOAD_MESSAGE = 'Reload the page and try again. Pages that were open before Threadkeep was installed need a reload.';

type TabCheck =
  | { ok: true; provider: Provider; url?: URL }
  | { ok: false; reason: 'unsupported' }
  | { ok: false; reason: 'reload'; provider: Provider; url: URL };

/**
 * Works out whether a tab is a supported page with a working content script. The tab's
 * URL is used when the browser shares it; otherwise the content script's own answer
 * decides, since it only ever runs on supported sites.
 */
async function checkTab(deps: ServiceDeps, tabId: number): Promise<TabCheck & { probe?: NonNullable<ProbeResponse> }> {
  const raw = await deps.tabUrl(tabId).catch(() => undefined);
  let url: URL | undefined;
  if (raw) {
    try {
      url = new URL(raw);
    } catch {
      return { ok: false, reason: 'unsupported' };
    }
    if (!providerForUrl(url)) return { ok: false, reason: 'unsupported' };
  }
  let probe: ProbeResponse;
  try {
    probe = await deps.sendToTab<ProbeResponse>(tabId, { type: 'tk:probe' });
  } catch {
    return url ? { ok: false, reason: 'reload', provider: providerForUrl(url)!, url } : { ok: false, reason: 'unsupported' };
  }
  if (!probe || !PROVIDERS.includes(probe.provider)) return { ok: false, reason: 'unsupported' };
  if (url && providerForUrl(url) !== probe.provider) return { ok: false, reason: 'unsupported' };
  return { ok: true, provider: probe.provider, url, probe };
}

export async function probeTab(deps: ServiceDeps, tabId: number): Promise<ProbeTabResponse> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) return { ok: false, reason: check.reason };
  const { provider, conversationId, title } = check.probe!;
  return { ok: true, provider, conversationId, title };
}

export async function saveTab(deps: ServiceDeps, tabId: number): Promise<SaveTabResponse> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) {
    return { ok: false, error: check.reason === 'reload' ? RELOAD_MESSAGE : 'Open a ChatGPT or Claude conversation to save it.' };
  }
  let response: CaptureResponse;
  try {
    response = await deps.sendToTab<CaptureResponse>(tabId, { type: 'tk:capture' });
  } catch {
    return { ok: false, error: RELOAD_MESSAGE };
  }
  if (!response || typeof response !== 'object') return { ok: false, error: RELOAD_MESSAGE };
  if (!response.ok) return { ok: false, error: response.error || 'This conversation could not be saved.' };

  let conversation: Conversation;
  try {
    // Validate again here: the worker never trusts what a page context sends.
    conversation = validateConversation(response.conversation);
  } catch (error) {
    return { ok: false, error: error instanceof ValidationError ? error.message : 'The captured data was not valid.' };
  }
  if (conversation.provider !== check.provider || conversation.kind !== 'conversation') {
    return { ok: false, error: 'The captured conversation does not match this site.' };
  }
  try {
    const summary = await deps.repo.save([conversation]);
    const status = summary.added ? 'added' : summary.updated ? 'updated' : 'unchanged';
    return { ok: true, id: conversation.id, title: conversation.title, messageCount: conversation.messages.length, status };
  } catch {
    return { ok: false, error: 'Saving failed. Your browser may be out of storage space.' };
  }
}

export async function saveSelection(
  deps: ServiceDeps,
  tabId: number,
  selectionText: string | undefined,
): Promise<SaveTabResponse> {
  const check = await checkTab(deps, tabId);
  // A page whose content script is gone (after an extension update) can still give us
  // the plain text the browser passed along, as long as the URL shows a supported site.
  if (!check.ok && check.reason === 'unsupported') return { ok: false, error: 'Clips can be saved on ChatGPT and Claude pages.' };
  const { provider } = check;
  let markdown = selectionText?.trim() ?? '';
  let pageTitle = '';
  let pageUrl = check.url?.toString();
  try {
    const res = await deps.sendToTab<SelectionResponse>(tabId, { type: 'tk:selection' });
    if (res?.ok && res.markdown.trim()) {
      markdown = res.markdown.trim();
      pageTitle = res.title;
      pageUrl ??= res.url;
    }
  } catch {
    // Fall back to the plain text the browser gave us.
  }
  const safeUrl = safeHttpsUrl(pageUrl);
  const linkedUrl = safeUrl && providerForUrl(new URL(safeUrl)) === provider ? safeUrl : undefined;
  if (!markdown) return { ok: false, error: 'Select some text first.' };
  const sourceId = `clip-${deps.randomId()}`;
  const now = deps.now();
  const clip: Conversation = {
    id: conversationId(provider, sourceId),
    provider,
    sourceId,
    kind: 'clip',
    title: cleanTitle(firstLine(markdown.replace(/^[#>*\-\s`]+/gm, ''), 70), 'Clip'),
    url: linkedUrl,
    createdAt: now,
    updatedAt: now,
    savedAt: now,
    capturedVia: 'selection',
    messages: [
      {
        id: `${sourceId}-1`,
        role: 'excerpt',
        content: pageTitle ? `${markdown}\n\n*From: ${pageTitle.replace(/[*_]/g, '')}*` : markdown,
        createdAt: now,
      },
    ],
    schemaVersion: 1,
  };
  try {
    const valid = validateConversation(clip);
    await deps.repo.save([valid]);
    return { ok: true, id: valid.id, title: valid.title, messageCount: 1, status: 'added' };
  } catch (error) {
    return { ok: false, error: error instanceof ValidationError ? error.message : 'Saving the clip failed.' };
  }
}

export async function handlePageRequest(deps: ServiceDeps, request: PageRequest) {
  switch (request.type) {
    case 'tk:probe-tab':
      return probeTab(deps, request.tabId);
    case 'tk:save-tab':
      return saveTab(deps, request.tabId);
  }
}
