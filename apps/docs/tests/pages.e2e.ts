// Every page of the built site: it loads without an error, its live example works by keyboard,
// axe finds nothing in light or dark, and nothing runs off a phone's side.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { exampleOn, keyboard } from './keyboard.ts';

const site = fileURLToPath(new URL('../dist/site', import.meta.url));
const slugs = readdirSync(site, { recursive: true })
	.map((file) => String(file).replaceAll('\\', '/'))
	.filter((file) => /(^|\/)index\.html$/.test(file))
	.map((file) => file.replace(/\/?index\.html$/, ''))
	.sort();
const hasExample = (slug: string) => /^(parts|templates)\//.test(slug);

function watch(page: Page) {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	return errors;
}
const mode = (page: Page, theme: 'light' | 'dark') =>
	page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
const open = async (page: Page, slug: string) => {
	const response = await page.goto(slug ? `/${slug}/` : '/');
	expect(response?.status()).toBe(200);
	await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
};
/** Entrances are over, so axe reads the resting colours. */
const resting = (page: Page) =>
	expect
		.poll(() =>
			page.evaluate(
				() =>
					document
						.getAnimations()
						.filter((one) => one.effect?.getComputedTiming().iterations !== Infinity).length
			)
		)
		.toBe(0);

test('the site has the pages this suite expects', () => {
	expect(slugs.filter(hasExample)).toEqual(Object.keys(keyboard).sort());
});

for (const slug of slugs) {
	test(`${slug || 'home page'}`, async ({ page }) => {
		const errors = watch(page);
		await page.setViewportSize({ width: 1280, height: 900 });
		for (const theme of ['light', 'dark'] as const) {
			await mode(page, theme);
			await open(page, slug);
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
			await resting(page);
			// Starlight's own search button says "Search Ctrl K" and is named "Search".
			const { violations } = await new AxeBuilder({ page })
				.exclude('button[data-open-modal]')
				.analyze();
			expect(
				violations.map(({ id, nodes }) => ({
					id,
					at: nodes.slice(0, 4).map((node) => node.html.slice(0, 200))
				})),
				theme
			).toEqual([]);
		}
		if (hasExample(slug)) await keyboard[slug](await exampleOn(page));

		await page.setViewportSize({ width: 390, height: 844 });
		await open(page, slug);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
			'the page is wider than a phone'
		).toBeLessThanOrEqual(0);
		expect(errors).toEqual([]);
	});
}

test("Starlight's reset stays out of the examples and off the parts", async ({ page }) => {
	await open(page, 'parts/button');
	const probe = (html: string, inside: string) =>
		page
			.locator(inside)
			.first()
			.evaluate((parent, markup) => {
				const host = document.createElement('div');
				host.innerHTML = markup;
				parent.append(host);
				const { marginTop, fontSize } = getComputedStyle(host.firstElementChild!);
				host.remove();
				return { marginTop, fontSize };
			}, html);
	// An element nobody styles keeps the browser's own margin in an example, and loses it outside.
	expect((await probe('<p>Text</p>', '.knead-example astro-island')).marginTop).not.toBe('0px');
	expect((await probe('<p>Text</p>', '.sl-markdown-content')).marginTop).toBe('0px');
	const font = await page
		.locator('.knead-example [data-knead="button"]')
		.first()
		.evaluate((element) => {
			const probe = document.createElement('span');
			probe.style.fontSize = 'var(--knead-type-meta-size)';
			element.append(probe);
			const sizes = [getComputedStyle(element).fontSize, getComputedStyle(probe).fontSize];
			probe.remove();
			return sizes;
		});
	expect(font[0]).toBe(font[1]);
});

test('an example opens and closes on a phone', async ({ page }) => {
	const errors = watch(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, 'parts/drawer');
	await keyboard['parts/drawer'](await exampleOn(page));
	expect(errors).toEqual([]);
});
