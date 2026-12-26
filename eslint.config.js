import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['.agents/**', '**/.output/**', '**/.wxt/**', '**/node_modules/**', '**/test-results/**', '**/playwright-report/**', '**/dist/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Playwright fixtures call a parameter named `use`, which is not a React hook.
    files: ['**/e2e/**'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
  {
    // Command-line tools print their results; the canary also runs code inside the extension's worker.
    files: ['apps/extension/scripts/**'],
    languageOptions: { globals: { chrome: 'readonly' } },
    rules: { 'no-console': 'off' },
  },
);
