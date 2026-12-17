import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { Repository } from '@yapshelf/core/db';
import { HIGHLIGHT_TYPES, KNOWLEDGE_LABELS, type HighlightType } from '@yapshelf/core/model';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import { parseRequest, type HighlightFromPageResponse, type SaveTabResponse } from '../core/protocol';
import { handleContentRequest, handlePageRequest, highlightFromMenu, saveSelection, saveTab, type ServiceDeps } from '../core/service';

const MENU_CLIP = 'yapshelf-save-selection';
const MENU_HIGHLIGHT_SELECTION = 'yapshelf-highlight-selection';
const MENU_HIGHLIGHT_MESSAGE = 'yapshelf-highlight-message';

/** `<parent>:<type>` menu ids for the highlight sub-menus. */
function highlightMenuId(parent: string, type: HighlightType): string {
  return `${parent}:${type}`;
}

function parseHighlightMenuId(id: string | number): { mode: 'selection' | 'clicked'; type: HighlightType } | null {
  const [parent, type] = String(id).split(':');
  if (!type || !(HIGHLIGHT_TYPES as readonly string[]).includes(type)) return null;
  if (parent === MENU_HIGHLIGHT_SELECTION) return { mode: 'selection', type: type as HighlightType };
  if (parent === MENU_HIGHLIGHT_MESSAGE) return { mode: 'clicked', type: type as HighlightType };
  return null;
}

export default defineBackground(() => {
  const deps: ServiceDeps = {
    repo: new Repository(),
    autoFile: async()=> (await browser.storage.local.get('ys.autoFile'))['ys.autoFile']===true,
    sendToTab: (tabId, message) => browser.tabs.sendMessage(tabId, message) as Promise<never>,
    tabUrl: async (tabId) => (await browser.tabs.get(tabId)).url,
    now: () => Date.now(),
    randomId: () => crypto.randomUUID(),
  };

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      const on = { documentUrlPatterns: SUPPORTED_MATCHES };
      browser.contextMenus.create({ id: MENU_CLIP, title: 'Save selection to YapShelf as a clip', contexts: ['selection'], ...on });
      browser.contextMenus.create({ id: MENU_HIGHLIGHT_SELECTION, title: 'Save to YapShelf as', contexts: ['selection'], ...on });
      // "page" is a right-click with no selection: the message under the pointer is meant.
      browser.contextMenus.create({ id: MENU_HIGHLIGHT_MESSAGE, title: 'Save this message to YapShelf as', contexts: ['page'], ...on });
      for (const parentId of [MENU_HIGHLIGHT_SELECTION, MENU_HIGHLIGHT_MESSAGE]) {
        for (const type of HIGHLIGHT_TYPES) {
          browser.contextMenus.create({ id: highlightMenuId(parentId, type), parentId, title: KNOWLEDGE_LABELS[type], contexts: ['selection', 'page'], ...on });
        }
      }
    });
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    const tabId = tab?.id;
    if (tabId === undefined) return;
    if (info.menuItemId === MENU_CLIP) {
      void saveSelection(deps, tabId, info.selectionText).then((r) => flashBadge(tabId, r));
      return;
    }
    const highlight = parseHighlightMenuId(info.menuItemId);
    if (highlight) {
      void highlightFromMenu(deps, tabId, highlight.type, highlight.mode).then((r) => flashHighlight(tabId, highlight.type, r));
    }
  });

  browser.commands.onCommand.addListener((command, tab) => {
    void (async () => {
      const tabId = tab?.id ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id;
      if (tabId === undefined) return;
      if (command === 'save-conversation') flashBadge(tabId, await saveTab(deps, tabId));
      // The page shows its own panel; there is nothing to report if no chat page is open.
      if (command === 'highlight-selection') await browser.tabs.sendMessage(tabId, { type: 'ys:show-highlighter' }).catch(() => {});
    })();
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Extension pages (popup, library) may use every request. A content script may only
    // save a highlight from its own tab; see classifySender for how each is recognised.
    const parsed = parseRequest(message, sender, browser.runtime.id, browser.runtime.getURL('/'));
    if (!parsed) return false;
    if (parsed.kind === 'launcher') {
      const request = parsed.request;
      const result = request.type === 'ys:prompt-menu'
        ? deps.repo.listPrompts().then(rows => rows.map(({id, title, body, tags, favoritedAt, lastUsedAt}) =>
          ({id, title, body, tags, favoritedAt, lastUsedAt})))
        : deps.repo.markPromptUsed(request.id);
      result.then(sendResponse, () => sendResponse(null));
      return true;
    }
    const work =
      parsed.kind === 'extension-page' ? handlePageRequest(deps, parsed.request) : handleContentRequest(deps, parsed.tabId, parsed.request);
    work.then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Something went wrong.' }),
    );
    return true;
  });
});

function flashHighlight(tabId: number, type: HighlightType, result: HighlightFromPageResponse): void {
  if (!result.ok) return showBadge(tabId, 'error', result.error);
  const what = `${KNOWLEDGE_LABELS[type]} highlight`;
  const title = result.duplicate ? `${what} was already saved` : `${what} saved`;
  showBadge(tabId, result.complete ? 'ok' : 'warn', result.complete ? title : `${title}. ${result.warnings[0] ?? ''}`);
}

function flashBadge(tabId: number, result: SaveTabResponse): void {
  if (!result.ok) return showBadge(tabId, 'error', result.error);
  if(result.review)return showBadge(tabId,'warn','Review changes in Library → Recovery. The original is unchanged.');
  if(result.imageNote)return showBadge(tabId,'warn',result.imageNote);
  const title = `Saved: ${result.title}`;
  showBadge(tabId, result.complete ? 'ok' : 'warn', result.complete ? title : `${title}. ${result.warnings[0] ?? ''}`);
}

const BADGE = {
  ok: { text: '✓', color: '#2b5e50' },
  warn: { text: '!', color: '#946200' },
  error: { text: '!', color: '#b42318' },
} as const;

function showBadge(tabId: number, kind: keyof typeof BADGE, title: string): void {
  void browser.action.setBadgeBackgroundColor({ tabId, color: BADGE[kind].color });
  void browser.action.setBadgeText({ tabId, text: BADGE[kind].text });
  void browser.action.setTitle({ tabId, title: `YapShelf: ${title.trim()}` });
  setTimeout(() => {
    void browser.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    void browser.action.setTitle({ tabId, title: 'YapShelf' }).catch(() => {});
  }, 4000);
}
