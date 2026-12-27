import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      'apps/android-native/**',
      'apps/web/dev-dist/**',
      '**/.next/**',
      '**/*.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // These run in the browser as they are, without a build
    files: ['website/*.js'],
    languageOptions: {
      globals: Object.fromEntries(
        ['Image', 'Response', 'URL', 'caches', 'document', 'fetch', 'self'].map((name) => [name, 'readonly'])
      ),
    },
  }
);
