import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Layer rule from docs/FRONTEND.md: app → features → shared, features talk through index.ts.
const noUpwardImports = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }],
});

export default tseslint.config(
  { ignores: ['dist', 'src-tauri', 'public'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      globals: globals.browser,
      // Type-aware linting, needed by no-deprecated.
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-deprecated': 'error',
      // `const { a, ...rest } = x` drops a field on purpose
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      ...noUpwardImports(['@/features/*/*'], 'Import a feature through its index.ts.'),
    },
  },
  {
    files: ['src/shared/**', 'src/components/**', 'src/lib/**', 'src/stores/**'],
    rules: noUpwardImports(
      ['@/app/*', '@/features/*'],
      'shared code cannot import app or features.',
    ),
  },
  {
    files: ['src/features/**'],
    rules: noUpwardImports(
      ['@/app/*', '@/features/*/*'],
      'features cannot import app, and talk to other features only through index.ts.',
    ),
  },
  {
    // shadcn output is used as generated.
    files: ['src/components/ui/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
);
