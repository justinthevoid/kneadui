// Serves the built widget, the part card, the adapter's probe frame and the stub host to a browser context
// through routes on a fake origin, so the browser tests start no server and take no port.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowserContext } from '@playwright/test';

export const origin = 'https://showcase.knead.test';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(app, 'dist');
const widgetSources = path.join(app, 'widget');
/** The part card's own sources and the name lookup it shares with the server. */
const partSources = [path.join(app, 'part'), path.join(app, 'server/parts.ts')];
const diagnosticSources = [
	path.join(app, 'diagnostic'),
	path.join(app, 'widget/HostReadout.svelte'),
	path.join(app, 'widget/host-measurements.ts')
];
/** The probe's own sources, the adapter it exercises and the core it bundles. */
const probeSources = [
	path.join(app, 'tests/probe'),
	path.resolve(app, '../../packages/host/src'),
	path.resolve(app, '../../packages/core/src/lib')
];
const files: Record<string, string> = {
	'/widget/index.html': path.join(dist, 'widget/index.html'),
	'/part/index.html': path.join(dist, 'part/index.html'),
	'/diagnostic/index.html': path.join(dist, 'diagnostic/index.html'),
	'/probe/index.html': path.join(dist, 'probe/index.html'),
	'/harness/index.html': path.join(dist, 'harness/index.html')
};

/** The newest modification time of a file, or of any file under a folder. */
function newest(folder: string): number {
	if (statSync(folder).isFile()) return statSync(folder).mtimeMs;
	return Math.max(
		0,
		...readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((name) => {
			const stat = statSync(path.join(folder, name));
			return stat.isFile() ? stat.mtimeMs : 0;
		})
	);
}

export async function serveBuilt(context: BrowserContext) {
	for (const file of Object.values(files)) {
		if (!existsSync(file))
			throw new Error(`${path.relative(dist, file)} isn't built; run bun run build first.`);
	}
	// Building here could race other workspaces packaging core during the root test, so a stale
	// bundle fails instead.
	if (newest(widgetSources) > statSync(files['/widget/index.html']).mtimeMs)
		throw new Error('the widget bundle is older than its sources; run bun run build');
	if (Math.max(...partSources.map(newest)) > statSync(files['/part/index.html']).mtimeMs)
		throw new Error('the part bundle is older than its sources; run bun run build');
	if (
		Math.max(...diagnosticSources.map(newest)) > statSync(files['/diagnostic/index.html']).mtimeMs
	)
		throw new Error('the diagnostic bundle is older than its sources; run bun run build');
	if (Math.max(...probeSources.map(newest)) > statSync(files['/probe/index.html']).mtimeMs)
		throw new Error('the probe bundle is older than its sources; run bun run build');
	await context.route(`${origin}/**`, async (route) => {
		const file = files[new URL(route.request().url()).pathname];
		if (!file) return route.fulfill({ status: 404, body: 'Not here.' });
		await route.fulfill({
			status: 200,
			contentType: 'text/html; charset=utf-8',
			// The host serves the frames under the empty CSP the widget's resource declares.
			headers:
				file !== files['/harness/index.html']
					? {
							'content-security-policy':
								"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:"
						}
					: {},
			body: readFileSync(file)
		});
	});
	// Anything outside the fake origin is a fetch the bundle shouldn't make.
	const outside: string[] = [];
	await context.route(
		(url) => !url.href.startsWith(origin),
		(route) => {
			outside.push(route.request().url());
			return route.abort();
		}
	);
	return { outside };
}
