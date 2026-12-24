// A card in a conversation is a frame as tall as its content, so nothing may float over it and it
// has no height of its own. Each page here sits in such a frame, sized from its body as the hosts
// do it, for every host's inline card. The frame then goes full screen and back.
import { expect, test, type Frame, type Page } from '@playwright/test';
import type { KneadHostStub } from '@kneadui/host/stubs';
import { hydrated, watchErrors } from './part-harness';

type Inside = Window & { kneadHostStub: KneadHostStub };
type Outside = Window & { heights: number[]; card: boolean };

const hosts = ['claude-inline', 'codex', 'chatgpt'] as const;
const shots = process.env.KNEAD_CARD_SHOTS;

/** Holds a page in a card, and keeps every height the card asked for. */
async function openCard(page: Page, path: string, width = 720): Promise<Frame> {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/consumer/no-theme');
	await page.evaluate(
		({ path, width }) => {
			const outside = window as unknown as Outside;
			outside.heights = [];
			outside.card = true;
			const frame = document.createElement('iframe');
			frame.name = 'card';
			frame.src = path;
			frame.style.cssText = `display:block;border:0;inline-size:${width}px;block-size:150px`;
			frame.addEventListener('load', () => {
				const body = frame.contentDocument!.body;
				const fit = () => {
					if (!outside.card) return;
					const height = Math.ceil(body.getBoundingClientRect().height);
					if (height === outside.heights.at(-1)) return;
					outside.heights.push(height);
					frame.style.blockSize = `${height}px`;
				};
				new ResizeObserver(fit).observe(body);
				fit();
			});
			document.body.replaceChildren(frame);
			document.body.style.margin = '0';
		},
		{ path, width }
	);
	await expect.poll(() => page.frame({ name: 'card' })?.url()).toContain(path);
	const frame = page.frame({ name: 'card' })!;
	await hydrated(frame as unknown as Page);
	await settle(page);
	return frame;
}

/** The height the card came to rest at: the same for half a second, after a few steps at most. */
async function settle(page: Page) {
	const read = () => page.evaluate(() => (window as unknown as Outside).heights);
	let before: number[] = [];
	await expect
		.poll(
			async () => {
				const now = await read();
				const same = now.length > 0 && now.length === before.length;
				before = now;
				return same;
			},
			{ intervals: [500] }
		)
		.toBe(true);
	return before.at(-1)!;
}

/** The host makes the card full screen, or puts it back. */
async function show(page: Page, frame: Frame, displayMode: 'inline' | 'fullscreen') {
	await page.evaluate((card) => {
		(window as unknown as Outside).card = card;
		const { style } = document.querySelector('iframe')!;
		style.inlineSize = card ? '720px' : '1280px';
		style.blockSize = card ? `${(window as unknown as Outside).heights.at(-1)}px` : '900px';
	}, displayMode === 'inline');
	await frame.evaluate(
		(displayMode) => (window as unknown as Inside).kneadHostStub.update({ displayMode }),
		displayMode
	);
}

const port = (frame: Frame) =>
	frame.evaluate(() => {
		const { port } = (window as unknown as Inside).kneadHostStub;
		return { floats: port.can('floatingPanels'), height: port.height };
	});

/** How far the panel, and what is in it, reaches past the frame or its own box. */
const cutOff = (frame: Frame, selector: string) =>
	frame.evaluate((selector) => {
		const panel = document.querySelector<HTMLElement>(selector)!;
		const box = panel.getBoundingClientRect();
		const past = [
			-box.top,
			-box.left,
			box.right - innerWidth,
			box.bottom - innerHeight,
			document.documentElement.scrollHeight - innerHeight
		];
		for (const element of [panel, ...panel.querySelectorAll<HTMLElement>('*')])
			if (getComputedStyle(element).overflowY !== 'visible')
				past.push(element.scrollHeight - element.clientHeight - 1);
		return { over: Math.max(0, ...past.map(Math.round)), height: Math.round(box.height) };
	}, selector);

const panels = [
	['dialog', '[data-knead="dialog"][data-state="open"]'],
	['sheet', '[data-knead="bottom-sheet"][data-state="open"]'],
	['drawer', '[data-knead="drawer"][data-state="open"]'],
	['menu', '[role="menu"]'],
	['popover', '[data-knead="popover"] [data-part="content"]']
] as const;

for (const host of hosts) {
	test(`${host}: every panel opens inside the card and none is cut off`, async ({ page }) => {
		const errors = watchErrors(page);
		const frame = await openCard(page, `/consumer/inline-card?host=${host}`);
		expect(await port(frame)).toEqual({ floats: false, height: undefined });
		const closed = await settle(page);
		for (const [name, selector] of panels) {
			await frame.getByRole('button', { name: `Open the ${name}`, exact: true }).click();
			await expect(frame.locator(selector)).toBeVisible();
			await expect(frame.locator('[data-knead="portal"] *')).toHaveCount(0);
			expect(await settle(page), name).toBeGreaterThan(closed);
			const panel = await cutOff(frame, selector);
			expect(panel.over, name).toBe(0);
			expect(panel.height, name).toBeGreaterThan(150);
			if (shots) await page.screenshot({ path: `${shots}/card-${host}-${name}.png` });
			await frame.locator(selector).press('Escape');
			await expect(frame.locator(selector)).toHaveCount(0);
			expect(await settle(page), `${name} closed`).toBe(closed);
		}
		expect(errors).toEqual([]);
	});

	test(`${host}: a long list keeps its own height, not a share of the card's`, async ({ page }) => {
		const frame = await openCard(page, `/consumer/inline-card?host=${host}`);
		await frame.getByRole('combobox', { name: 'Fruit' }).click();
		const list = frame.getByRole('listbox');
		await expect(list).toBeVisible();
		await settle(page);
		expect((await list.boundingBox())!.height).toBeCloseTo(320, 1);
	});

	test(`${host}: Home's panels open in the card's own place`, async ({ page }) => {
		const errors = watchErrors(page);
		const frame = await openCard(page, `/consumer/home?host=${host}&display=inline&motion=none`);
		const tile = frame.locator('[data-board-tile]').first();
		const id = await tile.getAttribute('data-board-tile');
		await tile.click();
		await expect(frame.locator('[data-knead="home"]')).toHaveAttribute('data-open', id!);
		await expect(frame.locator('[data-part="place"]')).toBeVisible();
		await expect(frame.getByRole('dialog')).toHaveCount(0);
		await settle(page);
		expect((await cutOff(frame, '[data-part="place"]')).over).toBe(0);
		if (shots) await page.screenshot({ path: `${shots}/card-${host}-home.png` });
		expect(errors).toEqual([]);
	});

	for (const width of [390, 720, 1100]) {
		test(`${host}: the board is one column at ${width}px, and its height settles`, async ({
			page
		}) => {
			const frame = await openCard(
				page,
				`/consumer/widget-board?host=${host}&display=inline&height=none&motion=none`,
				width
			);
			await expect(frame.locator('[data-form="narrow"]')).toBeVisible();
			const height = await settle(page);
			const steps = await page.evaluate(() => (window as unknown as Outside).heights);
			expect(steps.length).toBeLessThanOrEqual(4);
			await page.waitForTimeout(700);
			expect(await settle(page)).toBe(height);
			expect((await cutOff(frame, '[data-knead="widget-board"]')).over).toBe(0);
		});
	}
}

for (const host of ['codex', 'chatgpt'] as const) {
	for (const [name, selector] of panels) {
		test(`${host}: an open ${name} survives full screen and back`, async ({ page }) => {
			const errors = watchErrors(page);
			const frame = await openCard(page, `/consumer/inline-card?host=${host}`);
			await frame.getByRole('button', { name: `Open the ${name}`, exact: true }).click();
			const panel = name === 'popover' ? '[data-part="content"]' : selector;
			await expect(frame.locator(panel)).toBeVisible();
			if (name === 'dialog') await frame.getByLabel('Note').fill('Kept');

			await show(page, frame, 'fullscreen');
			expect(await port(frame)).toEqual({ floats: true, height: { kind: 'measured', px: 900 } });
			await expect(frame.locator('[data-knead="portal"]').locator(panel)).toBeVisible();
			if (name === 'dialog') await expect(frame.getByLabel('Note')).toHaveValue('Kept');

			await show(page, frame, 'inline');
			expect(await port(frame)).toEqual({ floats: false, height: undefined });
			await expect(frame.locator(panel)).toBeVisible();
			await expect(frame.locator('[data-knead="portal"]').locator(panel)).toHaveCount(0);
			await settle(page);
			expect((await cutOff(frame, panel)).over).toBe(0);
			if (name === 'dialog') await expect(frame.getByLabel('Note')).toHaveValue('Kept');
			expect(errors).toEqual([]);
		});
	}

	test(`${host}: what is open in Home survives full screen and back`, async ({ page }) => {
		const errors = watchErrors(page);
		const frame = await openCard(page, `/consumer/home?host=${host}&display=inline&motion=none`);
		const tile = frame.locator('[data-board-tile]').first();
		const id = await tile.getAttribute('data-board-tile');
		await tile.click();
		await expect(frame.locator('[data-part="place"]')).toBeVisible();
		await show(page, frame, 'fullscreen');
		await expect(frame.getByRole('dialog')).toHaveCount(1);
		await expect(frame.locator('[data-knead="home"]')).toHaveAttribute('data-open', id!);
		await show(page, frame, 'inline');
		await expect(frame.getByRole('dialog')).toHaveCount(0);
		await expect(frame.locator('[data-part="place"]')).toBeVisible();
		await expect(frame.locator('[data-knead="home"]')).toHaveAttribute('data-open', id!);
		expect(errors).toEqual([]);
	});
}

test("Edit in Home's inline ChatGPT card edits in the full screen it asked for", async ({
	page
}) => {
	const errors = watchErrors(page);
	const frame = await openCard(page, '/consumer/home?host=chatgpt&display=inline&motion=none');
	await frame.getByRole('button', { name: /^Edit home/ }).click();
	// The host has said yes; its frame then grows to full screen.
	await show(page, frame, 'fullscreen');
	await expect(frame.locator('[data-board][data-editing="true"]')).toBeVisible();
	expect(
		await frame.evaluate(() =>
			(window as unknown as Inside).kneadHostStub.calls
				.filter((call) => call.action === 'requestDisplayMode')
				.map((call) => call.args[0])
		)
	).toEqual(['fullscreen']);
	await frame.getByRole('button', { name: 'Done', exact: true }).click();
	await expect(frame.locator('[data-editing="true"]')).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('a height the host gives stands, and still nothing floats', async ({ page }) => {
	const frame = await openCard(page, '/consumer/inline-card?host=claude-inline&height=600');
	expect(await port(frame)).toEqual({ floats: false, height: { kind: 'max', px: 600 } });
});
