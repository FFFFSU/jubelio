import eslint from '@eslint/js';
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const webFiles = ['apps/web/**/*.{js,jsx,mjs,ts,tsx}'];

export default tseslint.config(
  { ignores: ['**/node_modules', '**/.next', '**/next-env.d.ts'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  ...nextVitals.map((config) => ({ ...config, files: webFiles })),
  { files: webFiles, settings: { next: { rootDir: 'apps/web' }, react: { version: '19' } } },
  prettier,
);
