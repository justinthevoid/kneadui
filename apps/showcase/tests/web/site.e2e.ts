// The plain-web site itself (web/serve.ts over the development build in dist/web): every lab URL
// answers and hydrates, a trailing slash serves the same page, the query reaches the server
// render, the built gallery is at /gallery/, unknown paths are plain 404s, static files carry
// their type, and each page links only the CSS its own modules import.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

const paths = [
	'/consumer/actions',
	'/consumer/operation-evidence',
	'/consumer/workbench-reuse',
	'/consumer/settings-template',
	'/consumer/code-block',
	'/consumer/metadata-list',
	'/consumer/toolbar',
	'/',
	'/cards',
	'/consumer',
	'/consumer/agents',
	'/consumer/choices',
	'/consumer/controls',
	'/consumer/dashboard',
	'/consumer/dialog',
	'/consumer/drawer',
	'/consumer/forms',
	'/consumer/settings',
	'/consumer/file-input',
	'/consumer/host',
	'/consumer/media',
	'/consumer/media-comparison',
	'/consumer/menu',
	'/consumer/motion',
	'/consumer/navigation',
	'/consumer/no-theme',
	'/consumer/number',
	'/consumer/toast',
	'/consumer/trend-card',
	'/consumer/live-activity',
	'/consumer/number-input',
	'/consumer/parts',
	'/consumer/popover',
	'/consumer/review-desk',
	'/consumer/review-desk-window',
	'/consumer/home',
	'/consumer/home-lead',
	'/consumer/inline-card',
	'/consumer/scroll-area',
	'/consumer/tooltip',
	'/consumer/widget-board',
	'/consumer/seek',
	'/consumer/slider',
	'/consumer/table'
];

/** Every page marks itself ready once it has hydrated. */
const ready = (page: Page) => page.locator('[data-ready], [data-lab-ready]').first();

/** Console messages that mention hydration, and uncaught errors. */
function watch(page: Page) {
	const problems: string[] = [];
	page.on('console', (message) => {
		if (/hydrat/i.test(message.text())) problems.push(message.text());
	});
	onPageError(page, (message) => problems.push(message));
	return problems;
}

/** The stylesheets a page's server-rendered HTML links, with their text. */
async function stylesheets(request: APIRequestContext, path: string) {
	const html = await (await request.get(path)).text();
	const hrefs = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(
		([, href]) => href
	);
	return Promise.all(hrefs.map(async (href) => (await request.get(href)).text()));
}

for (const path of paths) {
	test(`${path} is rendered on the server, then hydrated`, async ({ page, request }) => {
		const html = await request.get(path);
		expect(html.status()).toBe(200);
		expect(html.headers()['content-type']).toBe('text/html; charset=utf-8');
		const body = await html.text();
		expect(body).toMatch(/<div id="knead-web" style="display: contents"><!--\[-->/);
		expect(body).toMatch(/<h1[ >]/);

		const problems = watch(page);
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await expect
			.poll(() =>
				ready(page).evaluate((node) => {
					const { ready, labReady } = (node as HTMLElement).dataset;
					return ready ?? labReady;
				})
			)
			.toBe('true');
		expect(problems).toEqual([]);
	});
}

test('a trailing slash serves the same page', async ({ page, request }) => {
	const [plain, slashed] = await Promise.all([
		request.get('/consumer/controls'),
		request.get('/consumer/controls/')
	]);
	expect(slashed.status()).toBe(200);
	const title = (html: string) => html.match(/<title>(.*?)<\/title>/)?.[1];
	expect(title(await slashed.text())).toBe(title(await plain.text()));

	await page.goto('/consumer/controls/');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Controls, fields and overlays.'
	);
});

test('the query reaches the server render, and hydration agrees with it', async ({
	page,
	request
}) => {
	const html = await (await request.get('/consumer/host?host=claude-fullscreen')).text();
	expect(html).toMatch(/data-field="host"[^>]*>claude-fullscreen</);

	const problems = watch(page);
	await page.goto('/consumer/host?host=claude-fullscreen');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(page.locator('[data-field="host"]')).toHaveText('claude-fullscreen');
	expect(problems).toEqual([]);
});

test('/consumer/no-theme links no theme CSS, and a themed page does', async ({ page, request }) => {
	const theme = '@layer knead.theme {';
	const bare = await stylesheets(request, '/consumer/no-theme');
	expect(bare.length).toBeGreaterThan(0);
	expect(bare.filter((css) => css.includes(theme))).toEqual([]);
	const themed = await stylesheets(request, '/consumer/controls');
	expect(themed.filter((css) => css.includes(theme))).toHaveLength(1);

	await page.goto('/consumer/no-theme');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const bg = await page
		.locator('[data-knead-theme]')
		.first()
		.evaluate((node) => getComputedStyle(node).getPropertyValue('--knead-surface-desk'));
	expect(bg).toBe('');
});

test('the built gallery is at /gallery/, on the plain web', async ({ page, request }) => {
	const redirect = await request.get('/gallery', { maxRedirects: 0 });
	expect(redirect.status()).toBe(308);
	expect(redirect.headers()['location']).toBe('/gallery/');

	await page.goto('/gallery/');
	await expect(page.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
});

test('an unknown path is a plain-text 404', async ({ request }) => {
	for (const path of [
		'/nope',
		'/consumer/nope',
		'/index.html',
		'/INDEX.HTML',
		'/index.html.',
		'/.vite/manifest.json'
	]) {
		const response = await request.get(path);
		expect(response.status(), path).toBe(404);
		expect(response.headers()['content-type'], path).toBe('text/plain; charset=utf-8');
	}
});

test('static files are served with their content type', async ({ request }) => {
	const favicon = await request.get('/favicon.svg');
	expect(favicon.status()).toBe(200);
	expect(favicon.headers()['content-type']).toBe('image/svg+xml');
	expect(await favicon.text()).toContain('<svg');

	const html = await (await request.get('/consumer/seek')).text();
	const script = html.match(/<script type="module" crossorigin src="([^"]+)">/)?.[1];
	const style = html.match(/<link rel="stylesheet" href="([^"]+)">/)?.[1];
	expect(script).toMatch(/^\/assets\/.+\.js$/);
	expect(style).toMatch(/^\/assets\/.+\.css$/);
	const js = await request.get(script!);
	expect(js.status()).toBe(200);
	expect(js.headers()['content-type']).toBe('text/javascript; charset=utf-8');
	const css = await request.get(style!);
	expect(css.status()).toBe(200);
	expect(css.headers()['content-type']).toBe('text/css; charset=utf-8');
});
