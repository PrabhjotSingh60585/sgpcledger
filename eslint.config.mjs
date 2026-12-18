import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    files: ['**/*.cjs', '**/*.js', '**/*.mjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    ignores: [
      'next-env.d.ts',
      '.next/**',
      'Api_Realtime.com/**',
      'android/**',
      'assets/**',
      'build/**',
      'coupi-pg/**',
      'coverage/**',
      'dist/**',
      'extracted_budget_2026_27/**',
      'node_modules/**',
      'out/**',
      'packages/**',
      'sgpcledger/**',
      'sgpcledger_flutter/**',
    ],
  },
];

export default eslintConfig;
