import { firstLine } from '../adapters/dom';
import { providerForUrl } from './hosts';
import type { Repository } from './db';
import type {
  CaptureResponse,
  ContentRequest,
  PageRequest,
  ProbeResponse,
  ProbeTabResponse,
  SaveTabResponse,
  SelectionResponse,
} from './protocol';
import { cleanTitle, conversationId, safeHttpsUrl, validateConversation, ValidationError, type Conversation } from './schema';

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

async function supportedTab(deps: ServiceDeps, tabId: number): Promise<URL | null> {
  const raw = await deps.tabUrl(tabId).catch(() => undefined);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return providerForUrl(url) ? url : null;
  } catch {
    return null;
  }
}

export async function probeTab(deps: ServiceDeps, tabId: number): Promise<ProbeTabResponse> {
  if (!(await supportedTab(deps, tabId))) return { ok: false, reason: 'unsupported' };
  try {
    const probe = await deps.sendToTab<ProbeResponse>(tabId, { type: 'tk:probe' });
    if (!probe) return { ok: false, reason: 'unsupported' };
    return { ok: true, ...probe };
  } catch {
    return { ok: false, reason: 'reload' };
  }
}

export async function saveTab(deps: ServiceDeps, tabId: number): Promise<SaveTabResponse> {
  const url = await supportedTab(deps, tabId);
  if (!url) return { ok: false, error: 'Open a ChatGPT or Claude conversation to save it.' };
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
  if (conversation.provider !== providerForUrl(url)) {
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
  const url = await supportedTab(deps, tabId);
  if (!url) return { ok: false, error: 'Clips can be saved on ChatGPT and Claude pages.' };
  const provider = providerForUrl(url)!;
  let markdown = selectionText?.trim() ?? '';
  let pageTitle = '';
  try {
    const res = await deps.sendToTab<SelectionResponse>(tabId, { type: 'tk:selection' });
    if (res?.ok && res.markdown.trim()) {
      markdown = res.markdown.trim();
      pageTitle = res.title;
    }
  } catch {
    // Fall back to the plain text the browser gave us.
  }
  if (!markdown) return { ok: false, error: 'Select some text first.' };
  const sourceId = `clip-${deps.randomId()}`;
  const now = deps.now();
  const clip: Conversation = {
    id: conversationId(provider, sourceId),
    provider,
    sourceId,
    kind: 'clip',
    title: cleanTitle(firstLine(markdown.replace(/^[#>*\-\s`]+/gm, ''), 70), 'Clip'),
    url: safeHttpsUrl(url.toString()),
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
