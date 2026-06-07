/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';

// AI-assisted (Copilot): Vitest config for the server-side unit tests.
// Uses the Node test environment so Node built-ins are available.
// Separate tsconfig.test.json extends the build tsconfig with rootDir:"."
// so both src/ and test/ can be included without the rootDir conflict.
export default defineConfig({
  test: {
    environment: 'node',
    globals: false, // tests use explicit vitest imports (describe/it/expect)
    include: ['test/**/*.test.ts'],
    typecheck: {
      tsconfig: './tsconfig.test.json',
    },
  },
});
