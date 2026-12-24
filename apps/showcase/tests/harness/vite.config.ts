// Builds the stub host page (dist/harness/index.html) for the browser tests, one file like the
// widget, so the tests serve both through page routes with no server or port.
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = import.meta.dirname;

export default defineConfig({
	root: here,
	base: './',
	logLevel: 'warn',
	plugins: [viteSingleFile({ removeViteModuleLoader: true })],
	build: {
		outDir: resolve(here, '../../dist/harness'),
		emptyOutDir: true,
		reportCompressedSize: false
	}
});
