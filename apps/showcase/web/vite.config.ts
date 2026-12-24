// Builds the plain-web site, the lab's pages at their URLs: a client build (dist/web/client, with
// a manifest serve.ts reads for each page's CSS) and a server-render build (dist/web/server).
// No SvelteKit. build.ts runs both as a development build, so dev-only warnings still fire.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const here = import.meta.dirname;

export default defineConfig(({ isSsrBuild }) => ({
	root: here,
	base: '/',
	publicDir: 'public',
	logLevel: 'warn',
	plugins: [
		svelte({
			// Runes for the site's own components; libraries keep their own mode.
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		})
	],
	// The interaction pages are core's playground and reach its source; /consumer pages import
	// the built @kneadui packages only.
	resolve: { alias: { $core: resolve(here, '../../../packages/core/src/lib') } },
	ssr: { noExternal: true },
	// Unminified, so tokens keep the values the tests read (240ms stays 240ms, #ffffff stays #ffffff).
	build: isSsrBuild
		? {
				outDir: resolve(here, '../dist/web/server'),
				emptyOutDir: true,
				minify: false,
				cssMinify: false,
				reportCompressedSize: false,
				rolldownOptions: { input: resolve(here, 'server.ts') }
			}
		: {
				outDir: resolve(here, '../dist/web/client'),
				emptyOutDir: true,
				minify: false,
				cssMinify: false,
				manifest: true,
				reportCompressedSize: false,
				rolldownOptions: { input: resolve(here, 'index.html') }
			}
}));
