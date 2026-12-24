// Builds the showcase widget into one HTML file with everything inlined (dist/widget/index.html),
// which the server reads at startup: no fonts, scripts or styles are fetched at run time.
// scripts/check-bundle.mjs then fails the build over 5 MiB or on any outside reference.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = import.meta.dirname;
const coreVersion = JSON.parse(
	readFileSync(resolve(here, '../../packages/core/package.json'), 'utf8')
).version;
const revision = process.env.KNEAD_REVISION;
const buildId = {
	coreVersion,
	revision: revision && /^[a-f0-9]{40}$/.test(revision) ? revision : null
};

export default defineConfig({
	root: resolve(here, 'widget'),
	base: './',
	logLevel: 'warn',
	define: { __KNEAD_BUILD_ID__: JSON.stringify(buildId) },
	plugins: [
		svelte({
			// Runes for the showcase's own components; libraries keep their own mode.
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		}),
		viteSingleFile({ removeViteModuleLoader: true })
	],
	build: {
		outDir: resolve(here, 'dist/widget'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		reportCompressedSize: false
	}
});
