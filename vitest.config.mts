import { defineConfig } from 'vitest/config';

// Testes unitários de módulos puros (sem Angular). Rodar com `npm test`.
export default defineConfig({
  test: { include: ['src/**/*.spec.ts'], environment: 'node' },
});
