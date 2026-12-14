import { defineConfig } from 'wxt';

// Every permission and host match is explained in PERMISSIONS.md. Keep the two in step.
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'YapShelf: save and organize your AI chats',
    short_name: 'YapShelf',
    description:
      'Save, search, highlight and organize your ChatGPT and Claude conversations into projects. Everything stays in your browser.',
    minimum_chrome_version: '120',
    permissions: ['contextMenus', 'storage'],
    // Asked for only when someone exports a chat with its images (Export with images).
    optional_host_permissions: ['https://images.openai.com/*', 'https://chatgpt.com/*', 'https://claude.ai/*'],
    action: {
      default_title: 'YapShelf',
    },
    commands: {
      'save-conversation': {
        suggested_key: { default: 'Alt+Shift+S' },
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
  },
  vite: () => ({
    build: { target: 'chrome120' },
  }),
});
