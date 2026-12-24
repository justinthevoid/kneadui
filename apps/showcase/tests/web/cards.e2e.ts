import { test, expect, type Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { hydrated } from './part-harness';

const tones = ['neutral', 'info', 'success', 'warning', 'danger', 'stale'];
const hues = ['Clay', 'Rose', 'Teal', 'Violet', 'Moss'];
const card = (scope: Locator, name: string) => scope.getByRole('region', { name, exact: true });
const hueColor = (scope: Locator, title: string, project: string) =>
	card(scope, title)
		.getByRole('img', { name: project, exact: true })
		.evaluate((node) => getComputedStyle(node).backgroundColor);

test('cards show every tone, hue and elevation in light and dark without relying on color', async ({
	page
}) => {
	await page.goto('/cards');
	await hydrated(page);
	for (const [mode, name] of [
		['light', 'Light'],
		['dark', 'Dark']
	]) {
		const panel = page.locator(`[data-mode-panel=${mode}]`);
		await expect(panel.locator('xpath=..')).toHaveAttribute('data-mode', mode);
		await expect(panel.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
		await expect(
			panel.getByRole('heading', { level: 3, name: `${name} · tones`, exact: true })
		).toBeVisible();
		for (const tone of tones)
			await expect(panel.locator(`[data-knead=card][data-tone=${tone}]`).first()).toBeVisible();
		// The project is named in words: the dot's accessible name and visible text.
		for (const project of hues) {
			const hueCard = panel.locator('[data-knead=card]').filter({
				has: page.getByRole('img', { name: project, exact: true })
			});
			// Clay also marks the composed card and the four tint cards.
			await expect(hueCard).toHaveCount(project === 'Clay' ? 6 : 1);
			await expect(hueCard.first()).toContainText(project);
		}

		// Each card is a named region with the requested heading level; tone meaning is in words.
		await expect(
			panel.getByRole('heading', { level: 4, name: `Disk space (${mode})` })
		).toBeVisible();
		await expect(card(panel, `Disk space (${mode})`)).toContainText('Warning');
		await expect(card(panel, `Website (${mode})`)).toContainText('Problem');
		const stale = card(panel, `Weather (${mode})`);
		await expect(stale).toContainText('Out of date');
		await expect(stale).toContainText('Last updated 9:41 AM');
		await expect(stale).toHaveCSS('border-inline-start-style', 'dashed');
		await expect(stale).toHaveCSS('border-inline-start-width', '5px');
		// The rail is a tone feature: a neutral card's start edge is its plain 1px border.
		const neutral = panel.locator('[data-knead=card][data-tone=neutral]').first();
		await expect(neutral).toHaveCSS('border-inline-start-width', '1px');
		await expect(neutral).toHaveCSS('border-inline-start-style', 'solid');
		// Nothing clips the card's content or traps fixed-position children.
		await expect(stale).toHaveCSS('overflow', 'visible');
		expect(
			await stale.evaluate((node) =>
				[...node.querySelectorAll('*')].every((el) => getComputedStyle(el).filter === 'none')
			)
		).toBe(true);
		// A supplied badge replaces the default tone label.
		const composed = card(panel, `Website status (${mode})`);
		await expect(composed).toContainText('Down for 6 minutes');
		await expect(composed).not.toContainText('Problem');
		await expect(composed.getByRole('button', { name: 'Snooze', exact: true })).toBeVisible();

		// Elevation steps differ visibly: each layer, flat (resting) included, has its own shadow.
		const shadow = (level: string) =>
			card(panel, `Elevation: ${level} (${mode})`).evaluate(
				(node) => getComputedStyle(node).boxShadow
			);
		const flat = await shadow('flat');
		const raised = await shadow('raised');
		expect(flat).not.toBe('none');
		expect(raised).not.toBe('none');
		expect(raised).not.toBe(flat);
		expect(await shadow('floating')).not.toBe(raised);
	}
	// Light and dark tints actually differ.
	const tint = (mode: string) =>
		card(page.locator(`[data-mode-panel=${mode}]`), `Website (${mode})`)
			.locator('[data-part=header]')
			.evaluate((node) => getComputedStyle(node).backgroundColor);
	expect(await tint('light')).not.toBe(await tint('dark'));
});

test('tint puts the tone in the header by default, on the whole card, or nowhere', async ({
	page
}) => {
	await page.goto('/cards');
	await hydrated(page);
	const style = (scope: Locator, part?: string) =>
		(part ? scope.locator(part) : scope).evaluate((node) => {
			const css = getComputedStyle(node);
			return {
				background: css.backgroundColor,
				borderTop: css.borderTopColor,
				borderStart: css.borderLeftColor,
				borderBottom: css.borderBottomWidth,
				color: css.color
			};
		});
	for (const mode of ['light', 'dark']) {
		const panel = page.locator(`[data-mode-panel=${mode}]`);
		// Cards without the prop keep today's behaviour: a tinted header with a divider.
		const plainDefault = card(panel, `Website (${mode})`);
		await expect(plainDefault).toHaveAttribute('data-tint', 'header');
		const header = card(panel, `Tint: header, danger (${mode})`);
		const whole = card(panel, `Tint: card, danger (${mode})`);
		const none = card(panel, `Tint: none, info (${mode})`);
		const headerPart = await style(header, '[data-part=header]');
		const headerCard = await style(header);
		expect(headerPart.background).not.toBe(headerCard.background);
		expect(headerPart.borderBottom).toBe('1px');
		expect(await style(plainDefault, '[data-part=header]')).toEqual(headerPart);

		// tint="card": the card itself takes the header's tint; the header has no band of its own.
		const wholeCard = await style(whole);
		const wholeHeader = await style(whole, '[data-part=header]');
		expect(wholeCard.background).toBe(headerPart.background);
		expect(wholeHeader.background).toBe('rgba(0, 0, 0, 0)');
		expect(wholeHeader.borderBottom).toBe('0px');
		// The edge stays in the tone's colour.
		expect(wholeCard.borderStart).toBe(headerCard.borderStart);

		// tint="none": a plain card; the edge and the words carry the tone.
		const noneCard = await style(none);
		const noneHeader = await style(none, '[data-part=header]');
		expect(noneCard.background).toBe(headerCard.background);
		expect(noneHeader.background).toBe('rgba(0, 0, 0, 0)');
		expect(noneHeader.borderBottom).toBe('0px');
		await expect(none).toContainText('Your call');
		await expect(none).toHaveCSS('border-inline-start-width', '5px');
		// The project name and meta are muted rather than in the tone's colour.
		const muted = await panel.evaluate((node) =>
			getComputedStyle(node).getPropertyValue('--knead-text-muted').trim()
		);
		const mutedRgb = await page.evaluate((value) => {
			const probe = document.createElement('span');
			probe.style.color = value;
			document.body.append(probe);
			const rgb = getComputedStyle(probe).color;
			probe.remove();
			return rgb;
		}, muted);
		expect((await style(none, '.hue-label')).color).toBe(mutedRgb);
		expect((await style(none, '.meta')).color).toBe(mutedRgb);
		expect((await style(whole, '.hue-label')).color).toBe(mutedRgb);
		expect((await style(header, '.hue-label')).color).not.toBe(mutedRgb);
	}
});

test('hue overrides on an outer provider reach a nested dark provider', async ({ page }) => {
	await page.goto('/cards');
	await hydrated(page);
	const outer = page.locator('[data-inherit-panel=outer]');
	const nested = page.locator('[data-inherit-panel=nested]');
	await expect(nested.locator('xpath=..')).toHaveAttribute('data-mode', 'dark');

	// A single-colour override of a starter hue inherits unchanged.
	expect(await hueColor(outer, 'Outer Violet', 'Violet')).toBe('rgb(58, 127, 183)');
	expect(await hueColor(nested, 'Nested Violet', 'Violet')).toBe('rgb(58, 127, 183)');
	// A { light, dark } entry applies the colour for each provider's own mode.
	expect(await hueColor(outer, 'Outer Garden', 'Garden')).toBe('rgb(122, 106, 31)');
	expect(await hueColor(nested, 'Nested Garden', 'Garden')).toBe('rgb(217, 196, 106)');
	// Without an override, the dark starter default applies.
	expect(await hueColor(nested, 'Nested Moss', 'Moss')).toBe('rgb(155, 210, 127)');

	// Plain page CSS on :root reaches cards inside every provider.
	await page.addStyleTag({ content: ':root { --knead-hue-moss: rgb(1, 2, 3); }' });
	expect(await hueColor(nested, 'Nested Moss', 'Moss')).toBe('rgb(1, 2, 3)');
	expect(await hueColor(page.locator('[data-mode-panel=dark]'), 'Hue: moss (dark)', 'Moss')).toBe(
		'rgb(1, 2, 3)'
	);
});

test('cards page is axe clean in both modes, reflows, and stays usable with reduced motion', async ({
	page
}, info) => {
	test.slow();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/cards');
	await hydrated(page);
	await expect(page.locator('[data-mode-panel=light]').locator('xpath=..')).toHaveAttribute(
		'data-motion',
		'reduced'
	);
	for (const brand of ['linen', 'iris']) {
		if (brand === 'iris') await page.getByRole('button', { name: /^Change brand/ }).click();
		await expect(page.locator('[data-mode-panel=light]').locator('xpath=..')).toHaveAttribute(
			'data-brand',
			brand
		);
		for (const width of [375, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
				true
			);
			// The whole page, which holds both the light and dark panels.
			const results = await new AxeBuilder({ page }).analyze();
			expect(results.violations, `${brand} ${width}`).toEqual([]);
			await page.screenshot({
				path: info.outputPath(`cards-${brand}-${width}.png`),
				fullPage: true
			});
		}
	}
});
