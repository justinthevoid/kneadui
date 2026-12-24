// The widget follows each stand-in host's theme and colours (the host's `styles.variables`, mapped
// onto Knead's colour roles by @kneadui/host, written by ThemeProvider mode="host"), falls back to
// neutral greys where the host sends none, and keeps the house depth: shadows, rims, grain, the
// desk light, radius and motion equal a plain theme root's of the same mode. The host's page colour
// is the raised surface (the tracer Card's); the desk the provider paints steps down from it.
import { expect, test, type Frame, type Page } from '@playwright/test';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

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

async function openInHost(page: Page, query: string): Promise<Frame> {
	await page.goto(`${origin}/harness/index.html?${query}`);
	await page.evaluate(() => window.harness.initialized);
	await expect(
		page.frameLocator('#frame').getByRole('heading', { name: 'Knead showcase' })
	).toBeVisible();
	// The tracer Card and its Press me button are on the Host tab.
	await page.frameLocator('#frame').getByRole('tab', { name: 'Host' }).click();
	await expect(page.frameLocator('#frame').getByRole('button', { name: 'Press me' })).toBeVisible();
	return page.frames().find((frame) => frame.url().endsWith('/widget/index.html'))!;
}

/** The colours the widget paints, each as #rrggbb (read through a canvas, whatever the syntax). */
function painted(widget: Frame) {
	return widget.evaluate(() => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		const hex = (color: string) => {
			context.clearRect(0, 0, 1, 1);
			context.fillStyle = '#000000';
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
			return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
		};
		const background = (element: Element | null) => hex(getComputedStyle(element!).backgroundColor);
		const provider = document.querySelector('[data-knead-theme]')!;
		// The primary Button paints its fill and label on its inner visual.
		const button = [...document.querySelectorAll('button')]
			.find((b) => b.textContent?.includes('Press me'))!
			.querySelector('.visual')!;
		return {
			mode: provider.getAttribute('data-mode'),
			// The provider paints the desk.
			page: background(provider),
			frame: background(document.documentElement),
			colorScheme: document.documentElement.style.colorScheme,
			card: background(document.querySelector('[data-knead="card"]')),
			button: background(button),
			label: hex(getComputedStyle(button).color)
		};
	});
}

/** The host's page colour mixed toward black, as core's host mapping derives the desk from it. */
function deskOf(color: string, mode: Mode) {
	const share = mode === 'light' ? 0.075 : 0.47;
	const channels = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	return `#${channels
		.map((c) =>
			Math.round(c * (1 - share))
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
}

function luminance(hex: string) {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The house theme's own browns and warm stone, which no host-following widget may show. */
const houseBrowns = ['#684936', '#e9b89a', '#f1eee8', '#22211f', '#eceae6', '#faf9f7', '#111113'];

const depthTokens = [
	'--knead-elevation-flat',
	'--knead-elevation-resting',
	'--knead-elevation-raised',
	'--knead-elevation-floating',
	'--knead-shadow-resting',
	'--knead-shadow-raised',
	'--knead-shadow-floating',
	'--knead-rim-resting',
	'--knead-rim-raised',
	'--knead-rim-floating',
	'--knead-grain-desk',
	'--knead-grain-resting',
	'--knead-grain-raised',
	'--knead-grain-floating',
	'--knead-grain-blend',
	'--knead-desk-light',
	'--knead-grain-tile',
	'--knead-shadow-sm',
	'--knead-shadow-md',
	'--knead-radius-lg',
	'--knead-duration-fast',
	'--knead-duration-normal',
	'--knead-ease',
	'--knead-press-scale'
];

/**
 * The depth the widget shows (the card's shadow, and the depth, radius and motion tokens on the
 * provider) beside a reference: a theme root of the same mode with no host attribute, injected
 * into the frame, holding a copy of the card.
 */
function depth(widget: Frame) {
	return widget.evaluate((names) => {
		const provider = document.querySelector<HTMLElement>('[data-knead-theme]')!;
		const card = provider.querySelector('[data-knead="card"]')!;
		const reference = document.createElement('div');
		reference.setAttribute('data-knead-theme', '');
		for (const name of [
			'data-mode',
			'data-motion',
			'data-density',
			'data-character',
			'data-brand'
		]) {
			const value = provider.getAttribute(name);
			if (value !== null) reference.setAttribute(name, value);
		}
		reference.append(card.cloneNode(true));
		document.body.append(reference);
		const read = (root: HTMLElement) => ({
			shadow: getComputedStyle(root.querySelector('[data-knead="card"]')!).boxShadow,
			tokens: Object.fromEntries(
				names.map((name) => [name, getComputedStyle(root).getPropertyValue(name).trim()])
			)
		});
		const result = { widget: read(provider), reference: read(reference) };
		reference.remove();
		return result;
	}, depthTokens);
}

/**
 * What each stand-in host shows: its own colours, or the neutral fallbacks where it sends none.
 * `page` is the host's page colour, which the tracer Card (raised) takes; the desk derives from it.
 */
const expected: Record<string, Record<Mode, { page: string; button: string; label: string }>> = {
	chatgpt: {
		light: { page: '#ffffff', button: '#0d0d0d', label: '#ffffff' },
		dark: { page: '#212121', button: '#ffffff', label: '#0d0d0d' }
	},
	claude: {
		light: { page: '#faf9f5', button: '#141413', label: '#faf9f5' },
		dark: { page: '#262624', button: '#faf9f5', label: '#141413' }
	},
	codex: {
		light: { page: '#ffffff', button: '#1a1a1a', label: '#ffffff' },
		dark: { page: '#212121', button: '#ececec', label: '#1a1a1a' }
	},
	bare: {
		light: { page: '#ffffff', button: '#1a1a1a', label: '#ffffff' },
		dark: { page: '#212121', button: '#ececec', label: '#1a1a1a' }
	}
};

const readout: Record<string, string> = {
	chatgpt: 'bg, surface-muted, text, text-muted, border, accent, on-accent, focus',
	claude: 'bg, text, accent, on-accent',
	codex: 'none (neutral defaults)',
	bare: 'none (neutral defaults)'
};

async function expectMode(widget: Frame, host: string, mode: Mode) {
	const want = expected[host][mode];
	// Polled: a button's background may still be easing to its new colour.
	await expect
		.poll(() => painted(widget))
		.toEqual({
			mode,
			page: deskOf(want.page, mode),
			frame: deskOf(want.page, mode),
			colorScheme: mode,
			card: want.page,
			button: want.button,
			label: want.label
		});
	const colours = await painted(widget);
	for (const colour of [colours.page, colours.card, colours.button])
		expect(houseBrowns, `${host} ${mode} shows no house brown`).not.toContain(colour);
	expect(luminance(colours.card), 'the card is lighter than the desk').toBeGreaterThan(
		luminance(colours.page)
	);

	const { widget: shown, reference } = await depth(widget);
	expect(shown.shadow).not.toBe('none');
	expect(shown).toEqual(reference);
}

for (const host of ['chatgpt', 'claude', 'codex', 'bare']) {
	test(`${host}: light, then dark and back, follows the host's colours and keeps the depth`, async ({
		page
	}) => {
		const widget = await openInHost(page, `host=${host}&theme=light`);
		const frame = page.frameLocator('#frame');
		await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute(
			'data-host-colors',
			''
		);
		await expect(frame.locator('[data-field="colors"]')).toHaveText(readout[host]);
		await expectMode(widget, host, 'light');

		// The count proves the frame is never reloaded.
		await frame.getByRole('button', { name: 'Press me' }).click();
		// Off the button again, so it shows its resting fill, not its hover.
		await page.mouse.move(0, 0);
		await page.evaluate(() => window.harness.update({ theme: 'dark' }));
		await expectMode(widget, host, 'dark');
		await expect(frame.locator('[data-field="colors"]')).toHaveText(readout[host]);

		await page.evaluate(() => window.harness.update({ theme: 'light' }));
		await expectMode(widget, host, 'light');
		await expect(frame.getByText('Pressed 1 time')).toBeVisible();
	});
}

test('chatgpt: a change to the page colour alone follows without a reload', async ({ page }) => {
	const widget = await openInHost(page, 'host=chatgpt&theme=light');
	await expect.poll(async () => (await painted(widget)).card).toBe('#ffffff');
	await page.evaluate(() => {
		const { variables } = window.harness.context.styles;
		window.harness.update({
			styles: { variables: { ...variables, '--color-background-primary': '#f4f1ea' } }
		});
	});
	await expect.poll(async () => (await painted(widget)).card).toBe('#f4f1ea');
	await expect.poll(async () => (await painted(widget)).page).toBe(deskOf('#f4f1ea', 'light'));
	await expect.poll(async () => (await painted(widget)).frame).toBe(deskOf('#f4f1ea', 'light'));
	expect((await painted(widget)).button).toBe('#0d0d0d');
	expect(await page.evaluate(() => window.harness.initializations)).toBe(1);
});

test('chatgpt: an unusable colour is dropped and its role takes the neutral fallback', async ({
	page
}) => {
	const widget = await openInHost(page, 'host=chatgpt&theme=dark');
	await expectMode(widget, 'chatgpt', 'dark');
	await page.evaluate(() => {
		const { variables } = window.harness.context.styles;
		window.harness.update({
			styles: {
				variables: {
					...variables,
					'--color-background-primary': 'url(x)',
					'--color-background-inverse': 'red; color: blue'
				}
			}
		});
	});
	await expect
		.poll(async () => {
			const { card, button } = await painted(widget);
			return { card, button };
		})
		.toEqual({ card: '#212121', button: '#ececec' });
	await expect(page.frameLocator('#frame').locator('[data-field="colors"]')).toHaveText(
		'surface-muted, text, text-muted, border, on-accent, focus'
	);

	// A colour word the browser doesn't know, and currentcolor, pass the shape check but are
	// dropped too: set, they would stop the fallback and paint the page transparent.
	const setPage = (color: string) =>
		page.evaluate((color) => {
			const { variables } = window.harness.context.styles;
			window.harness.update({
				styles: {
					variables: {
						...variables,
						'--color-background-primary': color,
						'--color-background-inverse': 'currentcolor'
					}
				}
			});
		}, color);
	await setPage('#303030');
	await expect.poll(async () => (await painted(widget)).card).toBe('#303030');
	await setPage('banana');
	await expect
		.poll(async () => {
			const { card, button } = await painted(widget);
			return { card, button };
		})
		.toEqual({ card: '#212121', button: '#ececec' });
});

test('chatgpt with no style variables: neutral fallbacks, nothing brown', async ({ page }) => {
	const widget = await openInHost(page, 'host=chatgpt&theme=light&styles=none');
	await expect(page.frameLocator('#frame').locator('[data-field="colors"]')).toHaveText(
		'none (neutral defaults)'
	);
	await expect
		.poll(async () => {
			const { page: shown, card, button } = await painted(widget);
			return { page: shown, card, button };
		})
		.toEqual({ page: '#ececec', card: '#ffffff', button: '#1a1a1a' });
});

test('a change to the host colours alone is one port change naming colors', async ({ page }) => {
	await page.goto(`${origin}/harness/index.html?host=chatgpt&frame=probe&theme=light`);
	await page.evaluate(() => window.harness.initialized);
	const probe = page.frames().find((frame) => frame.url().endsWith('/probe/index.html'))!;
	await expect.poll(() => probe.evaluate(() => typeof window.probe)).toBe('object');
	await expect
		.poll(() => probe.evaluate(() => Object.keys(window.probe.port.colors).length))
		.toBe(8);
	await probe.evaluate(() => {
		const changes: string[][] = [];
		Object.assign(window, { changes });
		window.probe.port.on('change', ({ keys }) => changes.push([...keys]));
	});
	await page.evaluate(() => {
		const { variables } = window.harness.context.styles;
		window.harness.update({
			styles: { variables: { ...variables, '--color-background-primary': '#fafafa' } }
		});
	});
	await expect
		.poll(() => probe.evaluate(() => (window as unknown as { changes: string[][] }).changes))
		.toEqual([['colors']]);
	expect(await probe.evaluate(() => window.probe.port.colors.bg)).toBe('#fafafa');
});
