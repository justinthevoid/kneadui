// Builds the plain-web site (vite.config.ts) as a development build: Svelte's dev mode and
// esm-env's DEV stay on, so the dev-only warnings the browser tests assert on still fire. It is
// a test bench and playground, never deployed. Run with `node web/build.ts`.
import { resolve } from 'node:path';
import { build } from 'vite';

process.env.NODE_ENV = 'development';

const configFile = resolve(import.meta.dirname, 'vite.config.ts');

await build({ configFile, mode: 'development' });
await build({ configFile, mode: 'development', build: { ssr: true } });
