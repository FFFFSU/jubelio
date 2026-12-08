import { defineConfig } from 'vitest/config';

export default defineConfig({
  // All test files share one real test database and truncate it between tests.
  test: { fileParallelism: false },
});
