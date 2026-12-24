// Builds the adapter's test frame (dist/probe/index.html) into one file, like the widget, so the
// browser tests serve it through page routes. Run by `bun run build` (build:probe), not at test
// time: the showcase's test:e2e re-packages host and core before Playwright runs. The Svelte plugin
// compiles host's and core's rune modules, which their packages ship as source.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = import.meta.dirname;

export default defineConfig({
	root: here,
	base: './',
	logLevel: 'warn',
	plugins: [svelte(), viteSingleFile({ removeViteModuleLoader: true })],
	build: {
		outDir: resolve(here, '../../dist/probe'),
		emptyOutDir: true,
		reportCompressedSize: false
	}
});
