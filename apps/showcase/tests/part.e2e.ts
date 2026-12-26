// The part card in the stub hosts (R3): the part named by the tool's input and result, in its main
// states, inline; the frame as tall as its content, the height reported to the host, never
// scrolling, growing to hold an open floating popover and shrinking back; content above the
// bottom inset; the list of parts for a name Knead lacks or with no host.
import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

const evidence = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../evidence');
const parts = ['button', 'card', 'popover'];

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

/** Opens the part card inline in a stub host; the width is the same in every host. */
async function openPart(page: Page, query = '') {
	await page.goto(`${origin}/harness/index.html?frame=part&tool=show_part&maxWidth=720&${query}`);
	await page.evaluate(() => window.harness.initialized);
	return page.frameLocator('#frame');
}

const partFrame = (page: Page) =>
	page.frames().find((frame) => frame.url().endsWith('/part/index.html'))!;

/** Sends the tool's input, then (unless `inputOnly`) its result, as show_part answers. */
async function show(page: Page, asked: string, part: string | null, inputOnly = false) {
	await page.evaluate(
		async ({ asked, part, parts, inputOnly }) => {
			await window.harness.toolInput({ part: asked });
			if (inputOnly) return;
			await window.harness.toolResult({
				content: [{ type: 'text', text: part ? `Showing Knead's ${part} as a card.` : 'none' }],
				structuredContent: { asked, part, parts }
			});
		},
		{ asked, part, parts, inputOnly }
	);
}

/** The frame's document height, its viewport, its scroll and the last height it reported. */
async function sizes(page: Page) {
	const inFrame = await partFrame(page).evaluate(() => {
		const root = document.querySelector<HTMLElement>('[data-part-root]');
		return {
			document: Math.ceil(document.documentElement.getBoundingClientRect().height),
			viewport: innerHeight,
			scrolled:
				document.documentElement.scrollTop + document.body.scrollTop + (root?.scrollTop ?? 0)
		};
	});
	const reported = await page.evaluate(
		() =>
			window.harness.calls.filter((call) => call.method === 'ui/notifications/size-changed').at(-1)
				?.params.height as number | undefined
	);
	return { ...inFrame, reported };
}

/**
 * Waits until the frame has reported its document height and the host has sized it to that. The
 * frame is also settled just before it reacts, so `from` waits for a height other than that one.
 */
async function settled(page: Page, from?: number) {
	await expect
		.poll(async () => {
			const now = await sizes(page);
			if (now.document === from) return false;
			return now.reported === now.document && now.viewport === now.document && now.scrolled === 0;
		})
		.toBe(true);
	return sizes(page);
}

/** Waits for the popover's entrance to finish, so a screenshot shows it at rest. */
const entered = (dialog: ReturnType<ReturnType<Page['frameLocator']>['locator']>) =>
	dialog.evaluate((element) =>
		Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished))
	);

/** Whether the floating popover's content sits wholly inside the frame's viewport. */
const floatingInside = (page: Page) =>
	partFrame(page).evaluate(() => {
		const content = document.querySelector('[data-knead="portal"] [data-part="content"]');
		if (!content) return false;
		const box = content.getBoundingClientRect();
		return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight;
	});

for (const host of ['chatgpt', 'codex', 'bare'] as const) {
	test(`${host}, full screen: the popover floats inside the frame, which grows to hold it and shrinks back`, async ({
		page
	}) => {
		const frame = await openPart(page, `host=${host}&mode=fullscreen`);
		await show(page, 'popover', 'popover');
		await expect(frame.getByRole('region', { name: 'Popover' })).toBeVisible();
		await expect(frame.locator('[data-knead="popover"]')).toHaveAttribute(
			'data-placement',
			'floating'
		);
		await expect(frame.locator('[data-field="popover-placement"]')).toHaveText(
			'Here it floats over the card.'
		);
		// Closed until pressed: nothing opened on its own.
		await expect(frame.getByRole('dialog')).toHaveCount(0);
		const closed = await settled(page);
		expect(closed.document).toBeGreaterThan(0);

		await frame.getByRole('button', { name: 'Show the popover' }).click();
		const dialog = frame.locator('[data-knead="portal"]').getByRole('dialog', {
			name: 'A Knead popover'
		});
		await expect(dialog).toBeVisible();
		const open = await settled(page, closed.document);
		expect(open.document).toBeGreaterThan(closed.document);
		await expect.poll(() => floatingInside(page)).toBe(true);
		// Opened below its trigger: the frame grew rather than the popover flipping above.
		const placement = await partFrame(page).evaluate(() => {
			const content = document.querySelector('[data-knead="portal"] [data-part="content"]')!;
			const trigger = document.querySelector('[data-knead="popover"] [data-knead="button"]')!;
			return {
				top: content.getBoundingClientRect().top,
				triggerBottom: trigger.getBoundingClientRect().bottom
			};
		});
		expect(placement.top).toBeGreaterThanOrEqual(placement.triggerBottom);
		if (host === 'chatgpt') {
			await entered(dialog);
			await page.screenshot({ path: path.join(evidence, 'part-popover-open-chatgpt.png') });
		}

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		const shut = await settled(page, open.document);
		expect(shut.document).toBe(closed.document);
	});
}

for (const query of ['host=claude', 'host=codex', 'host=chatgpt&mode=inline&modes=inline'])
	test(`${query}: in a card the popover opens inline and the frame grows with it`, async ({
		page
	}) => {
		const frame = await openPart(page, query);
		await show(page, 'popover', 'popover');
		const root = frame.locator('[data-knead="popover"]');
		await expect(root).toHaveAttribute('data-placement', 'inline');
		await expect(frame.locator('[data-field="popover-placement"]')).toHaveText(
			"This view can't hold floating panels, so it opens inline, after its button."
		);
		const closed = await settled(page);

		await frame.getByRole('button', { name: 'Show the popover' }).click();
		const dialog = root.getByRole('dialog', { name: 'A Knead popover' });
		await expect(dialog).toBeVisible();
		await expect(frame.locator('[data-knead="portal"] *')).toHaveCount(0);
		const open = await settled(page, closed.document);
		expect(open.document).toBeGreaterThan(closed.document);
		await entered(dialog);
		if (query === 'host=claude')
			await page.screenshot({ path: path.join(evidence, 'part-popover-open-claude.png') });

		await frame.getByRole('button', { name: 'Close' }).click();
		await expect(dialog).toBeHidden();
		expect((await settled(page, open.document)).document).toBe(closed.document);
	});

test('the Button card shows each variant, size and state', async ({ page }) => {
	const frame = await openPart(page, 'host=codex');
	await show(page, 'button', 'button');
	await expect(frame.getByRole('region', { name: 'Button' })).toBeVisible();
	for (const [group, names] of [
		['Variants', ['Primary', 'Secondary', 'Quiet']],
		['Sizes', ['Small', 'Medium', 'Large']],
		['States', ['Disabled', 'Busy']]
	] as const) {
		const buttons = frame.getByRole('group', { name: group }).getByRole('button');
		await expect(buttons).toHaveText([...names]);
	}
	await expect(frame.getByRole('button', { name: 'Disabled' })).toBeDisabled();
	await expect(frame.getByRole('button', { name: 'Busy' })).toHaveAttribute('aria-busy', 'true');
	for (const [name, size] of [
		['Small', 'sm'],
		['Medium', 'md'],
		['Large', 'lg']
	])
		await expect(frame.getByRole('button', { name })).toHaveAttribute('data-size', size);
	await settled(page);
});

test('the Card card shows a plain card with two actions, a toned one and a tinted one', async ({
	page
}) => {
	const frame = await openPart(page, 'host=codex');
	await show(page, 'card', 'card');
	const plain = frame.getByRole('region', { name: 'A plain card' });
	await expect(plain).toBeVisible();
	await expect(plain).toContainText('Updated just now');
	await expect(plain.getByRole('button')).toHaveText(['Open', 'Dismiss']);
	const toned = frame.getByRole('region', { name: 'A card with a tone' });
	await expect(toned).toHaveAttribute('data-tone', 'success');
	await expect(toned).toHaveAttribute('data-tint', 'header');
	await expect(toned).toContainText('Good');
	const tinted = frame.getByRole('region', { name: 'A tinted card' });
	await expect(tinted).toHaveAttribute('data-tint', 'card');
	await settled(page);
});

test('the input names the part before any result arrives', async ({ page }) => {
	const frame = await openPart(page, 'host=codex');
	await show(page, 'card', null, true);
	await expect(frame.getByRole('region', { name: 'A plain card' })).toBeVisible();
	await settled(page);
});

test('a name Knead lacks: the card lists the parts', async ({ page }) => {
	const frame = await openPart(page, 'host=claude');
	await show(page, 'slider', null);
	const list = frame.getByRole('region', { name: "Knead's parts" });
	await expect(list).toContainText('Knead has no part called "slider". It has:');
	await expect(list.getByRole('listitem')).toHaveText(['Button', 'Card', 'Popover']);
	await settled(page);
});

test('before any tool event: a labelled skeleton, and a height above 0', async ({ page }) => {
	const frame = await openPart(page, 'host=codex');
	await expect(frame.getByRole('status')).toHaveText('Loading the Knead part');
	const now = await settled(page);
	expect(now.reported).toBeGreaterThan(0);
});

test('a cancelled call says so', async ({ page }) => {
	const frame = await openPart(page, 'host=codex');
	await page.evaluate(() => window.harness.toolCancelled('the user stopped it'));
	await expect(
		frame.getByText("The call was cancelled, so there's no part to show.")
	).toBeVisible();
});

test('with no host: the list of parts', async ({ page }) => {
	await page.goto(`${origin}/part/index.html`);
	const list = page.getByRole('region', { name: "Knead's parts" });
	await expect(list).toContainText('Knead can show these parts as a card:');
	await expect(list.getByRole('listitem')).toHaveText(['Button', 'Card', 'Popover']);
});

test('the content ends at least the bottom inset above the frame’s bottom', async ({ page }) => {
	const frame = await openPart(page, 'host=codex&inset=60');
	await show(page, 'button', 'button');
	await expect(frame.getByRole('button', { name: 'Busy' })).toBeVisible();
	const { document: height } = await settled(page);
	const end = await partFrame(page).evaluate(() => {
		const root = document.querySelector<HTMLElement>('[data-part-root]')!;
		return Math.max(...[...root.children].map((child) => child.getBoundingClientRect().bottom));
	});
	expect(end).toBeLessThanOrEqual(height - 60);
});

test('the card follows the host theme live, and each part in light and dark', async ({ page }) => {
	for (const part of parts) {
		const frame = await openPart(page, 'host=chatgpt&mode=inline&modes=inline&theme=dark');
		await show(page, part, part);
		const theme = frame.locator('[data-knead-theme]').first();
		await expect(theme).toHaveAttribute('data-mode', 'dark');
		await settled(page);
		await page.locator('#frame').screenshot({ path: path.join(evidence, `part-${part}-dark.png`) });

		await page.evaluate(() => window.harness.update({ theme: 'light' }));
		await expect(theme).toHaveAttribute('data-mode', 'light');
		await settled(page);
		await page
			.locator('#frame')
			.screenshot({ path: path.join(evidence, `part-${part}-light.png`) });
	}
});
