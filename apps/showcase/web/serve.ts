// Serves the plain-web site on 127.0.0.1: each request's page rendered on the server, then
// hydrated in the browser, as the lab's dev server did. Static files come from the client build,
// /gallery/ is the built showcase widget, anything else is a page or a 404. Plain Node:
//
//   node web/serve.ts [--port <port>] [--dist <folder>] [--dev]
//
// --port defaults to KNEAD_WEB_PORT, then 5197. --dist is the build (default dist/web), which
// `bun run build:web` writes. --dev runs Vite in middleware mode instead, for working on the
// pages; it links no CSS from the server, so pages with JavaScript off look unstyled there.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

interface Rendered {
	readonly status: number;
	readonly head: string;
	readonly body: string;
	readonly css: string[];
}
type Render = (url: URL, cssOf?: (key: string) => string[]) => Promise<Rendered | null>;
interface ManifestChunk {
	readonly file: string;
	readonly css?: string[];
	readonly imports?: string[];
}

const here = import.meta.dirname;
const { values } = parseArgs({
	options: {
		port: { type: 'string' },
		dist: { type: 'string' },
		dev: { type: 'boolean', default: false }
	}
});

const port = Number(values.port ?? process.env.KNEAD_WEB_PORT ?? '5197');
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
	console.error('serve.ts: the port must be a valid unprivileged local port.');
	process.exit(1);
}
const dist = values.dist ? resolve(values.dist) : resolve(here, '../dist/web');
const client = join(dist, 'client');
/** The built showcase widget, beside the site's build (dist/widget). */
const gallery = resolve(dist, '../widget/index.html');

const types: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.gif': 'image/gif',
	'.ico': 'image/x-icon',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.txt': 'text/plain; charset=utf-8'
};

function text(res: ServerResponse, status: number, body: string) {
	res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
	res.end(body);
}

/** The page's HTML: the template with the head (and its stylesheets) and body put in. */
function fill(template: string, page: Rendered): string {
	const links = page.css.map((href) => `<link rel="stylesheet" href="${href}">`).join('');
	return template
		.replace('<!--knead-head-->', () => links + page.head)
		.replace('<!--knead-body-->', () => page.body);
}

/** A file under the client build for this path, or undefined. The template isn't one. */
function staticFile(pathname: string): string | undefined {
	let decoded: string;
	try {
		decoded = decodeURIComponent(pathname);
	} catch {
		return undefined;
	}
	if (decoded.split('/').some((part) => part.startsWith('.'))) return undefined;
	const file = resolve(client, `.${decoded}`);
	if (!file.startsWith(client + sep)) return undefined;
	if (!existsSync(file) || !statSync(file).isFile()) return undefined;
	// Windows names ignore case and trailing dots (/INDEX.HTML, /index.html.), so compare the
	// file's real name with the template's.
	const real = realpathSync.native(file).toLowerCase();
	return real === realpathSync.native(join(client, 'index.html')).toLowerCase() ? undefined : file;
}

function sendFile(req: IncomingMessage, res: ServerResponse, file: string) {
	const body = readFileSync(file);
	res.writeHead(200, {
		'content-type': types[extname(file)] ?? 'application/octet-stream',
		'content-length': body.byteLength,
		'cache-control': 'no-store'
	});
	res.end(req.method === 'HEAD' ? undefined : body);
}

/** Handles what isn't a page: /gallery/, then (built site only) static files. */
function other(req: IncomingMessage, res: ServerResponse, url: URL, statics: boolean): boolean {
	if (url.pathname === '/gallery') {
		res.writeHead(308, { location: `/gallery/${url.search}` });
		res.end();
		return true;
	}
	if (url.pathname === '/gallery/') {
		if (existsSync(gallery)) sendFile(req, res, gallery);
		else text(res, 404, 'The gallery is not built; run bun run build:frames.');
		return true;
	}
	const file = statics ? staticFile(url.pathname) : undefined;
	if (file) {
		sendFile(req, res, file);
		return true;
	}
	return false;
}

function page(
	req: IncomingMessage,
	res: ServerResponse,
	template: string,
	rendered: Rendered | null
) {
	if (!rendered) return text(res, 404, 'Not found.');
	const html = fill(template, rendered);
	res.writeHead(rendered.status, {
		'content-type': 'text/html; charset=utf-8',
		'cache-control': 'no-store'
	});
	res.end(req.method === 'HEAD' ? undefined : html);
}

const urlOf = (req: IncomingMessage) =>
	new URL(req.url ?? '/', `http://${req.headers.host ?? `127.0.0.1:${port}`}`);

async function built() {
	const templatePath = join(client, 'index.html');
	const manifestPath = join(client, '.vite/manifest.json');
	const serverPath = join(dist, 'server/server.js');
	const missing = [templatePath, manifestPath, serverPath].filter((file) => !existsSync(file));
	if (missing.length > 0) {
		console.error(`serve.ts: the site isn't built in ${dist}; run bun run build:web first.`);
		process.exit(1);
	}
	const template = readFileSync(templatePath, 'utf8');
	const manifest: Record<string, ManifestChunk> = JSON.parse(readFileSync(manifestPath, 'utf8'));
	const { render } = (await import(pathToFileURL(serverPath).href)) as { render: Render };

	// The entry's own CSS, and that of its static imports, is already in the built template.
	const entryKey = Object.keys(manifest).find((key) => key.endsWith('index.html'));
	const inTemplate = new Set<string>();
	if (entryKey) collect(entryKey, inTemplate, []);

	/** The CSS a chunk and its static imports bring, dependencies first. */
	function collect(key: string, seen: Set<string>, css: string[]): string[] {
		const chunk = manifest[key];
		if (!chunk || seen.has(key)) return css;
		seen.add(key);
		for (const imported of chunk.imports ?? []) collect(imported, seen, css);
		for (const file of chunk.css ?? []) if (!css.includes(`/${file}`)) css.push(`/${file}`);
		return css;
	}
	const cssOf = (key: string) => collect(key, new Set(inTemplate), []);

	return createServer((req, res) => {
		const url = urlOf(req);
		if (req.method !== 'GET' && req.method !== 'HEAD') return text(res, 405, 'GET only.');
		if (other(req, res, url, true)) return;
		render(url, cssOf).then(
			(rendered) => page(req, res, template, rendered),
			(error: unknown) => {
				console.error(error);
				text(res, 500, 'The page failed to render.');
			}
		);
	});
}

async function dev() {
	const { createServer: createVite } = await import('vite');
	// Vite's HMR socket shares this server, so it listens on 127.0.0.1 only, not its own port.
	const server = createServer((req, res) => {
		vite.middlewares(req, res, async () => {
			const url = urlOf(req);
			if (other(req, res, url, false)) return;
			try {
				const template = await vite.transformIndexHtml(
					url.pathname + url.search,
					readFileSync(join(here, 'index.html'), 'utf8')
				);
				const { render } = (await vite.ssrLoadModule('/server.ts')) as { render: Render };
				page(req, res, template, await render(url));
			} catch (error) {
				if (error instanceof Error) vite.ssrFixStacktrace(error);
				console.error(error);
				text(res, 500, 'The page failed to render.');
			}
		});
	});
	const vite = await createVite({
		configFile: join(here, 'vite.config.ts'),
		server: { middlewareMode: true, ws: { server } },
		appType: 'custom'
	});
	server.on('close', () => void vite.close());
	return server;
}

const server = values.dev ? await dev() : await built();
server.listen(port, '127.0.0.1', () => {
	console.log(`Knead plain-web site${values.dev ? ' (dev)' : ''}: http://127.0.0.1:${port}/`);
});
server.on('error', (error) => {
	console.error(`serve.ts: ${error.message}`);
	process.exit(1);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.on(signal, () => {
		server.close();
		server.closeAllConnections();
		process.exit(0);
	});
}
