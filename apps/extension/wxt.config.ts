import { resolve } from 'node:path';
import { licenseAssets } from '../../docs/licenses/assets.mjs';
import { offlineExcalidraw } from '@yapshelf/workspace/vite';
import { defineConfig } from 'wxt';

// Every permission and host match is explained in PERMISSIONS.md. Keep the two in step.
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  hooks: {
    'build:publicAssets'(wxt, files) {
      files.push(...licenseAssets(resolve(wxt.config.root, '../..')));
    },
  },
  manifest: ({ browser }) => ({
    name: 'YapShelf: a second brain from your AI chats',
    short_name: 'YapShelf',
    description:
      'A second brain from your AI chats. Save ChatGPT, Claude, Gemini and more on your computer, see how they connect and find them again.',
    ...(browser === 'firefox' ? {} : { minimum_chrome_version: '120' }),
    // unlimitedStorage keeps the browser from clearing the library when the disk runs low.
    permissions: ['contextMenus', 'storage', 'unlimitedStorage'],
    // Optional access for image exports and manual ChatGPT image retries.
    optional_host_permissions: ['https://images.openai.com/*', 'https://chatgpt.com/*', 'https://claude.ai/*'],
    action: {
      default_title: 'YapShelf',
    },
    commands: {
      'save-conversation': {
        suggested_key: { default: 'Alt+Shift+S', mac: 'Command+Shift+Y' },
        description: 'Save the open conversation',
      },
      // No default key, so it never clashes with a site's own shortcuts. People who want
      // one can set it in chrome://extensions/shortcuts.
      'highlight-selection': {
        description: 'Save the selected passage as a highlight',
      },
    },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'",
    },
  }),
  vite: () => ({
    plugins: [offlineExcalidraw()],
    build: { target: 'chrome120' },
  }),
});
