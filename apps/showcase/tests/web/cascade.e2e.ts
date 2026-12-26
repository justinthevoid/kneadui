// The declared layers (AD-16, AD-17): structure, then the theme, then the host colour mapping,
// then the parts, with the app's unlayered styles last.
import { expect, test, type Page } from '@playwright/test';

const player = (page: Page) => page.locator('[data-knead="player-queue"]').first();
const provider = (page: Page) => page.locator('[data-knead-theme]').first();

async function gotoApp(page: Page) {
	await page.goto('/');
	await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
}

/** A token's value on the theme root, as the cascade resolved it. */
const token = (page: Page, name: string) =>
	provider(page).evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), name);

/** The depth a surface shows: its shadow and radius. */
const depth = (page: Page) =>
	player(page).evaluate((node) => {
		const style = getComputedStyle(node);
		return { shadow: style.boxShadow, radius: style.borderRadius };
	});

test('the ChatGPT preview maps host colours and keeps the house depth', async ({ page }) => {
	await gotoApp(page);
	const standalone = {
		depth: await depth(page),
		raised: await token(page, '--knead-elevation-raised'),
		floating: await token(page, '--knead-elevation-floating'),
		radius: await token(page, '--knead-radius-page'),
		surface: await player(page).evaluate((node) => getComputedStyle(node).backgroundColor)
	};
	expect(standalone.depth.shadow).not.toBe('none');

	await page.getByRole('button', { name: 'ChatGPT preview', exact: true }).click();
	await expect(provider(page)).toHaveAttribute('data-host', 'chatgpt');

	// Host colours apply: the host mapping's neutral fallbacks replace the house surfaces. The
	// white page is the raised surface; the player, on the resting surface, and the desk step down
	// from it in grey. The derived surfaces are color-mix()es, which the browser serialises in
	// sRGB's color() form.
	await expect(player(page)).toHaveCSS(
		'background-color',
		/^(rgb\(250, 250, 250\)|color\(srgb 0\.98 0\.98 0\.98\))$/
	);
	expect(standalone.surface).not.toBe('rgb(250, 250, 250)');
	const painted = (name: string) =>
		provider(page).evaluate((node, name) => {
			const probe = document.createElement('div');
			probe.style.backgroundColor = `var(${name})`;
			node.append(probe);
			const color = getComputedStyle(probe).backgroundColor;
			probe.remove();
			return color;
		}, name);
	expect(await painted('--knead-surface-raised')).toBe('rgb(255, 255, 255)');
	expect(await painted('--knead-surface-desk')).toMatch(
		/^(rgb\(236, 236, 236\)|color\(srgb 0\.925 0\.925 0\.925\))$/
	);

	// The raised surface keeps the standalone shadow and radius.
	expect(await depth(page)).toEqual(standalone.depth);
	expect(await token(page, '--knead-elevation-raised')).toBe(standalone.raised);
	expect(await token(page, '--knead-elevation-floating')).toBe(standalone.floating);
	expect(await token(page, '--knead-radius-page')).toBe(standalone.radius);
});

test("an app's unlayered rule beats a part's rule of higher specificity", async ({ page }) => {
	await gotoApp(page);
	await expect(player(page)).not.toHaveCSS('border-radius', '3px');
	// One attribute selector (0,1,0) against the part's scoped class rule (0,2,0).
	await page.addStyleTag({ content: '[data-knead="player-queue"] { border-radius: 3px; }' });
	await expect(player(page)).toHaveCSS('border-radius', '3px');
});

test('reduced motion beats an expressive character (structure over theme)', async ({ page }) => {
	await gotoApp(page);
	await page.getByLabel('Motion character', { exact: true }).selectOption('expressive');
	await expect(provider(page)).toHaveAttribute('data-character', 'expressive');
	expect((await token(page, '--knead-duration-medium')).trim()).toBe('280ms');

	// Reduced: every duration is the 120ms fade (DESIGN.md), whatever the character.
	await page.getByLabel('Motion preference', { exact: true }).selectOption('reduced');
	await expect(provider(page)).toHaveAttribute('data-motion', 'reduced');
	expect((await token(page, '--knead-duration-medium')).trim()).toBe('120ms');
	expect((await token(page, '--knead-duration-slow')).trim()).toBe('120ms');
	expect((await token(page, '--knead-press-scale')).trim()).toBe('1');
});

test('a provider following the system reduced-motion query beats an expressive character', async ({
	page
}) => {
	await gotoApp(page);
	await page.getByLabel('Motion character', { exact: true }).selectOption('expressive');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(provider(page)).toHaveAttribute('data-character', 'expressive');
	expect((await token(page, '--knead-duration-medium')).trim()).toBe('120ms');
});

test("structure's own prefers-reduced-motion rule turns a root that sets no data-motion to fades", async ({
	page
}) => {
	await gotoApp(page);
	// A bare Knead root, not a ThemeProvider: only the @media rule in structure.css can restrict it.
	// The child's inline transition and animation are normal declarations, which only an
	// !important structure rule beats.
	await page.evaluate(() => {
		const root = document.createElement('div');
		root.setAttribute('data-knead-theme', '');
		root.setAttribute('data-character', 'expressive');
		root.id = 'bare-root';
		root.innerHTML =
			'<div id="bare-child" style="transition: transform 1s linear; animation: bare-spin 1s infinite; scroll-behavior: smooth"></div>';
		document.body.append(root);
	});
	const bare = page.locator('#bare-root');
	const read = () =>
		bare.evaluate((node) => {
			const child = getComputedStyle(node.firstElementChild!);
			return {
				duration: getComputedStyle(node).getPropertyValue('--knead-duration-medium').trim(),
				pressScale: getComputedStyle(node).getPropertyValue('--knead-press-scale').trim(),
				transition: child.transitionProperty,
				transitionDuration: child.transitionDuration,
				animation: child.animationName,
				scroll: child.scrollBehavior
			};
		});
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(bare).not.toHaveAttribute('data-motion');
	expect(await read()).toEqual({
		duration: '280ms',
		pressScale: expect.not.stringMatching(/^1$/),
		transition: 'transform',
		transitionDuration: '1s',
		animation: 'bare-spin',
		scroll: 'smooth'
	});
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(await read()).toEqual({
		duration: '120ms',
		pressScale: '1',
		// The movement goes; only a 120ms fade is left.
		transition: 'opacity',
		transitionDuration: '0.12s',
		animation: 'none',
		scroll: 'auto'
	});
});

test('a provider with no theme loaded warns once in development, and a themed page does not', async ({
	page
}) => {
	const warnings: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'warning' && message.text().includes('Knead theme'))
			warnings.push(message.text());
	});
	await page.goto('/consumer/no-theme');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	expect(warnings).toHaveLength(1);
	expect(warnings[0]).toContain('@kneadui/theme-knead/theme.css');

	warnings.length = 0;
	await page.goto('/consumer/controls');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	expect(warnings).toEqual([]);
});
