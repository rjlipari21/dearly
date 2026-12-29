import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['__tests__/**/*.test.ts'],
  },
  resolve: {
    alias: {
      'react-native': new URL('./__tests__/mocks/react-native.ts', import.meta.url).pathname,
    },
  },
});
