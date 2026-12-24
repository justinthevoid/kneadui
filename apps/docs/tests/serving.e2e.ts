// How Cloudflare serves the site, in its local runtime: headers, addresses, the 404 page, search.
import { expect, test } from '@playwright/test';
import { docsPublic } from '../../../scripts/knead-docs-pages.mjs';

const once = { maxRedirects: 0 };

test('pages and files have their headers', async ({ request }) => {
	const page = await request.get('/templates/dashboard/', once);
	expect(page.status()).toBe(200);
	expect(page.headers()).toMatchObject({
		'content-type': 'text/html; charset=utf-8',
		'cache-control': 'no-cache',
		'x-content-type-options': 'nosniff',
		'referrer-policy': 'no-referrer'
	});
	const [css] = (await page.text()).match(/\/_astro\/[^"]+\.css/) ?? [];
	const asset = await request.get(css!, once);
	expect(asset.status()).toBe(200);
	// One value: the rule for every page must not be joined to it.
	expect(asset.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
	expect(asset.headers()['x-content-type-options']).toBe('nosniff');
	const version = await request.get('/version.json', once);
	expect(version.headers()['cache-control']).toBe('no-cache');
	for (const answer of [page, asset, version])
		expect(answer.headers()['x-robots-tag']).toBe(docsPublic ? undefined : 'noindex');
});

test('a folder ends in a slash, and an unknown address gets the 404 page', async ({ request }) => {
	const folder = await request.get('/templates/dashboard', once);
	expect(folder.status()).toBe(307);
	expect(folder.headers().location).toBe('/templates/dashboard/');
	for (const path of [
		'/nothing-here',
		'/parts/nothing-here/',
		'/_headers',
		'/%2e%2e/package.json'
	]) {
		const missing = await request.get(path, once);
		expect(missing.status(), path).toBe(404);
		expect(await missing.text(), path).toContain('<title>404 | Knead UI');
	}
	expect((await request.post('/', once)).status()).toBe(405);
});

test('search finds a part', async ({ page }) => {
	await page.goto('/');
	await page.locator('button[data-open-modal]').click();
	await page.getByRole('searchbox').or(page.locator('dialog input')).first().fill('trend card');
	await expect(page.locator('dialog a[href*="/parts/trend-card/"]').first()).toBeVisible();
});
