import { defineConfig } from 'vitest/config';

// Runs people.export.ts, which is a script: vitest is only what reads its TypeScript.
export default defineConfig({ test: { include: ['scripts/render/people.export.ts'] } });
