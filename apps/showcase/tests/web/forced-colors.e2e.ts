// Forced colours, checked by what paints. A computed-style check can't see the forced-colours
// backplate or `forced-color-adjust`, so each target is screenshotted, decoded in the page and its
// pixels classified against the system colours the page itself resolves.
//
// Chromium paints LCD-fringed text here, so there is no "no stray pixel" check: each expected
// colour needs a minimum share of the pixels, and every system colour far from all the expected
// ones stays under 1%. In Chromium's palettes Canvas equals HighlightText (white in light, black in
// dark), so a forced Canvas backplate is caught by the forbidden colours, not by missing ink.
import { expect, test, type Locator, type Page } from '@playwright/test';

const systemNames = [
	'Canvas',
	'CanvasText',
	'Highlight',
	'HighlightText',
	'GrayText',
	'ButtonText'
] as const;
type SystemName = (typeof systemNames)[number];
type Rgb = [number, number, number];

/** How close (RGB distance) a pixel must be to count as a colour. */
const near = 48;
/** The most any unexpected system colour may cover. */
const forbiddenShare = 0.01;

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The system colours as the target's theme root resolves them (they follow its color-scheme). Linux
 * has a see-through Highlight, so each is what it paints over Canvas.
 */
function systemColours(target: Locator): Promise<Record<SystemName, Rgb>> {
	return target.evaluate((node, names) => {
		const probe = document.createElement('span');
		probe.style.forcedColorAdjust = 'none';
		(node.closest('[data-knead-theme]') ?? document.body).append(probe);
		const colours: Record<string, number[]> = {};
		const read = (name: string) => {
			probe.style.color = name;
			return getComputedStyle(probe)
				.color.match(/[\d.]+/g)!
				.map(Number);
		};
		const canvas = read('Canvas');
		for (const name of names) {
			const [red, green, blue, alpha = 1] = read(name);
			colours[name] = [red, green, blue].map((part, i) => part * alpha + canvas[i] * (1 - alpha));
		}
		probe.remove();
		return colours as Record<SystemName, Rgb>;
	}, systemNames);
}

/** The target's painted pixels, as RGB triples, optionally inset to drop rounded corners. */
async function pixels(page: Page, target: Locator, inset = { x: 0, y: 0 }): Promise<Rgb[]> {
	await target.scrollIntoViewIfNeeded();
	await page.mouse.move(0, 0);
	const box = await target.boundingBox();
	if (!box) throw new Error('target has no box');
	const png = await page.screenshot({
		animations: 'disabled',
		clip: {
			x: box.x + inset.x,
			y: box.y + inset.y,
			width: box.width - 2 * inset.x,
			height: box.height - 2 * inset.y
		}
	});
	const flat = await page.evaluate(async (base64) => {
		const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
		const bitmap = await createImageBitmap(blob);
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext('2d')!;
		context.drawImage(bitmap, 0, 0);
		const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
		const rgb: number[] = [];
		for (let i = 0; i < data.length; i += 4) rgb.push(data[i], data[i + 1], data[i + 2]);
		return rgb;
	}, png.toString('base64'));
	const out: Rgb[] = [];
	for (let i = 0; i < flat.length; i += 3) out.push([flat[i], flat[i + 1], flat[i + 2]]);
	return out;
}

/**
 * Fails, naming the colour, when an expected colour covers less than its minimum share or a
 * system colour far from every expected one covers 1% or more.
 */
async function expectPaint(
	page: Page,
	name: string,
	target: Locator,
	expected: Partial<Record<SystemName, number>>,
	inset?: { x: number; y: number }
) {
	const system = await systemColours(target);
	const painted = await pixels(page, target, inset);
	const share = (colour: Rgb) =>
		painted.filter((pixel) => distance(pixel, colour) <= near).length / painted.length;
	const wanted = Object.keys(expected) as SystemName[];
	const problems: string[] = [];
	for (const colour of wanted) {
		const found = share(system[colour]);
		if (found < expected[colour]!)
			problems.push(
				`${colour} covers ${(found * 100).toFixed(1)}%, needs ${expected[colour]! * 100}%`
			);
	}
	for (const colour of systemNames) {
		if (wanted.some((other) => distance(system[colour], system[other]) <= near)) continue;
		const found = share(system[colour]);
		if (found >= forbiddenShare)
			problems.push(`${colour} covers ${(found * 100).toFixed(1)}%, should be absent`);
	}
	expect(problems, `${name}: ${problems.join('; ')}`).toEqual([]);
}

const schemes = ['light', 'dark'] as const;

test.skip(({ browserName }) => browserName === 'webkit', 'Safari has no forced colours');
/** Inset of a Button's visual that drops its rounded corners and border. */
const visualInset = { x: 14, y: 2 };

for (const scheme of schemes) {
	test.describe(`forced colours, ${scheme}`, () => {
		test.beforeEach(async ({ page }) => {
			await page.emulateMedia({ forcedColors: 'active', colorScheme: scheme });
		});

		test('a primary Button: rest, busy, disabled, and busy while disabled', async ({ page }) => {
			await page.goto('/consumer/controls');
			await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
			if (scheme === 'dark') await page.getByRole('button', { name: 'Toggle color mode' }).click();
			await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', scheme);

			const button = page.getByRole('button', { name: 'Restart service' });
			const visual = button.locator('.visual');
			const ring = button.locator('[data-knead="busy-ring"]');

			await expectPaint(page, 'rest', visual, { Highlight: 0.5, HighlightText: 0.03 }, visualInset);

			await button.evaluate((node: HTMLButtonElement) => (node.disabled = true));
			await expectPaint(page, 'disabled', visual, { Canvas: 0.5, GrayText: 0.03 }, visualInset);
			await button.evaluate((node: HTMLButtonElement) => (node.disabled = false));

			await button.click();
			await expect(button).toHaveAttribute('data-busy', 'true');
			// With the ring hidden, only the fill may paint: a label showing through under the ring
			// would add its ink, which the forbidden-colour check names.
			const ringVisibility = (visibility: string) =>
				ring.evaluate((node: HTMLElement, value) => (node.style.visibility = value), visibility);

			await expectPaint(page, 'busy ring', ring, { Highlight: 0.2, HighlightText: 0.05 });
			await ringVisibility('hidden');
			await expectPaint(page, 'busy', visual, { Highlight: 0.9 }, visualInset);
			await ringVisibility('');

			await button.evaluate((node: HTMLButtonElement) => (node.disabled = true));
			await expectPaint(page, 'busy and disabled ring', ring, { Canvas: 0.2, GrayText: 0.05 });
			await ringVisibility('hidden');
			await expectPaint(page, 'busy and disabled', visual, { Canvas: 0.9 }, visualInset);
			await ringVisibility('');
		});

		test("the home page's icon-only play button", async ({ page }) => {
			await page.goto('/');
			await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
			if (scheme === 'dark')
				await page.getByLabel('Color mode', { exact: true }).selectOption('dark');
			await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', scheme);
			const icon = page.locator('.knead-button[data-variant="primary"] .visual svg').first();
			await expectPaint(page, 'play icon', icon, { Highlight: 0.3, HighlightText: 0.05 });
		});

		test("TaskSteps' current number", async ({ page }) => {
			await page.goto('/consumer/agents');
			await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
			if (scheme === 'dark') await page.getByRole('button', { name: 'Toggle color mode' }).click();
			await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', scheme);
			const number = page.locator('[data-state="current"] .number').first();
			await expectPaint(page, 'current step', number, {
				Highlight: 0.2,
				Canvas: 0.1,
				CanvasText: 0.005
			});
		});
	});
}
