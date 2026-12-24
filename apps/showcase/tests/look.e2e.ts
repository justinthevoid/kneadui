// The house look in the stub hosts: the Look tab's cards sit on a lit,
// grained desk. Checked in the pixels (each layer's patch near its surface token, grain present,
// higher layers lighter, the desk brighter at the top left), in the tokens (shadows, rims, grain
// and the desk light equal a no-host root's of the same mode; old names equal the new ones), and
// in time (nothing animates, two captures apart are identical). It also saves the evidence
// screenshots for review.
import { expect, test, type Frame, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { origin, serveBuilt } from './serve.ts';
import { fullPreviewViewport, fullPreviewQuery } from './full-preview-frame.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

const evidence = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	'../evidence/house-look'
);

// The pixels are read in CSS pixels, and Playwright's Safari draws two for each.
test.use({ deviceScaleFactor: 1 });

let outside: string[] = [];
let pageErrors: string[] = [];

test.beforeEach(async ({ context, page }) => {
	({ outside } = await serveBuilt(context));
	pageErrors = [];
	onPageError(page, (message) => pageErrors.push(message));
});

test.afterEach(() => {
	expect(outside, 'the bundle fetched nothing from outside').toEqual([]);
	expect(pageErrors).toEqual([]);
});

type Mode = 'light' | 'dark';
type Rect = { x: number; y: number; width: number; height: number };
type Patch = { mean: [number, number, number]; spread: number };

const layers = ['resting', 'raised', 'floating'] as const;

const widgetOf = (page: Page) =>
	page.frames().find((frame) => frame.url().endsWith('/widget/index.html'))!;

async function openLook(page: Page, query: string): Promise<Frame> {
	await page.goto(`${origin}/harness/index.html?${query}`);
	await page.evaluate(() => window.harness.initialized);
	const frame = page.frameLocator('#frame');
	await expect(frame.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
	await frame.getByRole('tab', { name: 'Look' }).click();
	await expect(frame.locator('[data-look-reading]').first()).toContainText('Surface');
	// Off the tab, so nothing shows a hover.
	await page.mouse.move(0, 0);
	return widgetOf(page);
}

async function setMode(page: Page, widget: Frame, mode: Mode) {
	await page.evaluate((theme) => window.harness.update({ theme }), mode);
	await expect
		.poll(() =>
			widget.evaluate(() => document.querySelector('[data-knead-theme]')!.getAttribute('data-mode'))
		)
		.toBe(mode);
}

/**
 * Where to sample, in the frame's own pixels, and the colour each place should show: the three
 * cards' empty samples (their computed surfaces), the desk at the bottom right (where no light
 * reaches) and the desk at the top left (in the root's padding, under the light).
 */
function places(widget: Frame) {
	return widget.evaluate(() => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		const rgb = (color: string) => {
			context.clearRect(0, 0, 1, 1);
			context.fillStyle = '#000000';
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
			return [r, g, b] as [number, number, number];
		};
		const inset = (rect: DOMRect, by: number) => ({
			x: rect.x + by,
			y: rect.y + by,
			width: rect.width - 2 * by,
			height: rect.height - 2 * by
		});
		const provider = document.querySelector<HTMLElement>('[data-knead-theme]')!;
		const { clientWidth: w, clientHeight: h } = document.documentElement;
		const cards = Object.fromEntries(
			['resting', 'raised', 'floating'].map((layer) => {
				const card = document.querySelector<HTMLElement>(`[data-look-layer="${layer}"]`)!;
				const sample = card.querySelector('[data-look-sample]')!.getBoundingClientRect();
				const box = card.getBoundingClientRect();
				// The sheen's 50% line runs from the top right corner to the bottom left one, so the
				// surface shows its own colour there: at the sample's middle height, on that line.
				const y = sample.y + sample.height / 2;
				const x = box.right - ((y - box.top) * box.width) / box.height;
				return [
					layer,
					{
						rect: inset(sample, 4),
						color: rgb(getComputedStyle(card).backgroundColor),
						topLeft: { x: box.left + 20, y: box.top + 3, width: 40, height: 6 },
						bottomRight: { x: box.right - 60, y: box.bottom - 10, width: 40, height: 6 },
						diagonal: { x: x - 4, y: y - 4, width: 8, height: 8 }
					}
				];
			})
		);
		return {
			size: { width: w, height: h },
			cards,
			desk: {
				rect: { x: w - 216, y: h - 14, width: 200, height: 12 },
				color: rgb(getComputedStyle(provider).backgroundColor)
			},
			deskTopLeft: { x: 2, y: 2, width: 12, height: 12 }
		};
	});
}

/**
 * Each rectangle's mean colour and the spread of its pixels' noise (of their channel mean, from
 * neighbour differences), from a PNG decoded in the harness page, which has no CSP.
 */
function measure(page: Page, png: Buffer, rects: Rect[]): Promise<Patch[]> {
	return page.evaluate(
		async ({ data, rects }) => {
			const image = new Image();
			image.src = `data:image/png;base64,${data}`;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = image.width;
			canvas.height = image.height;
			const context = canvas.getContext('2d', { willReadFrequently: true })!;
			context.drawImage(image, 0, 0);
			return rects.map((rect) => {
				const pixels = context.getImageData(
					Math.round(rect.x),
					Math.round(rect.y),
					Math.round(rect.width),
					Math.round(rect.height)
				).data;
				const count = pixels.length / 4;
				const sum = [0, 0, 0];
				const levels: number[] = [];
				for (let i = 0; i < pixels.length; i += 4) {
					for (let c = 0; c < 3; c++) sum[c] += pixels[i + c];
					levels.push((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3);
				}
				// The grain is pixel-scale noise; the light and the sheen are smooth. So the spread is
				// read from neighbouring pixels' differences (for noise, its standard deviation), which a
				// smooth gradient across the patch doesn't raise.
				const width = Math.round(rect.width);
				let squares = 0;
				let pairs = 0;
				for (let i = 0; i < count; i++) {
					if ((i + 1) % width === 0) continue;
					squares += (levels[i] - levels[i + 1]) ** 2;
					pairs++;
				}
				const spread = Math.sqrt(squares / (2 * Math.max(1, pairs)));
				return { mean: sum.map((s) => s / count) as [number, number, number], spread };
			});
		},
		{ data: png.toString('base64'), rects }
	);
}

const level = (patch: Patch) => (patch.mean[0] + patch.mean[1] + patch.mean[2]) / 3;

function expectNear(patch: Patch, color: [number, number, number], what: string) {
	for (let c = 0; c < 3; c++)
		expect(
			Math.abs(patch.mean[c] - color[c]),
			`${what}: channel ${c} ${patch.mean[c].toFixed(1)} against ${color[c]}`
		).toBeLessThanOrEqual(12);
}

async function expectLitDesk(page: Page, widget: Frame, what: string) {
	const at = await places(widget);
	const png = await page.locator('#frame').screenshot();
	const [resting, raised, floating, desk, topLeft, ...sheen] = await measure(page, png, [
		...layers.map((layer) => at.cards[layer].rect),
		at.desk.rect,
		at.deskTopLeft,
		...layers.flatMap((layer) => [
			at.cards[layer].topLeft,
			at.cards[layer].bottomRight,
			at.cards[layer].diagonal
		])
	]);
	const cards = { resting, raised, floating };
	for (const layer of layers) expectNear(cards[layer], at.cards[layer].color, `${what} ${layer}`);
	expectNear(desk, at.desk.color, `${what} desk`);
	// Grain: every layer shows it, the desk most.
	for (const [name, patch] of Object.entries({ ...cards, desk }))
		expect(patch.spread, `${what} ${name} has grain`).toBeGreaterThan(0.2);
	expect(
		desk.spread,
		`${what}: the desk's grain is stronger than the floating card's`
	).toBeGreaterThan(floating.spread * 1.5);
	// Higher reads lighter (raised and floating may both be white, so within a level).
	expect(level(desk), `${what}: desk under resting`).toBeLessThan(level(resting));
	expect(level(resting), `${what}: resting under raised`).toBeLessThan(level(raised));
	expect(level(raised), `${what}: raised no lighter than floating`).toBeLessThanOrEqual(
		level(floating) + 1
	);
	// The light falls from the top left.
	expect(level(topLeft), `${what}: the top left is lit`).toBeGreaterThan(level(desk));
	// And across each card: its sheen is a touch lighter at the top left than the bottom right,
	// sensed rather than seen, and the card keeps its own colour on the sheen's middle line.
	layers.forEach((layer, i) => {
		const [cardTopLeft, cardBottomRight, diagonal] = sheen.slice(i * 3, i * 3 + 3);
		const fall = level(cardTopLeft) - level(cardBottomRight);
		expect(
			fall,
			`${what} ${layer}: lighter at the top left, by ${fall.toFixed(1)}`
		).toBeGreaterThanOrEqual(2);
		expect(fall, `${what} ${layer}: a sheen, not a visible gradient`).toBeLessThanOrEqual(11);
		for (let c = 0; c < 3; c++)
			expect(
				Math.abs(diagonal.mean[c] - at.cards[layer].color[c]),
				`${what} ${layer}: its own colour on the diagonal, channel ${c}`
			).toBeLessThanOrEqual(8);
	});
}

/** The depth tokens a host never changes (AD-16). */
const depthTokens = [
	...layers.flatMap((layer) => [
		`--knead-shadow-${layer}`,
		`--knead-rim-${layer}`,
		`--knead-elevation-${layer}`
	]),
	...['desk', ...layers].map((layer) => `--knead-grain-${layer}`),
	...layers.map((layer) => `--knead-sheen-${layer}`),
	'--knead-grain-blend',
	'--knead-desk-light',
	'--knead-grain-tile'
];

/** The depth tokens on the provider, beside an injected no-host root of the same mode. */
function depth(widget: Frame) {
	return widget.evaluate((names) => {
		const provider = document.querySelector<HTMLElement>('[data-knead-theme]')!;
		const reference = document.createElement('div');
		reference.setAttribute('data-knead-theme', '');
		reference.setAttribute('data-mode', provider.getAttribute('data-mode')!);
		document.body.append(reference);
		const read = (root: HTMLElement) =>
			Object.fromEntries(
				names.map((name) => [name, getComputedStyle(root).getPropertyValue(name).trim()])
			);
		const result = { widget: read(provider), reference: read(reference) };
		reference.remove();
		return result;
	}, depthTokens);
}

const hosts = ['chatgpt', 'claude', 'codex', 'bare'];

for (const host of hosts) {
	test(`${host}: the cards sit on a lit, grained desk, and the depth is the house's`, async ({
		page
	}) => {
		test.slow();
		await page.setViewportSize({ width: 2000, height: 1010 });
		const widget = await openLook(page, `host=${host}&theme=light`);
		for (const mode of ['light', 'dark', 'light'] as const) {
			await setMode(page, widget, mode);
			await expect(async () => expectLitDesk(page, widget, `${host} ${mode}`)).toPass({
				timeout: 20_000
			});
			const { widget: shown, reference } = await depth(widget);
			expect(shown['--knead-grain-tile']).toMatch(/^url\("data:image\/svg\+xml,/);
			expect(shown, `${host} ${mode}: the house depth`).toEqual(reference);
		}
		expect(await page.evaluate(() => window.harness.initializations)).toBe(1);
	});
}

test('the grain is still: nothing animates, and two captures 600ms apart are identical', async ({
	page
}) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 2000, height: 1010 });
	const widget = await openLook(page, 'host=chatgpt&theme=light');
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		await expect
			.poll(() => widget.evaluate(() => document.getAnimations().map((a) => a.id || 'unnamed')))
			.toEqual([]);
		const grains = await widget.evaluate(() =>
			[
				document.querySelector('[data-knead-desk]')!,
				...document.querySelectorAll('[data-look-layer]')
			].map((element) => getComputedStyle(element, '::before').animationName)
		);
		expect(new Set(grains)).toEqual(new Set(['none']));
		// The Weather section's icons play on arrival (SMIL, outside getAnimations), then rest.
		await expect(
			page
				.frameLocator('#frame')
				.locator('[data-knead="weather-icon"] :is(animate, animateTransform)')
		).toHaveCount(0, { timeout: 25_000 });
		const first = await page.locator('#frame').screenshot();
		await page.waitForTimeout(600);
		const second = await page.locator('#frame').screenshot();
		expect(first.equals(second), `${mode}: the two captures match`).toBe(true);
	}

	// The Parts tab's tiles carry the resting grain. Tabs mount only the selected panel, so open it.
	// A part's own loop (a skeleton's shimmer) may run in a preview, so the stillness is checked on
	// the Button tile's bottom padding, which holds only the tile's surface and grain.
	const frame = page.frameLocator('#frame');
	await frame.getByRole('tab', { name: 'Parts' }).click();
	await expect(frame.locator('li[data-part]').first()).toBeVisible();
	await page.mouse.move(0, 0);
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		const tiles = await widget.evaluate(() =>
			[...document.querySelectorAll('li[data-part]')].map(
				(tile) => getComputedStyle(tile, '::before').animationName
			)
		);
		expect(tiles.length).toBeGreaterThan(0);
		expect(new Set(tiles)).toEqual(new Set(['none']));
		const clip = await widget.evaluate(() => {
			const tile = document.querySelector('li[data-part="button"]')!.getBoundingClientRect();
			return { x: tile.x + 16, y: tile.bottom - 10, width: tile.width - 32, height: 6 };
		});
		await expect
			.poll(async () => {
				const first = await page.screenshot({ clip });
				await page.waitForTimeout(600);
				return first.equals(await page.screenshot({ clip }));
			})
			.toBe(true);
	}
});

test('forced colours: a raised Card is Canvas, not ButtonFace', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	const widget = await openLook(page, 'host=bare&theme=light');
	const shown = await widget.evaluate(() => {
		const card = document.querySelector<HTMLElement>('[data-look-layer="raised"]')!;
		const canvas = document.createElement('div');
		canvas.style.backgroundColor = 'Canvas';
		canvas.style.forcedColorAdjust = 'none';
		document.body.append(canvas);
		const result = {
			surface: getComputedStyle(card).getPropertyValue('--card-surface').trim(),
			background: getComputedStyle(card).backgroundColor,
			sheen: getComputedStyle(card).backgroundImage,
			canvas: getComputedStyle(canvas).backgroundColor
		};
		canvas.remove();
		return result;
	});
	expect(shown.surface).toBe('Canvas');
	expect(shown.background).toBe(shown.canvas);
	// No sheen under forced colours: the system background only.
	expect(shown.sheen).toBe('none');
});

test('each old surface and elevation name equals its new token', async ({ page }) => {
	const pairs = [
		['--knead-bg', '--knead-surface-desk'],
		['--knead-surface', '--knead-surface-resting'],
		['--knead-elevation-flat', '--knead-elevation-resting'],
		['--knead-elevation-flat-surface', '--knead-surface-resting'],
		['--knead-elevation-raised-surface', '--knead-surface-raised'],
		['--knead-elevation-floating-surface', '--knead-surface-floating']
	];
	for (const query of ['host=chatgpt', 'host=bare']) {
		const widget = await openLook(page, `${query}&theme=light`);
		for (const mode of ['light', 'dark'] as const) {
			await setMode(page, widget, mode);
			const values = await widget.evaluate((pairs) => {
				const provider = document.querySelector('[data-knead-theme]')!;
				// A no-host root shows the theme's own aliases; the provider, the host mapping's.
				const plain = document.createElement('div');
				plain.setAttribute('data-knead-theme', '');
				plain.setAttribute('data-mode', provider.getAttribute('data-mode')!);
				document.body.append(plain);
				const read = (root: Element) =>
					pairs.map(([old, now]) => {
						const style = getComputedStyle(root);
						return [old, style.getPropertyValue(old).trim(), style.getPropertyValue(now).trim()];
					});
				const result = [...read(provider), ...read(plain)];
				plain.remove();
				return result;
			}, pairs);
			for (const [name, old, now] of values) {
				expect(old, `${query} ${mode}: ${name}`).not.toBe('');
				expect(old, `${query} ${mode}: ${name}`).toBe(now);
			}
		}
	}
});

test("iris changes a card's surface and the desk from linen's", async ({ page }) => {
	const widget = await openLook(page, 'host=bare&theme=light');
	const shown = await widget.evaluate(() => {
		const card = document.querySelector('[data-look-layer="raised"]')!;
		const read = (attributes: Record<string, string>) => {
			const root = document.createElement('div');
			root.setAttribute('data-knead-theme', '');
			root.setAttribute('data-knead-desk', '');
			for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
			const copy = card.cloneNode(true) as HTMLElement;
			copy.setAttribute('data-elevation', 'resting');
			root.append(copy);
			document.body.append(root);
			const result = {
				desk: getComputedStyle(root).backgroundColor,
				card: getComputedStyle(copy).backgroundColor
			};
			root.remove();
			return result;
		};
		return Object.fromEntries(
			['light', 'dark'].flatMap((mode) => [
				[`linen ${mode}`, read({ 'data-mode': mode })],
				[`iris ${mode}`, read({ 'data-mode': mode, 'data-brand': 'iris' })]
			])
		);
	});
	for (const mode of ['light', 'dark']) {
		expect(shown[`iris ${mode}`].desk, `${mode} desk`).not.toBe(shown[`linen ${mode}`].desk);
		expect(shown[`iris ${mode}`].card, `${mode} card`).not.toBe(shown[`linen ${mode}`].card);
	}
});

/**
 * Every card's border colours (all four sides), surface and header band, as 0–255 rgb channels
 * through a 1×1 canvas (a color-mix() computes to `color(srgb …)`, which a plain parse misreads),
 * leaving out a fully transparent band; and whether a tinted band carries the card's sheen.
 */
function cardColours(widget: Frame, scope: string) {
	return widget.evaluate((scope) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		const rgba = (color: string) => {
			context.clearRect(0, 0, 1, 1);
			context.fillStyle = '#000000';
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			return [...context.getImageData(0, 0, 1, 1).data];
		};
		return [...document.querySelectorAll<HTMLElement>(`${scope} [data-knead=card]`)].map((card) => {
			const style = getComputedStyle(card);
			const header = getComputedStyle(card.querySelector('[data-part=header]')!);
			const colours = Object.fromEntries(
				Object.entries({
					top: style.borderTopColor,
					right: style.borderRightColor,
					bottom: style.borderBottomColor,
					left: style.borderLeftColor,
					surface: style.backgroundColor,
					header: header.backgroundColor
				})
					.map(([part, color]) => [part, rgba(color)] as const)
					.filter(([, [, , , alpha]]) => alpha > 0)
					.map(([part, [r, g, b]]) => [part, [r, g, b]])
			);
			return {
				title: card.querySelector('.title')?.textContent ?? '',
				tint: card.dataset.tint,
				sheen: { card: style.backgroundImage, header: header.backgroundImage },
				colours
			};
		});
	}, scope);
}

test('in the ChatGPT stand-in nothing on a card is warm: borders, surface and header are grey', async ({
	page
}) => {
	// The compact catalog omits previews; use the qualified synthetic full-preview geometry.
	await page.setViewportSize(fullPreviewViewport);
	const widget = await openLook(page, 'host=chatgpt&theme=light&' + fullPreviewQuery);
	const frame = page.frameLocator('#frame');
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		for (const [tab, scope] of [
			['Look', '[data-look-view]'],
			['Parts', 'li[data-part="card"]']
		]) {
			await frame.getByRole('tab', { name: tab }).click();
			await expect(frame.locator(`${scope} [data-knead=card]`).first()).toBeVisible();
			const cards = await cardColours(widget, scope);
			expect(cards.length).toBeGreaterThan(0);
			for (const { title, tint, sheen } of cards) {
				expect(sheen.card, `${mode} ${tab} "${title}" has a sheen`).toMatch(/^linear-gradient/);
				// A tinted header band catches the same light, so it isn't one flat colour.
				if (tint === 'header') expect(sheen.header, `${mode} "${title}" band`).toBe(sheen.card);
			}
			for (const { title, colours } of cards)
				for (const [part, [r, g, b]] of Object.entries(colours)) {
					const what = `${mode} ${tab} "${title}" ${part} rgb(${r}, ${g}, ${b})`;
					expect(Math.abs(r - g), what).toBeLessThanOrEqual(1);
					expect(Math.abs(g - b), what).toBeLessThanOrEqual(1);
				}
		}
		await frame.getByRole('tab', { name: 'Look' }).click();
	}
});

test("a neutral card has no rail: its left border is its right border's 1px", async ({ page }) => {
	for (const host of ['chatgpt', 'bare']) {
		const widget = await openLook(page, `host=${host}&theme=light`);
		const sides = await widget.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>('[data-look-layer]')].map((card) => {
				const style = getComputedStyle(card);
				return {
					tone: card.dataset.tone,
					left: [style.borderLeftWidth, style.borderLeftStyle, style.borderLeftColor],
					right: [style.borderRightWidth, style.borderRightStyle, style.borderRightColor]
				};
			})
		);
		expect(sides).toHaveLength(3);
		for (const card of sides) {
			expect(card.tone).toBe('neutral');
			expect(card.left[0], host).toBe('1px');
			expect(card.left, host).toEqual(card.right);
		}
	}
});

test('the phone: the Look tab stacks its cards and nothing overflows sideways', async ({
	page
}) => {
	await page.setViewportSize({ width: 600, height: 900 });
	const widget = await openLook(page, 'host=chatgpt&maxWidth=440&maxHeight=842');
	await expect(async () => {
		const shown = await widget.evaluate(() => {
			const html = document.documentElement;
			const view = document.querySelector<HTMLElement>('[data-look-view]')!;
			const cards = [...document.querySelectorAll('[data-look-layer]')].map((card) =>
				card.getBoundingClientRect()
			);
			return {
				frame: { width: html.clientWidth, height: html.clientHeight },
				pageOverflow: html.scrollWidth > html.clientWidth,
				viewOverflow: view.scrollWidth > view.clientWidth,
				// What sticks out, so a failure names it.
				wide: [...view.querySelectorAll<HTMLElement>('*')]
					.filter((each) => each.getBoundingClientRect().right > html.clientWidth + 0.5)
					.map(
						(each) => `${each.tagName} ${each.className} ${each.textContent!.trim().slice(0, 40)}`
					),
				rightmost: Math.max(...cards.map((card) => card.right)),
				stacked: cards.every((card, i) => i === 0 || card.top >= cards[i - 1].bottom)
			};
		});
		expect(shown.frame).toEqual({ width: 440, height: 842 });
		expect(shown.pageOverflow).toBe(false);
		expect(shown.viewOverflow, shown.wide.join('; ')).toBe(false);
		expect(shown.rightmost).toBeLessThanOrEqual(440);
		expect(shown.stacked).toBe(true);
	}).toPass({ timeout: 20_000 });
});

/**
 * A PNG with each pixel's level stretched about the card's mean (x12, as grey), decoded and
 * re-encoded in the harness page, so a sheen too faint to see shows its direction.
 */
async function amplify(page: Page, png: Buffer): Promise<Buffer> {
	const url = await page.evaluate(async (data) => {
		const image = new Image();
		image.src = `data:image/png;base64,${data}`;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = image.width;
		canvas.height = image.height;
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		context.drawImage(image, 0, 0);
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
		const px = pixels.data;
		// The mean of the middle of the crop (the card itself, not the desk and shadow around it).
		let sum = 0;
		let count = 0;
		const { width, height } = canvas;
		for (let y = Math.floor(height / 4); y < (height * 3) / 4; y++)
			for (let x = Math.floor(width / 4); x < (width * 3) / 4; x++) {
				const i = (y * width + x) * 4;
				sum += (px[i] + px[i + 1] + px[i + 2]) / 3;
				count++;
			}
		const mean = sum / Math.max(1, count);
		for (let i = 0; i < px.length; i += 4) {
			const level = mean + ((px[i] + px[i + 1] + px[i + 2]) / 3 - mean) * 12;
			px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, level));
		}
		context.putImageData(pixels, 0, 0);
		return canvas.toDataURL('image/png');
	}, png.toString('base64'));
	return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

test('evidence: the ChatGPT stand-in, every tab, light and dark, desktop and phone', async ({
	page
}) => {
	test.slow();
	mkdirSync(evidence, { recursive: true });
	const sizes = [
		{ width: 1992, height: 996, viewport: { width: 2000, height: 1010 } },
		// The Mac's real ChatGPT sidebar.
		{ width: 1654, height: 940, viewport: { width: 1662, height: 954 } },
		{ width: 440, height: 842, viewport: { width: 600, height: 900 } }
	];
	for (const size of sizes) {
		await page.setViewportSize(size.viewport);
		const widget = await openLook(
			page,
			`host=chatgpt&theme=light&maxWidth=${size.width}&maxHeight=${size.height}`
		);
		const frame = page.frameLocator('#frame');
		for (const mode of ['light', 'dark'] as const) {
			await setMode(page, widget, mode);
			for (const [tab, name] of [
				['parts', 'Parts'],
				['look', 'Look'],
				['host', 'Host']
			]) {
				await frame.getByRole('tab', { name }).click();
				await expect(frame.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
				await page.mouse.move(0, 0);
				// Settled: no transition or one-off animation still running (a part's own loop, such as
				// a skeleton's shimmer, may keep going).
				await expect
					.poll(() =>
						widget.evaluate(
							() =>
								document
									.getAnimations()
									.filter((a) => a.effect?.getTiming().iterations !== Infinity).length
						)
					)
					.toBe(0);
				await page.locator('#frame').screenshot({
					path: path.join(evidence, `${tab}-${size.width}x${size.height}-${mode}.png`)
				});
				// Close-ups of the raised card, as shown and amplified, so the sheen's direction shows.
				if (tab !== 'look' || size.width !== 1992) continue;
				const box = (await page.locator('#frame').boundingBox())!;
				const card = await widget.evaluate(() => {
					const rect = document
						.querySelector('[data-look-layer="raised"]')!
						.getBoundingClientRect();
					return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
				});
				const closeup = await page.screenshot({
					clip: {
						x: box.x + card.x - 24,
						y: box.y + card.y - 24,
						width: card.width + 48,
						height: card.height + 48
					}
				});
				writeFileSync(path.join(evidence, `raised-closeup-${mode}.png`), closeup);
				writeFileSync(
					path.join(evidence, `raised-closeup-${mode}-amplified.png`),
					await amplify(page, closeup)
				);
			}
		}
	}
});

const iconEvidence = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	'../evidence/icons'
);

const lookIcons = [
	'layout-grid',
	'minus',
	'plus',
	'rotate-ccw',
	'history',
	'bell',
	'refresh-cw',
	'pin'
];

test("the Look tab's Icons section shows DESIGN.md's eight icons; the gallery an Icon tile", async ({
	page
}) => {
	test.slow();
	mkdirSync(iconEvidence, { recursive: true });
	await page.setViewportSize({ width: 2000, height: 1010 });
	const widget = await openLook(page, 'host=chatgpt&theme=light');
	const frame = page.frameLocator('#frame');
	const section = frame.locator('[data-look-section="icons"]');
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		await expect(section.getByRole('heading', { name: 'Icons' })).toBeVisible();
		await expect(section.locator('[data-look-icon]')).toHaveCount(lookIcons.length);
		for (const name of lookIcons) {
			const button = section.getByRole('button', { name, exact: true });
			await expect(button).toBeVisible();
			// Silent inside its button: the name is the button's, not an image's.
			await expect(button.getByRole('img')).toHaveCount(0);
		}
		await expect(section.getByRole('img', { name: 'Pinned', exact: true })).toBeVisible();
		await page.mouse.move(0, 0);
		await expect.poll(() => widget.evaluate(() => document.getAnimations().length)).toBe(0);
		await section.screenshot({ path: path.join(iconEvidence, `look-icons-${mode}.png`) });

		// The bell playing on hover, frame by frame.
		const bell = section.getByRole('button', { name: 'bell', exact: true });
		await bell.hover();
		for (let frameIndex = 1; frameIndex <= 6; frameIndex += 1) {
			await bell.screenshot({
				path: path.join(iconEvidence, `bell-frame-${frameIndex}-${mode}.png`)
			});
			await page.waitForTimeout(150);
		}
		await page.mouse.move(0, 0);
		await expect
			.poll(() => widget.evaluate(() => document.getAnimations().length), { timeout: 3000 })
			.toBe(0);
	}

	// The gallery's Icon tile, back in light.
	await setMode(page, widget, 'light');
	await frame.getByRole('tab', { name: 'Parts' }).click();
	const tile = frame.locator('li[data-part="icon"]');
	await expect(tile.getByRole('button', { name: 'Icon', exact: true })).toBeVisible();
	await expect(tile.locator('.count')).toHaveText('4 states');
	await page.mouse.move(0, 0);
	await tile.screenshot({ path: path.join(iconEvidence, 'gallery-icon-tile.png') });
});

const weatherEvidence = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	'../evidence/weather'
);

test("the Look tab's Weather section plays, then rests, and holds still under reduced; the gallery a WeatherIcon tile", async ({
	page
}) => {
	test.setTimeout(90_000);
	mkdirSync(weatherEvidence, { recursive: true });
	await page.setViewportSize({ width: 2000, height: 1010 });
	const widget = await openLook(page, 'host=chatgpt&theme=light');
	const frame = page.frameLocator('#frame');
	const section = frame.locator('[data-look-section="weather"]');
	const conditions = section.locator('[data-look-weather]');
	const icons = section.locator('[data-knead="weather-icon"]');
	const running = section.locator('animate, animateTransform, animateMotion, set');
	await expect(section.getByRole('heading', { name: 'Weather' })).toBeVisible();
	await expect(conditions).toHaveCount(5);
	for (const name of ['Sunny', 'Showers', 'Rain', 'Snow', 'Thunderstorms'])
		await expect(section.getByRole('button', { name, exact: true })).toBeVisible();
	// Silent inside its button: the name is the button's, not an image's.
	await expect(section.getByRole('img')).toHaveCount(0);
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		await page.mouse.move(0, 0);
		// Every icon plays on arrival, then rests: the longest (clear-day's 6s sun) ends by 18s.
		await expect(running).toHaveCount(0, { timeout: 25_000 });
		for (const icon of await icons.all())
			await expect(icon).toHaveAttribute('data-state', 'resting');
		await section.screenshot({ path: path.join(weatherEvidence, `look-weather-${mode}.png`) });
		// Hover plays one again.
		const rainButton = section.getByRole('button', { name: 'Rain', exact: true });
		await rainButton.hover();
		await expect(rainButton.locator('[data-knead="weather-icon"]')).toHaveAttribute(
			'data-state',
			'playing'
		);
		await page.waitForTimeout(400);
		await rainButton.screenshot({ path: path.join(weatherEvidence, `rain-playing-${mode}.png`) });
		await page.mouse.move(0, 0);
	}

	// Reduced: every icon shows Meteocons' still twin, with nothing to run.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const icon of await icons.all()) await expect(icon).toHaveAttribute('data-state', 'still');
	await expect(running).toHaveCount(0);
	await section.screenshot({ path: path.join(weatherEvidence, 'look-weather-reduced.png') });
	await page.emulateMedia({ reducedMotion: 'no-preference' });

	// The gallery's WeatherIcon tile, back in light.
	await setMode(page, widget, 'light');
	await frame.getByRole('tab', { name: 'Parts' }).click();
	const tile = frame.locator('li[data-part="weather-icon"]');
	await expect(tile.getByRole('button', { name: 'WeatherIcon', exact: true })).toBeVisible();
	await expect(tile.locator('.count')).toHaveText('3 states');
	await page.mouse.move(0, 0);
	await tile.screenshot({ path: path.join(weatherEvidence, 'gallery-weather-icon-tile.png') });
});

const colourEvidence = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	'../evidence/house-look/colour'
);

/** A computed `rgb()`/`rgba()` as [r, g, b, a], a from 0 to 1. */
const rgba = (value: string) => {
	const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number);
	return [r, g, b, a];
};
const fromHex = (value: string) => {
	const parts = [1, 3, 5, 7].map((i) => parseInt(value.slice(i, i + 2) || 'ff', 16));
	return [parts[0], parts[1], parts[2], parts[3] / 255];
};

test("the Look tab's Colour section shows DESIGN.md's ink, lines, tones and island, light and dark", async ({
	page
}) => {
	mkdirSync(colourEvidence, { recursive: true });
	await page.setViewportSize({ width: 2000, height: 1010 });
	const widget = await openLook(page, 'host=bare&theme=light');
	const frame = page.frameLocator('#frame');
	const section = frame.locator('[data-look-section="colour"]');
	await expect(section.getByRole('heading', { name: 'Colour' })).toBeVisible();
	const expected = {
		light: {
			ink: ['#18181b', '#18181bb8', '#18181b9e'],
			border: '#1c191412',
			rule: '#1c191414',
			sunk: '#1c19140b',
			tones: {
				info: '#0068cc',
				success: '#1e7d0a',
				warning: '#9a5f00',
				danger: '#c9303a',
				neutral: '#6b6b72'
			},
			pill: ['#c9303a', '#ffffff'],
			island: '#141416'
		},
		dark: {
			ink: ['#f2f2f3', '#f2f2f3b8', '#f2f2f380'],
			border: '#ffffff0f',
			rule: '#ffffff12',
			sunk: '#ffffff0a',
			tones: {
				info: '#6d9cfe',
				success: '#64af4c',
				warning: '#f1b467',
				danger: '#ff705d',
				neutral: '#9a9aa2'
			},
			pill: ['#ff705d', '#1a0b08'],
			island: '#050506'
		}
	};
	// The section in a host shows the host's ink; DESIGN.md's own values show in a copy of it
	// placed under a no-host root of the same mode.
	const style = (selector: string, property: string) =>
		widget
			.evaluate(
				([selector, property]) => {
					const section = document.querySelector('[data-look-section="colour"]')!;
					const plain = document.createElement('div');
					plain.setAttribute('data-knead-theme', '');
					plain.setAttribute(
						'data-mode',
						document.querySelector('[data-knead-theme]')!.getAttribute('data-mode')!
					);
					plain.append(section.cloneNode(true));
					document.body.append(plain);
					const value = getComputedStyle(plain.querySelector(selector)!).getPropertyValue(property);
					plain.remove();
					return value;
				},
				[selector, property]
			)
			.then(rgba);
	const near = (actual: number[], hex: string, what: string) => {
		const want = fromHex(hex);
		for (let i = 0; i < 3; i++) expect(actual[i], `${what} channel ${i}`).toBe(want[i]);
		expect(Math.abs(actual[3] - want[3]), `${what} alpha`).toBeLessThan(0.01);
	};
	for (const mode of ['light', 'dark'] as const) {
		await setMode(page, widget, mode);
		const want = expected[mode];
		const inks = ['--knead-text', '--knead-text-secondary', '--knead-text-tertiary'];
		for (const [i, token] of inks.entries())
			near(await style(`[data-look-ink="${token}"]`, 'color'), want.ink[i], `${mode} ${token}`);
		near(
			await style('[data-look-line="border"]', 'border-bottom-color'),
			want.border,
			`${mode} border`
		);
		near(await style('[data-look-line="rule"]', 'border-bottom-color'), want.rule, `${mode} rule`);
		near(await style('[data-look-line="sunk"]', 'background-color'), want.sunk, `${mode} sunk`);
		for (const [tone, hex] of Object.entries(want.tones))
			near(await style(`[data-look-tone="${tone}"]`, 'color'), hex, `${mode} ${tone}`);
		near(await style('[data-look-danger-pill]', 'background-color'), want.pill[0], `${mode} pill`);
		near(await style('[data-look-danger-pill]', 'color'), want.pill[1], `${mode} pill text`);
		near(await style('[data-look-island]', 'background-color'), want.island, `${mode} island`);
		await section.screenshot({ path: path.join(colourEvidence, `look-colour-${mode}.png`) });
	}
});

test("the Look tab's Type section reads DESIGN.md's roles, corners and Figtree on the desktop and the phone", async ({
	page
}) => {
	mkdirSync(colourEvidence, { recursive: true });
	const sizes = {
		desktop: { width: 2000, height: 1010, query: 'host=bare&theme=light' },
		phone: { width: 390, height: 844, query: 'host=bare&theme=light&maxWidth=390&maxHeight=844' }
	};
	const expected = {
		desktop: {
			eyebrow: '15px',
			date: '53.7px',
			headline: '25.9px',
			section: '21.6px',
			title: '25.9px',
			body: '18px',
			meta: '15px',
			label: '13.5px',
			'number-xl': '92.9px',
			'number-l': '37.3px',
			'number-m': '25.9px'
		},
		phone: {
			eyebrow: '12.5px',
			date: '28.9px',
			headline: '18px',
			section: '18px',
			title: '18px',
			body: '15px',
			meta: '12.5px',
			label: '11.4px',
			'number-xl': '49.1px',
			'number-l': '24.1px',
			'number-m': '21.6px'
		}
	};
	for (const [size, viewport] of Object.entries(sizes) as [
		keyof typeof sizes,
		(typeof sizes)['desktop']
	][]) {
		await page.setViewportSize({ width: viewport.width, height: viewport.height });
		await openLook(page, viewport.query);
		const frame = page.frameLocator('#frame');
		const section = frame.locator('[data-look-section="type"]');
		await expect(section.getByRole('heading', { name: 'Type and corners' })).toBeVisible();
		for (const [role, px] of Object.entries(expected[size]))
			await expect
				.poll(
					() =>
						section
							.locator(`[data-look-role="${role}"]`)
							.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
					{ message: `${size} ${role}` }
				)
				.toBeCloseTo(parseFloat(px), 1);
		await expect(section.locator('[data-look-role="number-l"]')).toHaveCSS(
			'font-variant-numeric',
			'tabular-nums'
		);
		const radii = {
			inner: '8px',
			element: '12px',
			container: '20px',
			page: '28px',
			full: '9999px'
		};
		for (const [corner, radius] of Object.entries(radii))
			await expect(section.locator(`[data-look-corner="${corner}"]`)).toHaveCSS(
				'border-top-left-radius',
				radius
			);
		// Figtree draws the page, loaded from the bundle (the afterEach finds no outside request).
		await expect
			.poll(() =>
				widgetOf(page).evaluate(async () => {
					await document.fonts.ready;
					return [...document.fonts].some(
						(face) => face.family.replace(/['"]/g, '') === 'Figtree' && face.status === 'loaded'
					);
				})
			)
			.toBe(true);
		const family = await section
			.locator('[data-look-role="body"]')
			.evaluate((node) => getComputedStyle(node).fontFamily);
		expect(family.replace(/^['"]/, '').startsWith('Figtree')).toBe(true);
		await section.evaluate((node) => node.scrollIntoView({ block: 'start' }));
		await section.screenshot({ path: path.join(colourEvidence, `look-type-${size}.png`) });
	}
});

/** The Motion section's running animations, by sample: what they change, how long, how often. */
/**
 * What runs in the Motion section now, or with `press`, as soon as that sample starts. The press
 * and the look are then one step inside the page, since a sample can be over (120ms) before a busy
 * PC gets back to the test.
 */
async function motionRuns(widget: Frame, press?: string) {
	return widget.evaluate(async (press) => {
		const section = document.querySelector('[data-look-section="motion"]')!;
		if (press) {
			section.querySelector<HTMLElement>(`[data-look-run="${press}"]`)!.click();
			const started = () =>
				section
					.querySelector(`[data-look-target="${press}"]`)
					?.getAnimations()
					.some((run) => run.playState === 'running' && run.effect!.getTiming().duration !== 0);
			for (let look = 0; look < 500 && !started(); look++)
				await new Promise((resolve) => setTimeout(resolve));
		}
		return section
			.getAnimations({ subtree: true })
			.filter((animation) => animation.playState === 'running')
			.map((animation) => {
				const effect = animation.effect as KeyframeEffect;
				const target = effect.target as HTMLElement;
				const timing = effect.getComputedTiming();
				const properties =
					animation instanceof CSSTransition
						? [animation.transitionProperty]
						: [
								...new Set(
									effect
										.getKeyframes()
										.flatMap((frame) => Object.keys(frame))
										.filter(
											(key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)
										)
								)
							].sort();
				return {
					sample: target.closest<HTMLElement>('[data-look-target]')?.dataset.lookTarget ?? '',
					properties,
					duration: Number(timing.duration),
					iterations: Number(timing.iterations)
				};
			});
	}, press);
}

/** The values the Motion section shows, by name. */
const motionValues = (widget: Frame) =>
	widget.evaluate(() =>
		Object.fromEntries(
			[...document.querySelectorAll<HTMLElement>('[data-look-value]')].map((node) => [
				node.dataset.lookValue,
				node.textContent
			])
		)
	);

test("the Look tab's Motion section runs DESIGN.md's values under system, reduced and none", async ({
	page
}) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 2000, height: 1010 });
	const widget = await openLook(page, 'host=bare&theme=light');
	const frame = page.frameLocator('#frame');
	const section = frame.locator('[data-look-section="motion"]');
	await expect(section.getByRole('heading', { name: 'Motion' })).toBeVisible();
	const run = (name: string) => section.locator(`[data-look-run="${name}"]`).click();
	// Every sample but the endless jiggle has ended.
	const settle = () =>
		expect
			.poll(async () => (await motionRuns(widget)).filter((run) => run.iterations !== Infinity))
			.toEqual([]);

	// System: DESIGN.md's values, and each sample moves by them.
	await expect(section).toHaveAttribute('data-policy', 'full');
	const shown = await motionValues(widget);
	// The bundle's CSS minifier writes 0.2 as .2.
	expect(shown.ease?.replace(/(^|[(\s])0\./g, '$1.')).toBe('cubic-bezier(.2, .8, .2, 1)');
	expect({ ...shown, ease: undefined }).toEqual({
		fast: '120ms',
		medium: '240ms',
		slow: '420ms',
		stagger: '40ms',
		ease: undefined,
		spring: '420ms, bounce 0.12',
		lift: '160ms to 1.04',
		jiggle: '300ms per swing, 0.32°',
		'long press': '500ms',
		'drag threshold': '6px',
		'reflow dwell': '110ms'
	});
	expect(await motionRuns(widget, 'fade')).toContainEqual({
		sample: 'fade',
		properties: ['opacity'],
		duration: 240,
		iterations: 1
	});
	await settle();
	await run('fade');
	expect(await motionRuns(widget, 'lift')).toContainEqual({
		sample: 'lift',
		properties: ['transform'],
		duration: 160,
		iterations: 1
	});
	await settle();
	expect(
		await section
			.locator('[data-look-target="lift"]')
			.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).a)
	).toBeCloseTo(1.04, 5);
	await run('lift');
	const spring = section.locator('[data-look-target="spring"]');
	const x = () =>
		spring.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).m41);
	// On its way it is somewhere between the two ends, frame by frame.
	const places = await widget.evaluate(async () => {
		const target = document.querySelector('[data-look-target="spring"]')!;
		const place = () => new DOMMatrixReadOnly(getComputedStyle(target).transform).m41;
		document.querySelector<HTMLElement>('[data-look-run="spring"]')!.click();
		const seen: number[] = [];
		const end = performance.now() + 5000;
		while (performance.now() < end && !(seen.length > 1 && seen.at(-1) === 120)) {
			await new Promise(requestAnimationFrame);
			seen.push(place());
		}
		return seen;
	});
	expect(
		places.some((at) => at > 0 && at < 120),
		places.join(' ')
	).toBe(true);
	await expect.poll(x).toBeCloseTo(120, 0);
	await run('spring');
	await expect.poll(x).toBe(0);

	// The jiggle: three endless swings of 300ms, each from its own point, and the only loop.
	await run('jiggle');
	const jiggles = (await motionRuns(widget)).filter((entry) => entry.sample === 'jiggle');
	expect(jiggles).toHaveLength(3);
	for (const entry of jiggles) {
		expect(entry).toMatchObject({ properties: ['rotate'], duration: 300, iterations: Infinity });
	}
	const loops = await widget.evaluate(() =>
		document
			.getAnimations()
			.filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity)
			.map((animation) =>
				((animation.effect as KeyframeEffect).target as HTMLElement).closest('[data-look-target]')
					? 'jiggle'
					: ((animation.effect as KeyframeEffect).target as HTMLElement).className
			)
	);
	expect(loops).toEqual(['jiggle', 'jiggle', 'jiggle']);
	await run('jiggle');
	expect((await motionRuns(widget)).filter((entry) => entry.sample === 'jiggle')).toEqual([]);

	// A policy change mid-run ends everything at its end state.
	await run('jiggle');
	await run('spring');
	await page.waitForTimeout(60);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(section).toHaveAttribute('data-policy', 'reduced');
	expect(await motionRuns(widget)).toEqual([]);
	expect(await x()).toBe(120);
	await expect(section.locator('[data-look-run="jiggle"]')).toHaveAttribute(
		'aria-pressed',
		'false'
	);

	// Reduced: every duration is the 120ms fade; the fade sample fades in 120ms, nothing moves.
	expect(await motionValues(widget)).toMatchObject({
		fast: '120ms',
		medium: '120ms',
		slow: '120ms',
		stagger: '0ms',
		spring: '120ms, bounce 0.12',
		lift: '0ms to 1'
	});
	expect(await motionRuns(widget, 'fade')).toEqual([
		{ sample: 'fade', properties: ['opacity'], duration: 120, iterations: 1 }
	]);
	await settle();
	await run('fade');
	await run('spring');
	await run('lift');
	await run('jiggle');
	await page.waitForTimeout(50);
	expect(
		(await motionRuns(widget)).filter((entry) => !entry.properties.every((p) => p === 'opacity'))
	).toEqual([]);
	expect(await x()).toBe(0);
	await settle();
	await run('jiggle');
	await run('lift');

	// None: nothing runs at all.
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await widget.evaluate(() => {
		document.documentElement.setAttribute('data-knead-theme', '');
		document.documentElement.setAttribute('data-motion', 'none');
	});
	await expect(section).toHaveAttribute('data-policy', 'none');
	expect(await motionValues(widget)).toMatchObject({ fast: '0ms', medium: '0ms', slow: '0ms' });
	for (const name of ['fade', 'spring', 'lift', 'jiggle']) await run(name);
	await page.waitForTimeout(50);
	expect(await motionRuns(widget)).toEqual([]);
	expect(await x()).toBe(120);
});

test('the motion values stay the house values under each host stub', async ({ page }) => {
	await page.setViewportSize({ width: 2000, height: 1010 });
	const seen: Record<string, unknown> = {};
	for (const host of ['bare', 'chatgpt', 'claude']) {
		const widget = await openLook(page, `host=${host}&theme=light`);
		seen[host] = await motionValues(widget);
	}
	expect(seen.chatgpt).toEqual(seen.bare);
	expect(seen.claude).toEqual(seen.bare);
});
