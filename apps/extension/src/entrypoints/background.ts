import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { Repository } from '@yapshelf/core/db';
import { pageRequestSchema, type SaveTabResponse } from '../core/protocol';
import { handlePageRequest, saveSelection, saveTab, type ServiceDeps } from '../core/service';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';

const MENU_ID = 'threadkeep-save-selection';

export default defineBackground(() => {
  const deps: ServiceDeps = {
    repo: new Repository(),
    sendToTab: (tabId, message) => browser.tabs.sendMessage(tabId, message) as Promise<never>,
    tabUrl: async (tabId) => (await browser.tabs.get(tabId)).url,
    now: () => Date.now(),
    randomId: () => crypto.randomUUID(),
  };

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: MENU_ID,
        title: 'Save selection to Threadkeep',
        contexts: ['selection'],
        documentUrlPatterns: SUPPORTED_MATCHES,
      });
    });
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== MENU_ID || tab?.id === undefined) return;
    void saveSelection(deps, tab.id, info.selectionText).then((r) => flashBadge(tab.id!, r));
  });

  browser.commands.onCommand.addListener((command, tab) => {
    if (command !== 'save-conversation') return;
    void (async () => {
      const tabId = tab?.id ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id;
      if (tabId === undefined) return;
      flashBadge(tabId, await saveTab(deps, tabId));
    })();
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Only the extension's own pages (the popup, or the library in a tab) may ask the
    // worker to do anything. A content script's sender URL is the web page it runs in,
    // so it never passes this check: content scripts only answer requests.
    const fromExtensionPage = sender.id === browser.runtime.id && sender.url?.startsWith(browser.runtime.getURL('/'));
    if (!fromExtensionPage) return false;
    const parsed = pageRequestSchema.safeParse(message);
    if (!parsed.success) return false;
    handlePageRequest(deps, parsed.data).then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Something went wrong.' }),
    );
    return true;
  });
});

function flashBadge(tabId: number, result: SaveTabResponse): void {
  const text = result.ok ? '✓' : '!';
  const color = result.ok ? '#1a7f4b' : '#b42318';
  const title = result.ok ? `Saved: ${result.title}` : result.error;
  void browser.action.setBadgeBackgroundColor({ tabId, color });
  void browser.action.setBadgeText({ tabId, text });
  void browser.action.setTitle({ tabId, title: `Threadkeep: ${title}` });
  setTimeout(() => {
    void browser.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    void browser.action.setTitle({ tabId, title: 'Threadkeep' }).catch(() => {});
  }, 4000);
}
