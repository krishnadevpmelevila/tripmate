import { defineConfig } from 'vitest/config';

/**
 * Integration tests: the real app against real PostgreSQL+PostGIS, Redis and S3-compatible
 * storage (docker compose up -d postgres redis storage). Requires TEST_DATABASE_URL.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/int/**/*.int-spec.ts'],
    setupFiles: ['./test/int/setup-env.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
