// Popover (AD-6, AD-14). /consumer/popover renders the built @kneadui/core/popover under
// each stub host: it floats into the Knead root's one portal target where the host allows floating
// panels, and sits inline after its trigger where the host forbids them or doesn't say. Portaled
// content carries its own provider's scope, keeps clear of the host's bottom inset, and holds still
// under a restricting motion policy.
import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { onPageError } from '../page-errors.ts';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
	pageErrors = [];
	onPageError(page, (message) => pageErrors.push(message));
	await page.setViewportSize({ width: 1280, height: 900 });
});

test.afterEach(() => {
	expect(pageErrors).toEqual([]);
});

async function open(page: Page, query: string) {
	await page.goto(`/consumer/popover?${query}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const trigger = (page: Page, name = 'Show details') =>
	page.getByRole('button', { name, exact: true });
const portal = (page: Page) => page.locator('[data-knead="portal"]');
const popoverRoot = (page: Page, name = 'Show details') =>
	page.locator('[data-knead="popover"]').filter({ has: trigger(page, name) });
const openChanges = (page: Page) => page.locator('[data-log="open-change"] li');

/** Waits until the element's entrance has finished, so axe reads its resting colours. */
const settled = (locator: Locator) =>
	expect.poll(() => locator.evaluate((element) => element.getAnimations().length)).toBe(0);

/** Whether focus is inside the element. */
const holdsFocus = (locator: Locator) =>
	locator.evaluate((element) => element.contains(document.activeElement));

test('the sub-path Popover is the root entry component, and ref is its root', async ({ page }) => {
	await open(page, 'host=chatgpt');
	await expect(page.getByTestId('same-popover')).toHaveText('Same Popover: true');
	await expect(page.getByTestId('popover-ref')).toHaveText('Popover ref: popover');
	// The Knead root renders the one portal target, as its last child, out of layout.
	await expect(portal(page)).toHaveCount(1);
	const target = await portal(page).evaluate((element) => ({
		display: getComputedStyle(element).display,
		last: element.parentElement?.lastElementChild === element,
		inRoot: element.parentElement?.matches('[data-knead-theme]') ?? false,
		empty: element.childElementCount === 0
	}));
	expect(target).toEqual({ display: 'contents', last: true, inRoot: true, empty: true });
});

test('chatgpt: it floats in the portal target, opens from the keyboard and closes every way', async ({
	page
}) => {
	await open(page, 'host=chatgpt');
	const button = trigger(page);
	await expect(popoverRoot(page)).toHaveAttribute('data-placement', 'floating');
	await expect(popoverRoot(page)).toHaveAttribute('data-state', 'closed');
	await expect(button).toHaveAttribute('aria-haspopup', 'dialog');
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(button).toHaveAttribute('data-knead', 'button');

	await button.focus();
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('dialog', { name: 'Order details' });
	await expect(dialog).toBeVisible();
	await expect(portal(page).getByRole('dialog', { name: 'Order details' })).toBeVisible();
	await expect(popoverRoot(page)).toHaveAttribute('data-state', 'open');
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await expect(button).toHaveAttribute('aria-controls', (await dialog.getAttribute('id'))!);
	await expect.poll(() => holdsFocus(dialog)).toBe(true);
	await expect(dialog).toHaveAttribute('data-part', 'content');
	await expect(dialog).toMatchAriaSnapshot(`
		- dialog "Order details":
		  - heading "Order details" [level=2]
		  - paragraph: Three fictional items, ready on Thursday.
		  - text: Note
		  - textbox "Note"
		  - button "Close"
	`);
	// Positioned by Bits, through its floating wrapper.
	const position = await dialog.evaluate(
		(element) => getComputedStyle(element.parentElement!).position
	);
	expect(['fixed', 'absolute']).toContain(position);

	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(button).toBeFocused();
	await expect(button).toHaveAttribute('aria-expanded', 'false');

	await page.keyboard.press('Space');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(button).toBeFocused();

	await button.click();
	await expect(dialog).toBeVisible();
	await page.getByRole('heading', { name: 'Popover', level: 1 }).click();
	await expect(dialog).toBeHidden();
	await expect(portal(page).locator('*')).toHaveCount(0);

	await expect(openChanges(page)).toHaveText([
		'open',
		'closed',
		'open',
		'closed',
		'open',
		'closed'
	]);
});

for (const [label, query] of [
	['claude-fullscreen', 'host=claude-fullscreen'],
	['claude-inline', 'host=claude-inline'],
	['codex, an inline card', 'host=codex'],
	['chatgpt with floating panels off', 'host=chatgpt&floating=off']
] as const) {
	test(`${label}: it sits inline after its trigger, in normal flow`, async ({ page }) => {
		await open(page, query);
		const button = trigger(page);
		const root = popoverRoot(page);
		await expect(root).toHaveAttribute('data-placement', 'inline');

		await button.focus();
		await page.keyboard.press('Enter');
		const dialog = root.getByRole('dialog', { name: 'Order details' });
		await expect(dialog).toBeVisible();
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		await expect(portal(page).locator('*')).toHaveCount(0);
		const layout = await dialog.evaluate((element) => {
			const before = element.closest('[data-knead="popover"]')!.querySelector('button')!;
			return {
				position: getComputedStyle(element).position,
				afterTrigger: Boolean(
					before.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
				),
				// Against the fixture's section, which holds the popover's shrink-wrapping root.
				fits:
					element.getBoundingClientRect().right <=
					element.closest('section')!.getBoundingClientRect().right + 0.5
			};
		});
		expect(layout).toEqual({ position: 'static', afterTrigger: true, fits: true });

		// Like a disclosure: focus stays on the trigger, and Tab moves into the content.
		await expect(button).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('textbox', { name: 'Note' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(button).toBeFocused();
		await expect(button).toHaveAttribute('aria-expanded', 'false');

		await button.click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Close' }).click();
		await expect(dialog).toBeHidden();
		await button.click();
		await page.getByRole('heading', { name: 'Popover', level: 1 }).click();
		await expect(dialog).toBeHidden();
		await expect(openChanges(page)).toHaveText([
			'open',
			'closed',
			'open',
			'closed',
			'open',
			'closed'
		]);
	});
}

test('a popover under a nested dark provider portals to the root and keeps dark tokens', async ({
	page
}) => {
	await open(page, 'host=chatgpt');
	await trigger(page, 'Show dark details').click();
	const dialog = portal(page).getByRole('dialog', { name: 'Dark details' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toHaveAttribute('data-knead-theme', '');
	await expect(dialog).toHaveAttribute('data-mode', 'dark');
	const colours = await dialog.evaluate((element) => {
		const nested = document
			.querySelector('[data-fixture="nested"]')!
			.closest<HTMLElement>('[data-knead-theme]')!;
		const root = document.querySelector<HTMLElement>('[data-knead-theme]')!;
		const token = (node: Element) => getComputedStyle(node).getPropertyValue('--knead-text').trim();
		return {
			rootMode: root.dataset.mode,
			content: token(element),
			nested: token(nested),
			root: token(root),
			color: getComputedStyle(element).color,
			nestedColor: getComputedStyle(nested).color
		};
	});
	expect(colours.rootMode).toBe('light');
	expect(colours.content).toBe(colours.nested);
	expect(colours.content).not.toBe(colours.root);
	expect(colours.color).toBe(colours.nestedColor);
});

/** Opens the titled popover from the page and reports the most animations seen running on it. */
/** The most entrance animations running on the content at once, what they change, and how long. */
const runningOnOpen = (page: Page) =>
	page.evaluate(async () => {
		const button = [...document.querySelectorAll('button')].find(
			(element) => element.textContent?.trim() === 'Show details'
		)!;
		button.click();
		let most = 0;
		const properties = new Set<string>();
		let longest = 0;
		for (let frame = 0; frame < 8; frame++) {
			await new Promise(requestAnimationFrame);
			const content = document.querySelector('[data-part="content"]');
			const running = content
				? content.getAnimations().filter((animation) => animation.playState === 'running')
				: [];
			most = Math.max(most, running.length);
			for (const animation of running) {
				const effect = animation.effect as KeyframeEffect;
				longest = Math.max(longest, Number(effect.getComputedTiming().duration));
				for (const frame of effect.getKeyframes())
					for (const key of Object.keys(frame))
						if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key))
							properties.add(key);
			}
		}
		return { most, properties: [...properties].sort(), longest };
	});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`motion=${motion}: the entrance ${motion === 'system' ? 'plays' : motion === 'reduced' ? 'fades in 120ms' : 'holds still'}`, async ({
		page
	}) => {
		await open(page, `host=chatgpt&motion=${motion}`);
		const { most, properties, longest } = await runningOnOpen(page);
		if (motion === 'none') expect(most).toBe(0);
		else expect(most).toBeGreaterThan(0);
		if (motion === 'reduced') {
			// Opacity only, over the 120ms fade: the scale is gone.
			expect(properties).toEqual(['opacity']);
			expect(longest).toBe(120);
		}
		await expect(page.getByRole('dialog', { name: 'Order details' })).toBeVisible();
	});
}

test('chatgpt: a popover near the bottom opens above its trigger, clear of the bottom inset', async ({
	page
}) => {
	await open(page, 'host=chatgpt');
	const button = trigger(page, 'Show low details');
	const box = (await button.boundingBox())!;
	const triggerGap = 900 - (box.y + box.height);
	expect(Math.round(triggerGap)).toBe(250);
	await button.click();
	const dialog = page.getByRole('dialog', { name: 'Low details' });
	await expect(dialog).toBeVisible();
	await settled(dialog);
	const placed = (await dialog.boundingBox())!;
	// The content would fit below the trigger (6 px offset, 8 px padding) without the inset, but
	// not with it, so only the inset makes it open above.
	expect(triggerGap - 6 - placed.height).toBeGreaterThanOrEqual(8);
	expect(triggerGap - 6 - placed.height).toBeLessThan(112 + 8);
	expect(placed.y + placed.height).toBeLessThanOrEqual(box.y);
	expect(900 - (placed.y + placed.height)).toBeGreaterThanOrEqual(112);
});

for (const host of ['telegram', 'plain-web'] as const) {
	test(`${host}: floating panels are allowed, so it floats in the portal target`, async ({
		page
	}) => {
		await open(page, `host=${host}`);
		await expect(popoverRoot(page)).toHaveAttribute('data-placement', 'floating');
		await trigger(page).click();
		await expect(portal(page).getByRole('dialog', { name: 'Order details' })).toBeVisible();
	});
}

test('inside a modal Dialog it floats in place, inside the dialog, and takes focus', async ({
	page
}) => {
	await open(page, 'host=chatgpt');
	await page.getByRole('button', { name: 'Open the dialog' }).click();
	const modal = page.getByRole('dialog', { name: 'Dialog with a popover' });
	await expect(modal).toBeVisible();
	await expect(popoverRoot(page, 'Show dialog details')).toHaveAttribute(
		'data-placement',
		'floating'
	);
	await modal.getByRole('button', { name: 'Show dialog details' }).click();
	const content = modal.getByRole('dialog', { name: 'Dialog details' });
	await expect(content).toBeVisible();
	await expect(
		portal(page).getByRole('dialog', { name: 'Dialog with a popover', exact: true })
	).toBeVisible();
	const position = await content.evaluate(
		(element) => getComputedStyle(element.parentElement!).position
	);
	expect(['fixed', 'absolute']).toContain(position);
	const note = content.getByRole('textbox', { name: 'Dialog note' });
	await note.click();
	await expect(note).toBeFocused();
	await page.keyboard.type('Ready');
	await expect(note).toHaveValue('Ready');
});

test('with no Knead root, it renders in place without an error', async ({ page }) => {
	await open(page, 'host=none&root=none');
	await expect(page.locator('[data-knead-theme]')).toHaveCount(0);
	await expect(portal(page)).toHaveCount(0);
	const root = popoverRoot(page);
	await expect(root).toHaveAttribute('data-placement', 'floating');
	await trigger(page).click();
	const dialog = root.getByRole('dialog', { name: 'Order details' });
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(trigger(page)).toBeFocused();
});

for (const mode of ['light', 'dark'] as const) {
	test(`an open popover has no axe violations (${mode})`, async ({ page }) => {
		await open(page, `host=chatgpt&mode=${mode}`);
		await trigger(page).click();
		await expect(page.getByRole('dialog', { name: 'Order details' })).toBeVisible();
		await settled(page.getByRole('dialog', { name: 'Order details' }));
		const floating = await new AxeBuilder({ page }).analyze();
		expect(floating.violations, `floating ${mode}`).toEqual([]);
		await page.keyboard.press('Escape');

		await open(page, `host=claude-fullscreen&mode=${mode}`);
		await trigger(page).click();
		await expect(page.getByRole('dialog', { name: 'Order details' })).toBeVisible();
		await settled(page.getByRole('dialog', { name: 'Order details' }));
		const inline = await new AxeBuilder({ page }).analyze();
		expect(inline.violations, `inline ${mode}`).toEqual([]);
	});
}
