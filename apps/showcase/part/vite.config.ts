// Builds the part card into one HTML file with everything inlined (dist/part/index.html), like the
// showcase widget; the server reads it at startup and serves it at its own ui:// address.
// scripts/check-bundle.mjs dist/part then fails the build over 5 MiB or on any outside reference.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = import.meta.dirname;

export default defineConfig({
	root: here,
	base: './',
	logLevel: 'warn',
	plugins: [
		svelte({
			// Runes for the card's own components; libraries keep their own mode.
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		}),
		viteSingleFile({ removeViteModuleLoader: true })
	],
	build: {
		outDir: resolve(here, '../dist/part'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		reportCompressedSize: false
	}
});
