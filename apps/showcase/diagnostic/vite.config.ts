import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = import.meta.dirname;
const coreVersion = JSON.parse(
	readFileSync(resolve(here, '../../../packages/core/package.json'), 'utf8')
).version;
const revision = process.env.KNEAD_REVISION;
export default defineConfig({
	root: here,
	base: './',
	logLevel: 'warn',
	define: {
		__KNEAD_BUILD_ID__: JSON.stringify({
			coreVersion,
			revision: revision && /^[a-f0-9]{40}$/.test(revision) ? revision : null
		})
	},
	plugins: [
		svelte({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		}),
		viteSingleFile({ removeViteModuleLoader: true })
	],
	build: {
		outDir: resolve(here, '../dist/diagnostic'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		reportCompressedSize: false
	}
});
