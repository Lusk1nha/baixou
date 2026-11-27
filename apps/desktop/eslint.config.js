import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Layers (docs/FRONTEND.md): app composes; features → shared → domain; infrastructure implements the domain's
// port and only the app imports it. ESLint keeps only the last matching config's rule, so each block below lists
// everything that layer may not import.
const restrict = (...rules) => ({
  'no-restricted-imports': [
    'error',
    { patterns: rules.map(([group, message]) => ({ group, message })) },
  ],
});
const featureInternals = ['@/features/*/*'];
const viaIndex = [featureInternals, 'Import a feature through its index.ts.'];
const noApp = [['@/app', '@/app/*'], 'Only the app composes; nothing imports it.'];
const noInfrastructure = [
  ['@/infrastructure', '@/infrastructure/*'],
  'Adapters are wired in app/ only; use the Gateway port through shared/application.',
];
const framework = [
  'react',
  'react-dom',
  'react/*',
  '@tanstack/*',
  '@tauri-apps/*',
  'zod',
  'sonner',
  'lucide-react',
  'motion',
  'motion/*',
  'zustand',
  'zustand/*',
];
const pureDomain = [
  [
    ...framework,
    '@/app',
    '@/app/*',
    '@/features',
    '@/features/*',
    '@/infrastructure',
    '@/infrastructure/*',
    '@/shared/*',
    '@/components/*',
    '@/lib/*',
  ],
  'The domain is pure TypeScript: no framework, no I/O, no other layer (only @/domain).',
];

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
      ...restrict(viaIndex),
    },
  },
  {
    files: ['src/domain/**', 'src/features/*/domain/**'],
    rules: restrict(pureDomain),
  },
  {
    files: ['src/infrastructure/**'],
    rules: restrict([
      [
        '@/app',
        '@/app/*',
        '@/features',
        '@/features/*',
        '@/shared/*',
        'react',
        'react-dom',
        '@tanstack/*',
      ],
      'Adapters depend only on the domain they implement.',
    ]),
  },
  {
    files: ['src/shared/**', 'src/components/**', 'src/lib/**'],
    rules: restrict(noApp, noInfrastructure, [
      ['@/features', '@/features/*'],
      'shared code cannot import features.',
    ]),
  },
  {
    files: [
      'src/features/*/application/**',
      'src/features/*/index.ts',
      'src/features/*/strings.ts',
    ],
    rules: restrict(noApp, noInfrastructure, viaIndex),
  },
  {
    files: ['src/features/*/ui/**'],
    rules: restrict(noApp, noInfrastructure, viaIndex, [
      ['@/shared/application/use-gateway'],
      'UI calls its feature’s application/ hooks (use cases), never the gateway.',
    ]),
  },
  {
    // shadcn output is used as generated.
    files: ['src/components/ui/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
);
