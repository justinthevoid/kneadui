// A widget (the showcase, or the part card) as an MCP Apps resource. Each is one self-contained HTML file, served at
// ui://knead/<version>/<name>/sha256-<digest of its bytes>, worked out once from the bytes read
// at startup: new bytes always get a new address, so a host never shows an old widget under it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Widget {
	readonly name: string;
	/** `ui://knead/<version>/<name>/sha256-<hex digest>`. */
	readonly uri: string;
	readonly html: string;
}

/** The app's root folder: the parent of server/ in the source, the image's /app when bundled. */
export const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Where `vite build` writes the widget. */
export const widgetPath = path.join(appRoot, 'dist/widget/index.html');

/** Where `vite build --config part/vite.config.ts` writes the part card. */
export const partPath = path.join(appRoot, 'dist/part/index.html');
export const diagnosticPath = path.join(appRoot, 'dist/diagnostic/index.html');

/** The widget for these bytes; the same bytes always give the same address. */
export function widgetOf(name: string, version: string, bytes: Uint8Array): Widget {
	const digest = createHash('sha256').update(bytes).digest('hex');
	return {
		name,
		uri: `ui://knead/${version}/${name}/sha256-${digest}`,
		html: new TextDecoder('utf-8', { fatal: true }).decode(bytes)
	};
}

/** A built widget (the showcase by default), or `null` when it isn't there (not built yet). */
export function readWidget(version: string, file = widgetPath, name = 'showcase'): Widget | null {
	let bytes: Uint8Array;
	try {
		bytes = readFileSync(file);
	} catch {
		return null;
	}
	return widgetOf(name, version, bytes);
}

/** The showcase's version, from its package.json. */
export function readVersion(root = appRoot): string {
	const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
		version?: unknown;
	};
	if (typeof manifest.version !== 'string') throw new Error('package.json has no version.');
	return manifest.version;
}
