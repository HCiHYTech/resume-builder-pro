import { defineConfig } from 'vitest/config';

export default defineConfig({
  // tsconfig has jsx: "preserve" for Next; tests need it compiled.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
