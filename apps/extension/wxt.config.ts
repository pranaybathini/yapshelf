import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Threadkeep: save and search your AI chats',
    short_name: 'Threadkeep',
    description:
      'Save, search and export your ChatGPT and Claude conversations. Everything stays in your browser.',
    minimum_chrome_version: '120',
    permissions: ['contextMenus'],
    action: {
      default_title: 'Threadkeep',
    },
    commands: {
      'save-conversation': {
        suggested_key: { default: 'Alt+Shift+S' },
        description: 'Save the open conversation',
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
