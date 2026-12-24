import { test, expect, type Locator, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

// Core's Icon on /consumer/icon, which uses only the built package (@kneadui/core/icon) with
// Lucide and Moving Icons imported one icon at a time: silent unless labelled, and an animated
// icon plays on its control's hover and keyboard focus only while the motion policy is full.

type Preference = 'system' | 'reduced' | 'none';

interface IconProbe {
	frames(count?: number): Promise<void>;
	running(root: Element): number;
	setPreference(value: Preference): void;
}

declare global {
	interface Window {
		kneadIcon: IconProbe;
	}
}

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
	errors = [];
	onPageError(page, (message) => errors.push(message));
	page.on('console', (message) => {
		if (message.type() === 'error' || /hydration/i.test(message.text())) {
			errors.push(message.text());
		}
	});
	await page.addInitScript(() => {
		const frames = (count = 2) =>
			new Promise<void>((resolve) => {
				const step = (left: number) =>
					left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
				step(count);
			});
		window.kneadIcon = {
			frames,
			running: (root) =>
				root
					.getAnimations({ subtree: true })
					.filter((animation) => animation.playState === 'running').length,
			// Changes the preference from script, so the pointer stays where it is.
			setPreference(value) {
				const select = document.querySelector<HTMLSelectElement>('#motion-preference');
				if (!select) throw new Error('No motion preference select.');
				select.value = value;
				select.dispatchEvent(new Event('change', { bubbles: true }));
			}
		};
	});
});

test.afterEach(() => {
	expect(errors, 'console errors').toEqual([]);
});

async function open(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
	await page.emulateMedia({ reducedMotion });
	await page.goto('/consumer/icon');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	// The played-from-code bell rings once on load; let it finish so nothing else is running.
	await page.waitForTimeout(1300);
}

async function choose(page: Page, preference: Preference) {
	await page.evaluate((value) => window.kneadIcon.setPreference(value), preference);
	await expect(page.locator('main [data-knead-theme]').first()).toHaveAttribute(
		'data-motion',
		preference === 'system' ? /full|reduced/ : preference
	);
}

const iconIn = (control: Locator) => control.locator('[data-knead="icon"]');

/** Running animations in an icon, `count` frames after the last change. */
const running = (icon: Locator, count = 2) =>
	icon.evaluate(async (root, frames) => {
		await window.kneadIcon.frames(frames);
		return window.kneadIcon.running(root);
	}, count);

/** The computed animation-name of every element inside the icon. */
const animationNames = (icon: Locator) =>
	icon.evaluate((root) => [
		...new Set([...root.querySelectorAll('*')].map((node) => getComputedStyle(node).animationName))
	]);

async function parkPointer(page: Page) {
	await page.mouse.move(2, 2);
}

/** Keyboard focus onto the Alerts button: Tab from the control before it. */
async function tabOntoAlerts(page: Page) {
	await page.getByTestId('unmount-toggle').focus();
	await page.keyboard.press('Tab');
	await expect(page.getByTestId('alerts')).toBeFocused();
	expect(await page.getByTestId('alerts').evaluate((node) => node.matches(':focus-visible'))).toBe(
		true
	);
}

test('a decorative icon is absent from the accessibility tree', async ({ page }) => {
	await open(page);
	const region = page.getByRole('region', { name: 'Decorative' });
	await expect(region.getByRole('img')).toHaveCount(0);
	expect(await region.ariaSnapshot()).toBe('- region "Decorative"');
	await expect(iconIn(region)).toHaveAttribute('aria-hidden', 'true');
	await expect(iconIn(region)).not.toHaveAttribute('role', /.*/);
});

test('a labelled icon is read once, by its label, never by its file name', async ({ page }) => {
	await open(page);
	const region = page.getByRole('region', { name: 'Labelled' });
	await expect(region.getByRole('img')).toHaveCount(1);
	await expect(region.getByRole('img', { name: 'Alerts', exact: true })).toBeVisible();
	await expect(page.getByRole('img', { name: 'bell' })).toHaveCount(0);
	const snapshot = await region.ariaSnapshot();
	expect(snapshot).toContain('img "Alerts"');
	// "Labelled" itself holds the letters, so match the word.
	expect(snapshot).not.toMatch(/\bbell\b/i);
});

test('inside a named button the icon is silent: the button is "Alerts" with no img', async ({
	page
}) => {
	await open(page);
	const button = page.getByRole('button', { name: 'Alerts', exact: true });
	await expect(button).toBeVisible();
	await expect(button.getByRole('img')).toHaveCount(0);
	expect(await page.getByRole('region', { name: 'In a button', exact: true }).ariaSnapshot()).toBe(
		'- region "In a button":\n  - button "Alerts"'
	);
});

test('the icon box is exactly its size', async ({ page }) => {
	await open(page);
	for (const id of ['alerts', 'pin']) {
		const box = await iconIn(page.getByTestId(id)).boundingBox();
		expect(box, id).toMatchObject({ width: 20, height: 20 });
	}
});

test('full: hovering the button plays the icon once, then it ends; nothing loops', async ({
	page
}) => {
	await open(page);
	const icon = iconIn(page.getByTestId('alerts'));
	expect(await running(icon)).toBe(0);
	await page.getByTestId('alerts').hover();
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
	// Bell rings for 1.1s, then everything ends, though the pointer stays.
	await expect.poll(() => running(icon, 1), { timeout: 3000 }).toBe(0);
	await page.waitForTimeout(400);
	expect(await running(icon)).toBe(0);
	// Pointer focus on the hovered button (a click, no :focus-visible) doesn't play it again.
	await page.mouse.down();
	await page.mouse.up();
	await expect(page.getByTestId('alerts')).toBeFocused();
	expect(await page.getByTestId('alerts').evaluate((node) => node.matches(':focus-visible'))).toBe(
		false
	);
	expect(await running(icon, 3)).toBe(0);
	// Leaving and coming back plays it again.
	await parkPointer(page);
	await page.getByTestId('alerts').hover();
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
});

test('full: keyboard focus plays the icon', async ({ page }) => {
	await open(page);
	await parkPointer(page);
	const icon = iconIn(page.getByTestId('alerts'));
	await tabOntoAlerts(page);
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
	await expect.poll(() => running(icon, 1), { timeout: 3000 }).toBe(0);
});

test('a forwards-filled icon (plus) plays, ends and plays again on a second hover', async ({
	page
}) => {
	await open(page);
	const add = page.getByTestId('add');
	const icon = iconIn(add);
	const held = () => icon.evaluate((root) => root.getAnimations({ subtree: true }).length);
	await add.hover();
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
	// Its keyframes fill forwards, so they stay in getAnimations until the play itself ends.
	await expect.poll(held, { timeout: 3000 }).toBe(0);
	await parkPointer(page);
	await add.hover();
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
	await expect.poll(held, { timeout: 3000 }).toBe(0);
});

test('a still Lucide icon never moves and gets no animate attribute', async ({ page }) => {
	await open(page);
	const pin = page.getByTestId('pin');
	const icon = iconIn(pin);
	await pin.hover();
	expect(await running(icon, 4)).toBe(0);
	await pin.focus();
	expect(await running(icon, 4)).toBe(0);
	await expect(icon.locator('svg')).not.toHaveAttribute('animate', /.*/);
	await expect(icon.locator('svg')).toHaveAttribute('aria-hidden', 'true');
});

for (const [name, setup] of [
	['provider reduced', async (page: Page) => (await open(page), await choose(page, 'reduced'))],
	['provider none', async (page: Page) => (await open(page), await choose(page, 'none'))],
	['OS reduce under system', async (page: Page) => open(page, 'reduce')]
] as const) {
	test(`${name}: hover and keyboard focus leave the icon still`, async ({ page }) => {
		await setup(page);
		const icon = iconIn(page.getByTestId('alerts'));
		await expect(icon).toHaveAttribute('data-motion', /reduced|none/);
		await page.getByTestId('alerts').hover();
		expect(await running(icon, 4)).toBe(0);
		expect(await animationNames(icon)).toEqual(['none']);
		await parkPointer(page);
		await tabOntoAlerts(page);
		expect(await running(icon, 4)).toBe(0);
		expect(await animationNames(icon)).toEqual(['none']);
		// Played from code, still gated by the policy.
		const fromCode = page.getByTestId('from-code').locator('[data-knead="icon"]');
		expect(await animationNames(fromCode)).toEqual(['none']);
	});
}

test('under reduced, any animation inside the icon is stopped', async ({ page }) => {
	await open(page);
	await choose(page, 'reduced');
	const icon = iconIn(page.getByTestId('alerts'));
	// An animation the icon set might start on its own, outside Icon's gate.
	const count = await icon.evaluate(async (root) => {
		const style = document.createElement('style');
		style.textContent =
			'@keyframes knead-test-spin { to { transform: rotate(1turn); } } .knead-test-spin { animation: knead-test-spin 1s infinite; }';
		document.head.append(style);
		root.querySelector('svg')!.classList.add('knead-test-spin');
		await window.kneadIcon.frames(2);
		const name = getComputedStyle(root.querySelector('svg')!).animationName;
		return { running: window.kneadIcon.running(root), name };
	});
	expect(count).toEqual({ running: 0, name: 'none' });
});

test('tightening mid-play stops the icon by the next frame', async ({ page }) => {
	await open(page);
	const icon = iconIn(page.getByTestId('alerts'));
	await page.getByTestId('alerts').hover();
	await expect.poll(() => running(icon, 1), { timeout: 1000 }).toBeGreaterThan(0);
	await page.evaluate(() => window.kneadIcon.setPreference('none'));
	expect(await running(icon, 1)).toBe(0);
	expect(await animationNames(icon)).toEqual(['none']);
});

test('unmounting a playing icon leaves no error', async ({ page }) => {
	await open(page);
	const target = page.getByTestId('unmount-target');
	await target.hover();
	await expect.poll(() => running(iconIn(target), 1), { timeout: 1000 }).toBeGreaterThan(0);
	await page.getByTestId('unmount-toggle').evaluate((button) => (button as HTMLElement).click());
	await expect(target).toHaveCount(0);
	await page.waitForTimeout(1500);
	await page.getByTestId('unmount-toggle').evaluate((button) => (button as HTMLElement).click());
	await expect(target).toHaveCount(1);
});
