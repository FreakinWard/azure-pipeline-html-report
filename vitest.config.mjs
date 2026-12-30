import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true, // test files use describe, test and the rest without importing them
    include: ['.pipelines/**/*.test.mjs', 'test/**/*.test.mjs'],
    reporters: ['default', 'junit'],
    outputFile: { junit: 'junit.xml' }, // the build publishes this file
    testTimeout: 30_000, // some tests run semantic-release, which is slow on build agents
  },
});
