import { keepSavedText } from '@yapshelf/core/merge';
import { receive } from '@yapshelf/core/recovery';
import { matchProject, fileProjects } from '@yapshelf/core/organize';
import { firstLine } from '../adapters/dom';
import { matchSaved, matchTarget } from '../highlights/match';
import { providerForUrl, siteNames } from '@yapshelf/core/hosts';
import type { ItemPatch, Repository } from '@yapshelf/core/db';
import { fetchWebPictures } from '../adapters/fetch-images';
import { acceptImages, isWebPicture, stabilizePictures, lastingAddresses, imageLinks, IMAGE_LIMITS } from '@yapshelf/core/images';
import { ModelValidationError, type HighlightType } from '@yapshelf/core/model';
import {
  captureWarningsSchema,
  pageTargetSchema,
  type CaptureResponse,
  type ContentRequest,
  type ContentToWorker,
  type HighlightFromPageResponse,
  type LayoutResponse,
  type PageRequest,
  type PageTargetInput,
  type PicturesResponse,
  type ProbeResponse,
  type ProbeTabResponse,
  type ResponseMap,
  type SaveTabResponse,
  type SelectionResponse,
  type TargetResponse,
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
  canReadOpenAIImages?: () => Promise<boolean>;
  replaceIncoming?: () => Promise<boolean>;
  autoFile?: () => Promise<boolean>;
  /** Sends a message to the content script in a tab; rejects when none is listening. */
  sendToTab: <T>(tabId: number, message: ContentRequest) => Promise<T>;
  /** The tab's URL, when the extension may see it (only on supported sites). */
  tabUrl: (tabId: number) => Promise<string | undefined>;
  now: () => number;
  randomId: () => string;
}

const RELOAD_MESSAGE = 'Reload the page and try again. Pages that were open before YapShelf was installed need a reload.';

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

export async function saveTab(deps: ServiceDeps, tabId: number, automaticId?:string): Promise<SaveTabResponse> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) {
    return { ok: false, error: check.reason === 'reload' ? RELOAD_MESSAGE : 'Open a saved conversation on a supported chat site.' };
  }
  if (automaticId && check.probe?.conversationId !== automaticId) {
    return {ok:false,error:'The open conversation changed.'};
  }
  return captureAndSave(deps, tabId, check.provider,automaticId);
}

/**
 * The pictures an automatic save still needs. It runs after every reply, so the page is asked only
 * for pictures that are not stored yet. `saved` has the address each picture was saved with.
 */
async function newPictures(deps: ServiceDeps, tabId: number, automaticId: string, conversation: Conversation, saved: ReadonlyMap<string, string>) {
  const onPage = new Map([...saved].map(([now, kept]) => [kept, now]));
  const links = imageLinks(conversation.messages).slice(0, IMAGE_LIMITS.count);
  const stored = await Promise.all(links.map((url) => deps.repo.getImage(conversation.id, url)));
  const wanted = links.filter((_, i) => !stored[i]);
  const urls = wanted.map((url) => onPage.get(url) ?? url);
  const response = wanted.length
    ? await deps.sendToTab<PicturesResponse>(tabId, { type: 'tk:pictures', automaticId, urls }).catch(() => undefined)
    : undefined;
  return { wanted, images: Array.isArray(response?.images) ? response.images : [] };
}

/** Asks the tab's content script for the open conversation, validates it and saves it. */
async function captureAndSave(deps: ServiceDeps, tabId: number, provider: Provider, automaticId?:string): Promise<SaveTabResponse> {
  let response: CaptureResponse;
  try {
    response = await deps.sendToTab<CaptureResponse>(tabId, { type: 'tk:capture', ...(automaticId ? {automaticId} : {}) });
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
  if (conversation.provider !== provider || conversation.kind !== 'conversation') {
    return { ok: false, error: 'The captured conversation does not match this site.' };
  }
  if (automaticId && (conversation.sourceId !== automaticId || conversation.messages.at(-1)?.role !== 'assistant')) {
    return {ok:false,error:'The conversation changed or has an unfinished reply.'};
  }
  const parsedWarnings = captureWarningsSchema.safeParse(response.warnings ?? []);
  const warnings = parsedWarnings.success ? parsedWarnings.data : [];
  const complete = response.complete !== false && warnings.length === 0;
  try {
    const at = deps.now();
    const saved = new Map([
      ...lastingAddresses(conversation.messages),
      ...keepSavedText(conversation.messages, (await deps.repo.get(conversation.id))?.messages ?? []),
    ]);
    const keptAddresses = new Set(saved.values());
    const automatic = automaticId ? await newPictures(deps, tabId, automaticId, conversation, saved) : undefined;
    const captured = (automatic?.images ?? (Array.isArray(response.images) ? response.images : [])).map((image) => ({ ...image, url: saved.get(image?.url) ?? image?.url }));
    const wanted = automatic?.wanted ?? (response.imagesFailed ? imageLinks(conversation.messages).slice(0, IMAGE_LIMITS.count) : []);
    const missing = provider === 'chatgpt'
      ? wanted.filter(url => isWebPicture(url) && !captured.some(image => image?.url === url))
      : [];
    const allowed = missing.length > 0 && await deps.canReadOpenAIImages?.().catch(() => false);
    // Retry only the provider's static image host, never a redirect or an authenticated request.
    const recovered = allowed
      ? (await fetchWebPictures(missing)).images
      : [];
    const { accepted, rejected } = acceptImages(conversation.id, conversation.messages, [...captured, ...recovered], at);
    // A picture of a message that is already saved keeps the address that message has.
    await stabilizePictures(conversation.messages, accepted.filter(picture => !keptAddresses.has(picture.url)));
    const notes = complete ? warnings : warnings.length ? warnings : ['The page reported a partial capture.'];
    const replaceIncoming = !automaticId && (await deps.replaceIncoming?.().catch(() => false)) === true;
    const appendNew = !replaceIncoming;
    const summary = await receive(deps.repo, [conversation], { at, warnings: notes, pictures: accepted, replaceIncoming, appendNew }).catch((error) => {
      if (!accepted.length) throw error;
      return receive(deps.repo, [conversation], { at, replaceIncoming, appendNew, warnings: [...notes, 'Could not store the image files.'] });
    });
    const status = summary.added ? 'added' : summary.updated ? 'updated' : 'unchanged';
    if (status === 'added' && complete && (await deps.autoFile?.().catch(() => false))) {
      try {
        const project = matchProject(conversation, await deps.repo.listProjects());
        if (project) await fileProjects(deps.repo, [{ name: project.name, projectId: project.id, ids: [conversation.id] }]);
      } catch {
        warnings.push('Chat saved. Automatic filing failed.');
      }
    }
    const receipt = summary.receipt;
    const savedCopy = await deps.repo.get(conversation.id);
    const missed = receipt
      ? Math.max(
          receipt.total - receipt.local,
          rejected + Math.max(0, (Number.isSafeInteger(response.imagesFailed) ? response.imagesFailed! : 0) - recovered.length),
        )
      : 0;
    const imageNote = missed
      ? `${missed} picture${missed === 1 ? '' : 's'} could not be saved. Only the reference was kept.`
      : undefined;
    return {
      ok: true,
      id: conversation.id,
      title: conversation.title,
      messageCount: savedCopy?.messages.length ?? conversation.messages.length,
      status,
      complete,
      warnings,
      receipt,
      review: !!summary.review,
      ...(imageNote ? { imageNote } : {}),
      ...(missing.length && !allowed && missed ? { requestImageRetry: true } : {}),
    };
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
  if (!check.ok && check.reason === 'unsupported') return { ok: false, error: `Clips can be saved on ${siteNames()}.` };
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
    await receive(deps.repo, [valid], { warnings: ['Selected text only.'], at: deps.now() });
    return { ok: true, id: valid.id, title: valid.title, messageCount: 1, status: 'added', complete: true, warnings: [] };
  } catch (error) {
    return { ok: false, error: error instanceof ValidationError ? error.message : 'Saving the clip failed.' };
  }
}

// ---------------------------------------------------------------- highlights from a page

const NOT_A_CHAT = `Highlights can be saved in chats on ${siteNames()}.`;

/**
 * Saves a highlight from the live page. When the saved copy already holds that exact message, the
 * highlight goes straight to it: reading a long chat again takes seconds and scrolls the page.
 * Otherwise captures and saves the conversation first (the same flow as the Save button), then
 * finds the selected passage or message in the saved copy and anchors the highlight to it.
 */
export async function highlightFromTarget(
  deps: ServiceDeps,
  tabId: number,
  highlightType: HighlightType,
  target: PageTargetInput,
  comment?: string,
): Promise<HighlightFromPageResponse> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) return { ok: false, error: check.reason === 'reload' ? RELOAD_MESSAGE : NOT_A_CHAT };
  const sourceId = check.probe?.conversationId;
  const stored = sourceId ? await deps.repo.get(conversationId(check.provider, sourceId)) : undefined;
  const known = stored && matchSaved(stored, target);
  if (known) return anchorHighlight(deps, stored, known, highlightType, comment, { complete: true, warnings: [] });

  const saved = await captureAndSave(deps, tabId, check.provider);
  if (!saved.ok) return saved;
  const conversation = await deps.repo.get(saved.id);
  if (!conversation) return { ok: false, error: 'The conversation could not be saved.' };
  const match = matchTarget(conversation, target);
  if (!match.ok) return match;
  return anchorHighlight(deps, conversation, match, highlightType, comment, saved);
}

async function anchorHighlight(
  deps: ServiceDeps,
  conversation: Conversation,
  match: { message: { id: string }; passage?: string },
  type: HighlightType,
  comment: string | undefined,
  { complete, warnings }: { complete: boolean; warnings: string[] },
): Promise<HighlightFromPageResponse> {
  try {
    const { item, duplicate } = await deps.repo.highlight({
      conversationId: conversation.id,
      messageId: match.message.id,
      type,
      passage: match.passage,
      comment: comment?.trim() || undefined,
    });
    return { ok: true, item, duplicate, conversationId: conversation.id, complete, warnings };
  } catch (error) {
    return failure(error);
  }
}

/** The right-click menu path: asks the page which message or passage is meant. */
export async function highlightFromMenu(
  deps: ServiceDeps,
  tabId: number,
  highlightType: HighlightType,
  mode: 'selection' | 'clicked',
): Promise<HighlightFromPageResponse> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) return { ok: false, error: check.reason === 'reload' ? RELOAD_MESSAGE : NOT_A_CHAT };
  let response: TargetResponse;
  try {
    response = await deps.sendToTab<TargetResponse>(tabId, { type: 'ys:target', mode });
  } catch {
    return { ok: false, error: RELOAD_MESSAGE };
  }
  if (!response || typeof response !== 'object') return { ok: false, error: RELOAD_MESSAGE };
  if (!response.ok) return { ok: false, error: response.error || 'Select text inside one message first.' };
  const target = pageTargetSchema.safeParse(response.target);
  if (!target.success) return { ok: false, error: 'The selection could not be read.' };
  return highlightFromTarget(deps, tabId, highlightType, target.data);
}

export async function handleContentRequest(
  deps: ServiceDeps,
  tabId: number,
  request: ContentToWorker,
): Promise<HighlightFromPageResponse> {
  switch (request.type) {
    case 'ys:highlight-from-page':
      return highlightFromTarget(deps, tabId, request.highlightType, request.target, request.comment);
  }
}

// ---------------------------------------------------------------- extension page requests

function failure(error: unknown): { ok: false; error: string } {
  if (error instanceof ModelValidationError || error instanceof ValidationError) return { ok: false, error: error.message };
  return { ok: false, error: 'Something went wrong. Your browser may be out of storage space.' };
}

type Handled<R extends PageRequest> = Promise<ResponseMap[R['type']]>;

async function run<T>(fn: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (error) {
    return failure(error);
  }
}

/** Asks the page for an outline of its structure (no text), for pasting into a bug report. */
async function layoutReportFor(
  deps: ServiceDeps,
  tabId: number,
): Promise<{ ok: true; report: string } | { ok: false; error: string }> {
  const check = await checkTab(deps, tabId);
  if (!check.ok) return { ok: false, error: check.reason === 'reload' ? RELOAD_MESSAGE : 'This page is not supported.' };
  try {
    const res = await deps.sendToTab<LayoutResponse>(tabId, { type: 'ys:layout' });
    return res?.ok && typeof res.report === 'string'
      ? { ok: true, report: res.report.slice(0, 60_000) }
      : { ok: false, error: RELOAD_MESSAGE };
  } catch {
    return { ok: false, error: RELOAD_MESSAGE };
  }
}

/** Every request an extension page can make. All writes go through the Repository. */
export async function handlePageRequest<R extends PageRequest>(deps: ServiceDeps, request: R): Handled<R> {
  const { repo } = deps;
  const answer = async (): Promise<ResponseMap[keyof ResponseMap]> => {
    switch (request.type) {
      case 'tk:probe-tab':
        return probeTab(deps, request.tabId);
      case 'tk:save-tab':
        return saveTab(deps, request.tabId);
      case 'ys:clip-tab':
        return saveSelection(deps, request.tabId, undefined);
      case 'ys:layout-report':
        return layoutReportFor(deps, request.tabId);
      case 'ys:projects-list': {
        const [projects, counts] = await Promise.all([
          repo.listProjects({ includeArchived: request.includeArchived }),
          repo.projectCounts(),
        ]);
        return { ok: true, projects: projects.map((p) => ({ ...p, conversationCount: counts.get(p.id) ?? 0 })) };
      }
      case 'ys:project-create':
        return {
          ok: true,
          project: await repo.createProject({ name: request.name, description: request.description || undefined }),
        };
      case 'ys:project-rename':
        return { ok: true, project: await repo.updateProject(request.projectId, { name: request.name }) };
      case 'ys:project-archive':
        return { ok: true, project: await repo.setArchived(request.projectId, request.archived) };
      case 'ys:project-delete':
        await repo.deleteProject(request.projectId, { deleteItems: !request.keepKnowledge });
        return { ok: true };
      case 'ys:project-assign': {
        const assigned = await repo.assign(request.projectId, request.conversationIds);
        if (assigned === 0) return { ok: false, error: 'Save the conversation before adding it to a project.' };
        return { ok: true, assigned };
      }
      case 'ys:project-unassign':
        if (!(await repo.getProject(request.projectId))) return { ok: false, error: 'That project no longer exists.' };
        await repo.unassign(request.projectId, request.conversationIds);
        return { ok: true };
      case 'ys:conversation-state': {
        const [conversation, projectIds, items] = await Promise.all([
          repo.get(request.conversationId),
          repo.projectIdsFor(request.conversationId),
          repo.listItems({ conversationId: request.conversationId }),
        ]);
        const pictures = imageLinks(conversation?.messages ?? []).filter(isWebPicture);
        const kept = await Promise.all(pictures.map((url) => repo.getImage(request.conversationId, url)));
        return {
          ok: true,
          saved: !!conversation,
          projectIds,
          highlightCount: items.filter((i) => i.origin === 'highlight').length,
          itemCount: items.length,
          messageCount: conversation?.messages.length ?? 0,
          savedAt: conversation?.savedAt,
          missingPictures: kept.filter((picture) => !picture).length,
        };
      }
      case 'ys:highlight-create': {
        const { item, duplicate } = await repo.highlight({
          conversationId: request.conversationId,
          messageId: request.messageId,
          type: request.highlightType,
          passage: request.passage,
          comment: request.comment || undefined,
          projectId: request.projectId,
        });
        return { ok: true, item, duplicate };
      }
      case 'ys:items-list':
        return {
          ok: true,
          items: await repo.listItems({ conversationId: request.conversationId, includeSuperseded: request.includeSuperseded }),
        };
      case 'ys:item-update': {
        const { projectId, comment, ...rest } = request.patch;
        const patch: ItemPatch = { ...rest };
        if (comment !== undefined) patch.comment = comment || undefined;
        if (projectId !== undefined) patch.projectId = projectId ?? undefined;
        return { ok: true, item: await repo.updateItem(request.itemId, patch) };
      }
      case 'ys:item-delete':
        await repo.deleteItem(request.itemId);
        return { ok: true };
      case 'ys:decision-supersede':
        await repo.supersede(request.oldId, request.replacementId);
        return { ok: true };
      case 'ys:memory-get': {
        const project = await repo.getProject(request.projectId);
        if (!project) return { ok: false, error: 'That project no longer exists.' };
        return { ok: true, memory: project.memory ?? '', revisions: await repo.memoryRevisions(request.projectId) };
      }
      case 'ys:memory-set':
        return {
          ok: true,
          revision: await repo.setProjectMemory(request.projectId, request.content, 'user', request.note || undefined),
        };
    }
  };
  return (await run(answer)) as ResponseMap[R['type']];
}
