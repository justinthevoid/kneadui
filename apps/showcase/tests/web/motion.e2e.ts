import { test, expect, type Locator, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

// Core's motion module drives every animation by one policy. These run on /consumer/motion, which
// uses only the built package: parts inside one ThemeProvider, and an island with no provider.

type Preference = 'system' | 'reduced' | 'none';

interface MotionProbe {
	frames(count?: number): Promise<void>;
	running(root: Element): number;
	movements(root: Element): string[];
	moving(element: Element): Promise<boolean>;
	translateX(element: Element): number;
	setPreference(value: Preference): void;
}

declare global {
	interface Window {
		knead: MotionProbe;
		/** Weak references to every run the fixtures' `animate()` calls returned, per scope. */
		kneadMotionRuns?: Record<string, WeakRef<object>[]>;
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
		window.knead = {
			frames,
			// Running animations on root and its subtree, plus NumberFlow's, which live in its shadow root.
			running(root) {
				const own = root
					.getAnimations({ subtree: true })
					.filter((animation) => animation.playState === 'running').length;
				const flows = [...root.querySelectorAll('number-flow-svelte')].flatMap(
					(flow) =>
						flow.shadowRoot
							?.getAnimations()
							.filter((animation) => animation.playState === 'running') ?? []
				).length;
				return own + flows;
			},
			// Running animations that do more than a 120ms (or shorter) fade: reduced allows only those.
			movements(root) {
				const all = [
					...root.getAnimations({ subtree: true }),
					...[...root.querySelectorAll('number-flow-svelte')].flatMap(
						(flow) => flow.shadowRoot?.getAnimations() ?? []
					)
				].filter((animation) => animation.playState === 'running');
				const fade = (animation: Animation) => {
					if (animation instanceof CSSTransition) {
						return (
							animation.transitionProperty === 'opacity' &&
							Number(animation.effect?.getComputedTiming().duration) <= 120
						);
					}
					const effect = animation.effect as KeyframeEffect | null;
					if (!effect || Number(effect.getComputedTiming().duration) > 120) return false;
					const ignore = new Set(['offset', 'computedOffset', 'easing', 'composite']);
					return effect
						.getKeyframes()
						.every((frame) =>
							Object.keys(frame).every((key) => ignore.has(key) || key === 'opacity')
						);
				};
				return all
					.filter((animation) => !fade(animation))
					.map((animation) =>
						animation instanceof CSSTransition
							? `transition ${animation.transitionProperty}`
							: `${animation.constructor.name} ${animation.effect?.getComputedTiming().duration}ms ${JSON.stringify((animation.effect as KeyframeEffect | null)?.getKeyframes()[0] ?? {})}`
					);
			},
			// Motion drives `x` from script, so a moving element changes its transform between frames.
			async moving(element) {
				const before = getComputedStyle(element).transform;
				await frames(3);
				return getComputedStyle(element).transform !== before;
			},
			translateX(element) {
				return new DOMMatrixReadOnly(getComputedStyle(element).transform).m41;
			},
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
	await page.goto('/consumer/motion');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

/** An open Bits Dialog or BottomSheet (a Drawer), and its surface. */
const openOverlay =
	'[data-knead="dialog"][data-state="open"], [data-knead="bottom-sheet"][data-state="open"]';
const overlaySurface =
	'[data-knead="dialog"][data-state="open"] > [data-part="surface"], [data-knead="bottom-sheet"] [data-part="surface"]';

const provider = (page: Page) => page.getByTestId('provided').locator('[data-knead-theme]').first();

async function choose(page: Page, preference: Preference) {
	await page.getByLabel('Motion preference', { exact: true }).selectOption(preference);
}

/** Animations under a locator that do more than a quick fade, two frames after the last change. */
async function movements(locator: Locator) {
	return locator.evaluate(async (root) => {
		await window.knead.frames(2);
		return window.knead.movements(root);
	});
}

/** Running animations under a locator, two frames after the last change. */
async function running(locator: Locator) {
	return locator.evaluate(async (root) => {
		await window.knead.frames(2);
		return window.knead.running(root);
	});
}

const moving = (locator: Locator) => locator.evaluate((element) => window.knead.moving(element));
const translateX = (locator: Locator) =>
	locator.evaluate((element) => window.knead.translateX(element));

// NumberFlow exposes its value through ElementInternals, which Playwright's
// DOM-only accessible-name matcher does not read. Query Chromium's actual AX tree.
async function flowAccessibleValue(page: Page): Promise<string> {
	const session = await page.context().newCDPSession(page);
	try {
		const { root } = await session.send('DOM.getDocument');
		const { nodeId } = await session.send('DOM.querySelector', {
			nodeId: root.nodeId,
			selector: '[data-testid="nested-flow"]'
		});
		const { nodes } = await session.send('Accessibility.getPartialAXTree', {
			nodeId,
			fetchRelatives: false
		});
		return nodes[0]?.name?.value ?? '';
	} finally {
		await session.detach();
	}
}

const transitionProperty = (locator: Locator) =>
	locator.evaluate((element) => getComputedStyle(element).transitionProperty);

/** Parts that move while pressed: [name, test id of the part, what to press]. */
const pressable = (page: Page): [string, Locator, Locator][] => [
	['held press', page.getByTestId('press'), page.getByTestId('press')],
	['chip', page.getByTestId('chip'), page.getByTestId('chip').getByRole('button').first()],
	['segmented control', page.getByTestId('segmented'), page.getByRole('radio', { name: 'Week' })],
	['tabs', page.getByTestId('tabs'), page.getByRole('tab', { name: 'Logs' })]
];

/** Presses and holds the pointer on a locator; release with page.mouse.up(). */
async function hold(page: Page, target: Locator) {
	const box = await target.boundingBox();
	await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await page.mouse.down();
}

/** The latest state each pressable part shows after a press. */
async function expectPressed(page: Page) {
	await expect(page.getByTestId('chip').getByRole('button').first()).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked();
	await expect(page.getByRole('tab', { name: 'Logs' })).toHaveAttribute('aria-selected', 'true');
}

async function setRoot(page: Page, attributes: Record<string, string | null>) {
	await page.evaluate((next) => {
		for (const [name, value] of Object.entries(next)) {
			if (value === null) document.documentElement.removeAttribute(name);
			else document.documentElement.setAttribute(name, value);
		}
	}, attributes);
}

for (const preference of ['reduced', 'none'] as const) {
	test(`${preference} motion ${preference === 'none' ? 'holds every part and engine still' : 'turns every movement into a quick fade'}, final state at once`, async ({
		page
	}) => {
		// None: nothing runs. Reduced: nothing moves; only fades of 120ms or less may run.
		const still = async (where: Locator, name: string) => {
			if (preference === 'none') expect(await running(where), name).toBe(0);
			else expect(await movements(where), name).toEqual([]);
		};
		await open(page);
		await choose(page, preference);
		await expect(provider(page)).toHaveAttribute('data-motion', preference);
		await expect(page.getByTestId('provided-engines')).toHaveAttribute('data-policy', preference);
		const area = page.getByTestId('provided');

		// Pressed and held, then released.
		for (const [name, , target] of pressable(page)) {
			await hold(page, target);
			await still(area, name);
			await page.mouse.up();
			await still(area, `${name} released`);
		}
		await expectPressed(page);

		const triggers: [string, () => Promise<void>][] = [
			['busy ring', () => page.getByTestId('busy').click()],
			['meter fill', () => page.getByTestId('meter-toggle').click()],
			['indeterminate bar', () => page.getByTestId('indeterminate-toggle').click()],
			['skeleton', () => page.getByTestId('skeleton-toggle').click()],
			['disclosure', () => page.getByTestId('disclosure').locator('summary').click()],
			['svelte transition', () => page.getByTestId('provided-fly-toggle').click()],
			['motion', () => page.getByTestId('provided-motion-toggle').click()],
			['waapi', () => page.getByTestId('provided-play-toggle').click()],
			['number flow', () => page.getByTestId('provided-number-toggle').click()]
		];
		for (const [name, trigger] of triggers) {
			await trigger();
			await still(area, name);
		}
		await expect(page.getByTestId('busy')).toHaveAttribute('data-busy', 'true');
		await expect(page.getByTestId('disclosure').locator('details')).toHaveJSProperty('open', true);

		// Final states, at once (after reduced's 120ms fades).
		await page.waitForTimeout(200);
		const meter = await page.getByTestId('meter').evaluate((root) => {
			const fill = root.querySelector('.fill')!.getBoundingClientRect().width;
			const track = root.querySelector('.track')!.getBoundingClientRect().width;
			return Math.round((fill / track) * 100);
		});
		expect(meter).toBe(90);
		const fly = page.getByTestId('provided-fly-box');
		await expect(fly).toBeVisible();
		expect(await translateX(fly)).toBe(0);
		const box = page.getByTestId('provided-motion-box');
		expect(await translateX(box)).toBe(200);
		expect(await moving(box)).toBe(false);
		await expect(box).toHaveAttribute('data-thenable', 'false');
		await expect(page.getByTestId('provided-play-box')).toHaveAttribute('data-played', 'false');

		for (const opener of ['dialog-open', 'sheet-open']) {
			await page.getByTestId(opener).click();
			const surface = page.locator(overlaySurface);
			await expect(surface).toBeVisible();
			await still(area, opener);
			await page.waitForTimeout(200);
			expect(
				await surface.evaluate((node) => [
					getComputedStyle(node).opacity,
					getComputedStyle(node).transform
				])
			).toEqual(['1', 'none']);
			await page.keyboard.press('Escape');
			await expect(page.locator(openOverlay)).toHaveCount(0);
		}
	});
}

test('under full motion the same triggers do animate, so the counts above mean something', async ({
	page
}) => {
	await open(page);
	await expect(provider(page)).toHaveAttribute('data-motion', 'full');
	const area = page.getByTestId('provided');
	for (const [name, part, target] of pressable(page)) {
		await hold(page, target);
		expect(await running(part), name).toBeGreaterThan(0);
		await page.mouse.up();
	}
	const sheetRuns = await page.evaluate(async (selector) => {
		document.querySelector<HTMLElement>('[data-testid="sheet-open"]')!.click();
		let most = 0;
		for (let frame = 0; frame < 4; frame++) {
			await new Promise<unknown>((next) =>
				frame ? requestAnimationFrame(next) : setTimeout(next)
			);
			const sheet = document.querySelector(selector);
			if (sheet) most = Math.max(most, window.knead.running(sheet));
		}
		return most;
	}, openOverlay);
	expect(sheetRuns, 'bottom sheet').toBeGreaterThan(0);
	await page.keyboard.press('Escape');
	await expect(page.locator(openOverlay)).toHaveCount(0);
	const counts = await area.evaluate(async (root) => {
		const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
		const result: Record<string, number> = {};
		// [name, trigger, where it animates]
		for (const [name, selector, target] of [
			['busy', '[data-testid="busy"]', '[data-testid="busy"]'],
			['meter', '[data-testid="meter-toggle"]', '[data-testid="meter"]'],
			['indeterminate', '[data-testid="indeterminate-toggle"]', '[data-testid="progress"]'],
			['skeleton', '[data-testid="skeleton-toggle"]', '[data-testid="skeleton"]'],
			['disclosure', '[data-testid="disclosure"] summary', '[data-testid="disclosure"]'],
			[
				'fly',
				'[data-testid="provided-fly-toggle"]',
				'.stage:has([data-testid="provided-fly-box"])'
			],
			['play', '[data-testid="provided-play-toggle"]', '[data-testid="provided-play-box"]'],
			['number', '[data-testid="provided-number-toggle"]', '[data-testid="provided-number"]']
		]) {
			click(selector);
			await window.knead.frames(3);
			result[name] = window.knead.running(root.querySelector(target)!);
		}
		return result;
	});
	for (const [name, added] of Object.entries(counts)) expect(added, name).toBeGreaterThan(0);
	const box = page.getByTestId('provided-motion-box');
	await page.getByTestId('provided-motion-toggle').click();
	expect(await moving(box)).toBe(true);
});

test('system reduced motion restricts parts and islands alike', async ({ page }) => {
	await open(page, 'reduce');
	await expect(provider(page)).toHaveAttribute('data-motion', 'reduced');
	await expect(page.getByTestId('provided-engines')).toHaveAttribute('data-policy', 'reduced');
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'reduced');
	for (const scope of ['provided', 'island']) {
		await page.getByTestId(`${scope}-fly-toggle`).click();
		await page.getByTestId(`${scope}-motion-toggle`).click();
		await page.getByTestId(`${scope}-play-toggle`).click();
		// The fly fades instead of moving; nothing else runs.
		expect(await movements(page.getByTestId(scope)), scope).toEqual([]);
		expect(await moving(page.getByTestId(`${scope}-motion-box`))).toBe(false);
		// A run that only moves (no opacity) changes at once under reduced.
		await expect(page.getByTestId(`${scope}-play-box`)).toHaveAttribute('data-played', 'false');
	}
	await page.getByTestId('island-disclosure').locator('summary').click();
	expect(await movements(page.getByTestId('island'))).toEqual([]);
});

test('the document root restricts an island, and lifting it replays nothing', async ({ page }) => {
	await open(page);
	const island = page.getByTestId('island');
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'full');
	await setRoot(page, { 'data-knead-theme': '', 'data-motion': 'none' });
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'none');
	// The root caps a provider too: nothing forces full motion.
	await expect(provider(page)).toHaveAttribute('data-motion', 'none');

	await page.getByTestId('island-disclosure').locator('summary').click();
	await page.getByTestId('island-fly-toggle').click();
	await page.getByTestId('island-motion-toggle').click();
	await page.getByTestId('island-play-toggle').click();
	await page.getByTestId('island-number-toggle').click();
	expect(await running(island)).toBe(0);
	const box = page.getByTestId('island-motion-box');
	expect(await translateX(box)).toBe(200);
	expect(await moving(box)).toBe(false);
	await expect(page.getByTestId('island-play-box')).toHaveAttribute('data-played', 'false');

	await setRoot(page, { 'data-motion': null });
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'full');
	expect(await running(island), 'no replay').toBe(0);
	expect(await moving(box), 'no replay').toBe(false);
	expect(await translateX(page.getByTestId('island-fly-box'))).toBe(0);

	// The next change animates.
	await page.getByTestId('island-motion-toggle').click();
	expect(await moving(box)).toBe(true);
	await page.getByTestId('island-play-toggle').click();
	await expect(page.getByTestId('island-play-box')).toHaveAttribute('data-played', 'true');
	await page.getByTestId('island-number-toggle').click();
	expect(await running(page.getByTestId('island-number')), 'island number').toBeGreaterThan(0);
});

test('a root data-motion without data-knead-theme is ignored', async ({ page }) => {
	await open(page);
	await setRoot(page, { 'data-motion': 'none' });
	await page.getByTestId('island-motion-toggle').click();
	expect(await moving(page.getByTestId('island-motion-box'))).toBe(true);
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'full');
	await expect(provider(page)).toHaveAttribute('data-motion', 'full');
	// CSS agrees: the structure rules match only beside the marker.
	expect(await transitionProperty(page.getByTestId('island-fly-toggle'))).toBe('all');
	await setRoot(page, { 'data-knead-theme': '' });
	expect(await transitionProperty(page.getByTestId('island-fly-toggle'))).toBe('none');
	await expect(page.getByTestId('island-engines')).toHaveAttribute('data-policy', 'none');
});

test('tightening the policy mid-run ends every run at its latest target', async ({ page }) => {
	await open(page);
	const area = page.getByTestId('provided');
	const result = await area.evaluate(async (root) => {
		const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
		for (const selector of [
			'[data-testid="disclosure"] summary',
			'[data-testid="provided-fly-toggle"]',
			'[data-testid="provided-motion-toggle"]',
			'[data-testid="provided-play-toggle"]',
			'[data-testid="provided-number-toggle"]',
			'[data-testid="meter-toggle"]',
			'[data-testid="indeterminate-toggle"]',
			'[data-testid="skeleton-toggle"]',
			'[data-testid="busy"]'
		]) {
			click(selector);
		}
		await window.knead.frames(3);
		const box = root.querySelector('[data-testid="provided-motion-box"]')!;
		const before = { running: window.knead.running(root), moving: await window.knead.moving(box) };
		window.knead.setPreference('none');
		await window.knead.frames(4);
		const fly = root.querySelector('[data-testid="provided-fly-box"]')!;
		const meter = root.querySelector('[data-testid="meter"]')!;
		return {
			before,
			after: { running: window.knead.running(root), moving: await window.knead.moving(box) },
			motionX: window.knead.translateX(box),
			fly: [getComputedStyle(fly).opacity, window.knead.translateX(fly)],
			meter: Math.round(
				(meter.querySelector('.fill')!.getBoundingClientRect().width /
					meter.querySelector('.track')!.getBoundingClientRect().width) *
					100
			)
		};
	});
	expect(result.before.running).toBeGreaterThan(0);
	expect(result.before.moving).toBe(true);
	expect(result.after).toEqual({ running: 0, moving: false });
	expect(result.motionX).toBe(200);
	expect(result.fly).toEqual(['1', 0]);
	expect(result.meter).toBe(90);

	// A dialog's entrance, cut short.
	await choose(page, 'system');
	await expect(provider(page)).toHaveAttribute('data-motion', 'full');
	const dialog = await area.evaluate(async (root, selector) => {
		root.querySelector<HTMLElement>('[data-testid="dialog-open"]')!.click();
		await window.knead.frames(2);
		const before = window.knead.running(root);
		window.knead.setPreference('none');
		await window.knead.frames(3);
		const surface = root.querySelector(selector)!;
		return {
			before,
			after: window.knead.running(root),
			opacity: getComputedStyle(surface).opacity,
			transform: getComputedStyle(surface).transform
		};
	}, overlaySurface);
	expect(dialog).toEqual({
		before: dialog.before,
		after: 0,
		opacity: '1',
		transform: 'none'
	});
	expect(dialog.before).toBeGreaterThan(0);
	await page.keyboard.press('Escape');
	await expect(page.locator(openOverlay)).toHaveCount(0);

	// The bottom sheet's entrance, cut short.
	await choose(page, 'system');
	await expect(provider(page)).toHaveAttribute('data-motion', 'full');
	const sheet = await area.evaluate(async (root, selector) => {
		root.querySelector<HTMLElement>('[data-testid="sheet-open"]')!.click();
		await window.knead.frames(2);
		const before = window.knead.running(root);
		window.knead.setPreference('none');
		await window.knead.frames(3);
		const surface = root.querySelector(selector)!;
		return {
			before,
			after: window.knead.running(root),
			opacity: getComputedStyle(surface).opacity,
			transform: getComputedStyle(surface).transform
		};
	}, overlaySurface);
	expect(sheet.before, 'bottom sheet').toBeGreaterThan(0);
	expect([sheet.after, sheet.opacity, sheet.transform]).toEqual([0, '1', 'none']);
	await page.keyboard.press('Escape');
	await expect(page.locator(openOverlay)).toHaveCount(0);

	// Held presses, cut short, then released: the latest state, nothing running.
	for (const [name, part, target] of pressable(page)) {
		await choose(page, 'system');
		await expect(provider(page)).toHaveAttribute('data-motion', 'full');
		await hold(page, target);
		const held = await part.evaluate(async (root) => {
			await window.knead.frames(2);
			const before = window.knead.running(root);
			window.knead.setPreference('none');
			await window.knead.frames(3);
			return { before, after: window.knead.running(root) };
		});
		expect(held.before, name).toBeGreaterThan(0);
		expect(held.after, name).toBe(0);
		await page.mouse.up();
		expect(await running(part), `${name} released`).toBe(0);
	}
	await expectPressed(page);
	expect(
		await page
			.getByTestId('press')
			.locator('[data-knead="press-visual"]')
			.evaluate((node) => getComputedStyle(node).transform)
	).toBe('none');
});

test('unmounting an animating part mid-run leaves nothing running', async ({ page }) => {
	await open(page);
	const result = await page.getByTestId('provided').evaluate(async (root) => {
		root.querySelector<HTMLElement>('[data-testid="disclosure"] summary')!.click();
		root.querySelector<HTMLElement>('[data-testid="meter-toggle"]')!.click();
		await window.knead.frames(3);
		const before = window.knead.running(root);
		document.querySelector<HTMLElement>('[data-testid="parts-toggle"]')!.click();
		await window.knead.frames(3);
		return {
			before,
			after: window.knead.running(root),
			parts: root.querySelectorAll('[data-testid="meter"], [data-testid="disclosure"]').length
		};
	});
	expect(result.before).toBeGreaterThan(0);
	expect([result.after, result.parts]).toEqual([0, 0]);
	await page.getByTestId('parts-toggle').click();
	await expect(page.getByTestId('disclosure')).toBeVisible();
	expect(await running(page.getByTestId('provided'))).toBe(0);
});

test('reversing in flight ends at the latest target with nothing left running', async ({
	page
}) => {
	await open(page);
	const area = page.getByTestId('provided');
	// Disclosure closed mid-entrance.
	const disclosure = await area.evaluate(async (root) => {
		const summary = root.querySelector<HTMLElement>('[data-testid="disclosure"] summary')!;
		summary.click();
		await window.knead.frames(2);
		const during = window.knead.running(root);
		summary.click();
		await window.knead.frames(2);
		// The entrance is a script run, and closing ends it. The chevron's CSS transition turning
		// back to rest may still run: with the house ease it has turned far enough in two frames
		// that the browser's reversal takes a few frames more.
		const after = root
			.getAnimations({ subtree: true })
			.filter((animation) => animation.playState === 'running')
			.filter((animation) => !(animation instanceof CSSTransition)).length;
		return { during, after };
	});
	expect(disclosure.during).toBeGreaterThan(0);
	expect(disclosure.after).toBe(0);
	await expect(page.getByTestId('disclosure').locator('details')).toHaveJSProperty('open', false);

	// Meter changed back, Svelte transition reversed, Motion retargeted, WAAPI replaced, NumberFlow
	// changed back: all mid-run.
	await area.evaluate(async (root) => {
		const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
		const all = [
			'[data-testid="meter-toggle"]',
			'[data-testid="provided-fly-toggle"]',
			'[data-testid="provided-motion-toggle"]',
			'[data-testid="provided-play-toggle"]',
			'[data-testid="provided-number-toggle"]'
		];
		for (const selector of all) click(selector);
		await new Promise((resolve) => setTimeout(resolve, 300));
		for (const selector of all) click(selector);
	});
	const play = page.getByTestId('provided-play-box');
	// The latest request wins: one run on the replayed element, not two.
	expect(
		await play.evaluate(
			(node) => node.getAnimations().filter((animation) => animation.playState === 'running').length
		)
	).toBe(1);
	await page.waitForTimeout(1800);
	expect(await running(area)).toBe(0);
	await expect(page.getByTestId('provided-fly-box')).toHaveCount(0);
	const box = page.getByTestId('provided-motion-box');
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(0);
	expect(
		await page.getByTestId('meter').evaluate((root) => {
			const fill = root.querySelector('.fill')!.getBoundingClientRect().width;
			const track = root.querySelector('.track')!.getBoundingClientRect().width;
			return Math.round((fill / track) * 100);
		})
	).toBe(20);
});

test('unmounting mid-run leaves nothing running and logs no error', async ({ page }) => {
	await open(page);
	const main = page.locator('main');
	const result = await main.evaluate(async (root) => {
		const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
		for (const scope of ['provided', 'island']) {
			click(`[data-testid="${scope}-fly-toggle"]`);
			click(`[data-testid="${scope}-motion-toggle"]`);
			click(`[data-testid="${scope}-play-toggle"]`);
		}
		click('[data-testid="provided-number-toggle"]');
		await window.knead.frames(3);
		const before = window.knead.running(root);
		click('[data-testid="engines-toggle"]');
		await window.knead.frames(3);
		return {
			before,
			after: window.knead.running(root),
			fixtures: root.querySelectorAll('[data-testid$="-engines"]').length
		};
	});
	expect(result.before).toBeGreaterThan(0);
	expect(result).toEqual({ before: result.before, after: 0, fixtures: 0 });
	// Remounting starts at rest.
	await page.getByTestId('engines-toggle').click();
	await expect(page.getByTestId('provided-engines')).toHaveAttribute('data-policy', 'full');
	expect(await running(main)).toBe(0);
});

test('nothing the module returns offers a success signal', async ({ page }) => {
	await open(page);
	await page.getByTestId('provided-motion-toggle').click();
	await expect(page.getByTestId('provided-motion-box')).toHaveAttribute('data-thenable', 'false');
	await page.getByTestId('provided-play-toggle').click();
	await expect(page.getByTestId('provided-play-box')).toHaveAttribute('data-played', 'true');
	await expect(page.getByTestId('provided-play-box')).toHaveAttribute('data-thenable', 'false');
	await choose(page, 'none');
	await page.getByTestId('provided-motion-toggle').click();
	await expect(page.getByTestId('provided-motion-box')).toHaveAttribute('data-thenable', 'false');
});

test('a zero duration or an invalid easing plays nothing and leaves the final state', async ({
	page
}) => {
	await open(page);
	const timing = page.getByTestId('provided-play-timing');
	const box = page.getByTestId('provided-play-box');
	for (const value of ['zero', 'bad-easing']) {
		await timing.selectOption(value);
		await page.getByTestId('provided-play-toggle').click();
		await expect(box).toHaveAttribute('data-played', 'false');
		expect(await running(box), value).toBe(0);
		expect(await translateX(box)).toBe(0);
	}
	await timing.selectOption('normal');
	await page.getByTestId('provided-play-toggle').click();
	await expect(box).toHaveAttribute('data-played', 'true');
});

test('retargeting a Motion run many times keeps no replaced run reachable', async ({ page }) => {
	await open(page);
	const box = page.getByTestId('provided-motion-box');
	await page.evaluate(async () => {
		const toggle = document.querySelector<HTMLElement>('[data-testid="provided-motion-toggle"]')!;
		for (let step = 0; step < 20; step++) {
			toggle.click();
			await new Promise((resolve) => setTimeout(resolve, 60));
		}
	});
	await page.waitForTimeout(2500);
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(Number(await box.getAttribute('data-target')));
	for (let pass = 0; pass < 3; pass++) await page.requestGC();
	const runs = await page.evaluate(() => {
		const refs = window.kneadMotionRuns?.provided ?? [];
		return { made: refs.length, reachable: refs.filter((ref) => ref.deref()).length };
	});
	expect(runs).toEqual({ made: 20, reachable: 0 });
});

test('a child unmounting mid-run leaves a box it borrowed at its latest target', async ({
	page
}) => {
	await open(page);
	const box = page.getByTestId('borrowed-box');
	await page.getByTestId('borrower-go').click();
	await page.waitForTimeout(500);
	expect(await moving(box), 'moving before the unmount').toBe(true);
	await page.getByTestId('borrower-toggle').click();
	await expect(page.getByTestId('borrower')).toHaveCount(0);
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(200);
	await page.waitForTimeout(600);
	expect(await translateX(box), 'and stays').toBe(200);

	// A run the unmounted child starts later completes at once.
	await page.getByTestId('borrower-late').click();
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(100);
});

test('tightening during a gated transition delay leaves nothing to run later', async ({ page }) => {
	await open(page);
	const result = await page.getByTestId('provided').evaluate(async (root) => {
		const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
		root.querySelector<HTMLElement>('[data-testid="provided-delayed-toggle"]')!.click();
		await wait(100);
		window.knead.setPreference('none');
		await wait(800);
		const box = root.querySelector('[data-testid="provided-delayed-box"]')!;
		return {
			running: box.getAnimations().filter((animation) => animation.playState === 'running').length,
			transform: getComputedStyle(box).transform
		};
	});
	expect(result).toEqual({ running: 0, transform: 'none' });
});

test('a delayed play shows its first keyframe during the delay', async ({ page }) => {
	await open(page);
	const box = page.getByTestId('provided-play-box');
	await page.getByTestId('provided-play-timing').selectOption('delayed');
	await page.getByTestId('provided-play-toggle').click();
	await expect(box).toHaveAttribute('data-played', 'true');
	const x = await box.evaluate(async (element) => {
		await window.knead.frames(2);
		return window.knead.translateX(element);
	});
	expect(x).toBe(120);
});

test('no Motion callback fires, per value or by default, under full or no motion', async ({
	page
}) => {
	await open(page);
	const box = page.getByTestId('provided-callback-box');
	const opacity = () => box.evaluate((element) => getComputedStyle(element).opacity);
	await page.getByTestId('provided-callback-toggle').click();
	expect(await moving(box)).toBe(true);
	await page.waitForTimeout(1700);
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(200);
	expect(await opacity()).toBe('0.6');
	await expect(box).toHaveAttribute('data-callbacks', '0');

	await choose(page, 'none');
	await expect(provider(page)).toHaveAttribute('data-motion', 'none');
	await page.getByTestId('provided-callback-toggle').click();
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(0);
	expect(await opacity()).toBe('1');
	await expect(box).toHaveAttribute('data-callbacks', '0');
});

test('NumberFlow never hands its animation events to the caller', async ({ page }) => {
	await open(page);
	const number = page.getByTestId('provided-number');
	// The mounted element carries the attributes passed.
	expect(
		await page
			.getByTestId('provided-flow')
			.evaluate((element) => [element.localName, element.className])
	).toEqual(['number-flow-svelte', 'flow']);
	await page.getByTestId('provided-number-toggle').click();
	expect(await running(number)).toBeGreaterThan(0);
	await page.waitForTimeout(1700);
	expect(await running(number)).toBe(0);
	await expect(number).toHaveAttribute('data-events', '0');
});

test.describe('with JavaScript off', () => {
	test.use({ javaScriptEnabled: false });

	test('NumberFlow renders a span with only the attributes passed', async ({ page }) => {
		await page.goto('/consumer/motion');
		const span = page.getByTestId('provided-flow');
		await expect(span).toHaveText('120');
		expect(
			await span.evaluate((element) => [
				element.localName,
				...[...element.attributes].map(({ name, value }) => `${name}=${value}`).sort()
			])
		).toEqual(['span', 'class=flow', 'data-fixture=count', 'data-testid=provided-flow']);
	});
});

test('a separately mounted root inside a restricting provider holds still', async ({ page }) => {
	await open(page);
	const nested = page.getByTestId('nested-holder');
	await expect(page.getByTestId('nested-engines')).toHaveAttribute('data-policy', 'full');
	await choose(page, 'none');
	await expect(provider(page)).toHaveAttribute('data-motion', 'none');
	// It has no provider context; only the provider's element restricts it.
	await expect(page.getByTestId('nested-engines')).toHaveAttribute('data-policy', 'full');
	await page.getByTestId('nested-fly-toggle').click();
	await page.getByTestId('nested-motion-toggle').click();
	await page.getByTestId('nested-play-toggle').click();
	expect(await running(nested)).toBe(0);
	const box = page.getByTestId('nested-motion-box');
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(200);
	await expect(page.getByTestId('nested-play-box')).toHaveAttribute('data-played', 'false');
	const fly = page.getByTestId('nested-fly-box');
	await expect(fly).toBeVisible();
	expect(await translateX(fly)).toBe(0);

	// Under system motion the same root animates.
	await choose(page, 'system');
	await expect(provider(page)).toHaveAttribute('data-motion', 'full');
	await page.getByTestId('nested-motion-toggle').click();
	expect(await moving(box)).toBe(true);
	await page.getByTestId('nested-play-toggle').click();
	await expect(page.getByTestId('nested-play-box')).toHaveAttribute('data-played', 'true');
	await page.getByTestId('nested-fly-toggle').click();
	expect(await running(nested), 'fly outro').toBeGreaterThan(0);
});

test('settling a run that a later run partly took over leaves the later value', async ({
	page
}) => {
	await open(page);
	const box = page.getByTestId('provided-partial-box');
	const opacity = () => box.evaluate((element) => getComputedStyle(element).opacity);
	await page.getByTestId('provided-partial-go').click();
	await page.waitForTimeout(150);
	await page.getByTestId('provided-partial-fade').click();
	await page.waitForTimeout(500);
	expect(await opacity(), 'the later run owns opacity').toBe('1');
	expect(await moving(box), 'the first run still moves x').toBe(true);
	await choose(page, 'none');
	await expect(provider(page)).toHaveAttribute('data-motion', 'none');
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(200);
	expect(await opacity()).toBe('1');
});

for (const preference of ['reduced', 'none'] as const) {
	test(`cross-root: tightening to ${preference} settles active runs but not an unrelated island`, async ({
		page,
		browserName
	}) => {
		test.skip(browserName !== 'chromium', 'Uses Chrome’s DevTools protocol');
		await open(page);
		const nested = page.getByTestId('nested-holder');
		const number = page.getByTestId('nested-number');
		const box = page.getByTestId('nested-motion-box');
		const unrelated = page.getByTestId('island-motion-box');
		await page.getByTestId('nested-flow').locator('xpath=self::number-flow-svelte').waitFor();
		await page.evaluate(async () => {
			for (const id of [
				'nested-motion-toggle',
				'nested-play-toggle',
				'nested-fly-toggle',
				'nested-number-toggle',
				'island-motion-toggle'
			]) {
				document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!.click();
			}
			await window.knead.frames(3);
		});
		expect(await moving(box), 'nested motion started').toBe(true);
		expect(
			await running(page.getByTestId('nested-play-box')),
			'nested WAAPI started'
		).toBeGreaterThan(0);
		expect(await running(page.getByTestId('nested-fly-box')), 'nested fly started').toBeGreaterThan(
			0
		);
		expect(await running(number), 'nested number started').toBeGreaterThan(0);
		expect(await moving(unrelated), 'unrelated island started').toBe(true);
		await page.evaluate((value) => window.knead.setPreference(value), preference);
		await expect(provider(page)).toHaveAttribute('data-motion', preference);
		await page.evaluate(() => window.knead.frames(4));
		expect(await moving(box), 'nested motion settled').toBe(false);
		expect(await translateX(box)).toBe(200);
		expect(await movements(nested)).toEqual([]);
		if (preference === 'none') expect(await running(nested)).toBe(0);
		expect(await translateX(page.getByTestId('nested-play-box'))).toBe(0);
		expect(await translateX(page.getByTestId('nested-fly-box'))).toBe(0);
		expect(await running(number)).toBe(0);
		expect(await flowAccessibleValue(page)).toBe('98,765');
		expect(await moving(unrelated), 'unrelated island remains active').toBe(true);
		await page
			.getByTestId('nested-number-toggle')
			.evaluate((button: HTMLButtonElement) => button.click());
		expect(await running(number), 'new nested number is still').toBe(0);
		expect(await flowAccessibleValue(page)).toBe('120');
		await expect(number).toHaveAttribute('data-events', '0');
	});
}

test('cross-root: NumberFlow does not roll under an already restrictive DOM ancestor', async ({
	page
}) => {
	await open(page);
	await page.getByTestId('nested-flow').locator('xpath=self::number-flow-svelte').waitFor();
	await choose(page, 'none');
	const number = page.getByTestId('nested-number');
	await page
		.getByTestId('nested-number-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	expect(await running(number)).toBe(0);
	await expect(number).toHaveAttribute('data-events', '0');
});

test('cross-root: moving one active target beneath a restriction leaves its sibling running', async ({
	page
}) => {
	await open(page);
	const box = page.getByTestId('nested-motion-box');
	const sibling = page.getByTestId('nested-play-box');
	await page.evaluate(async () => {
		for (const id of ['nested-motion-toggle', 'nested-play-toggle'])
			document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!.click();
		await window.knead.frames(3);
	});
	expect(await moving(box)).toBe(true);
	expect(await running(sibling)).toBeGreaterThan(0);
	await box.evaluate((node) => {
		const wrapper = document.createElement('div');
		wrapper.dataset.kneadTheme = '';
		wrapper.dataset.motion = 'none';
		wrapper.dataset.testid = 'reparent-restriction';
		node.before(wrapper);
		wrapper.append(node);
	});
	await page.evaluate(() => window.knead.frames(4));
	expect(await moving(box)).toBe(false);
	expect(await translateX(box)).toBe(200);
	expect(await running(sibling)).toBeGreaterThan(0);
	// Motion's zero-duration run can resolve keyframes in its next render batch.
	// Observe the same click and the first two frame boundaries in one browser
	// call, rather than depending on latency between separate Playwright IPCs.
	// The target may be old until that batch, but must never interpolate.
	const witness = await box.evaluate(async (node) => {
		const toggle = document.querySelector<HTMLButtonElement>(
			'[data-testid="nested-motion-toggle"]'
		)!;
		toggle.click();
		const positions = [window.knead.translateX(node)];
		await window.knead.frames(1);
		positions.push(window.knead.translateX(node));
		await window.knead.frames(1);
		positions.push(window.knead.translateX(node));
		return { positions, movements: window.knead.movements(node) };
	});
	expect(witness.positions.every((value) => value === 200 || value === 0)).toBe(true);
	expect(witness.positions.at(-1)).toBe(0);
	expect(witness.movements).toEqual([]);
	await expect(box).toHaveAttribute('data-target', '0');
	expect(await moving(box)).toBe(false);
	await box.evaluate((node) => {
		const wrapper = node.parentElement!;
		wrapper.before(node);
		wrapper.remove();
	});
	expect(await moving(box)).toBe(false);
	await page
		.getByTestId('nested-motion-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	expect(await moving(box)).toBe(true);
});

test('cross-root: a delayed nested transition cannot restart after tightening', async ({
	page
}) => {
	await open(page);
	await page
		.getByTestId('nested-delayed-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	const box = page.getByTestId('nested-delayed-box');
	await expect(box).toBeVisible();
	expect(await running(box), 'delayed transition actually started').toBeGreaterThan(0);
	await page.evaluate(() => window.knead.setPreference('none'));
	await expect(provider(page)).toHaveAttribute('data-motion', 'none');
	await page.waitForTimeout(400);
	expect(await running(box)).toBe(0);
	expect(await translateX(box)).toBe(0);
});

test('cross-root: NumberFlow mounted under no motion starts still and observes later relaxation', async ({
	page
}) => {
	await open(page);
	await choose(page, 'none');
	await page.getByTestId('engines-toggle').click();
	await expect(page.getByTestId('nested-flow')).toHaveCount(0);
	await page.getByTestId('engines-toggle').click();
	await page.getByTestId('nested-flow').locator('xpath=self::number-flow-svelte').waitFor();
	const number = page.getByTestId('nested-number');
	await page
		.getByTestId('nested-number-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	expect(await running(number)).toBe(0);
	await choose(page, 'system');
	expect(await running(number), 'relaxation does not restart').toBe(0);
	await page
		.getByTestId('nested-number-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	expect(await running(number)).toBeGreaterThan(0);
});

test('cross-root: lifting a brief restriction does not restart a previously delayed transition', async ({
	page
}) => {
	await open(page);
	await page
		.getByTestId('nested-delayed-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	const box = page.getByTestId('nested-delayed-box');
	await expect(box).toBeVisible();
	expect(await running(box), 'delayed transition actually started').toBeGreaterThan(0);
	await page.getByTestId('nested-holder').evaluate(async (node) => {
		const outer = node.closest('[data-knead-theme][data-motion]')!;
		outer.setAttribute('data-motion', 'none');
		// Deliver MutationObserver before restoring the ceiling, but before the next frame.
		await Promise.resolve();
		outer.setAttribute('data-motion', 'full');
	});
	await page.waitForTimeout(400);
	expect(await running(box)).toBe(0);
	expect(await translateX(box)).toBe(0);
});

for (const preference of ['reduced', 'none'] as const) {
	test(`restricted Motion ignores nested transition timing under ${preference}`, async ({
		page
	}) => {
		await open(page);
		await choose(page, preference);
		await expect(provider(page)).toHaveAttribute('data-motion', preference);
		const box = page.getByTestId('provided-callback-box');
		const witness = await box.evaluate(async (element) => {
			const toggle = document.querySelector<HTMLButtonElement>(
				'[data-testid="provided-callback-toggle"]'
			)!;
			toggle.click();
			const positions = [window.knead.translateX(element)];
			const opacities = [Number(getComputedStyle(element).opacity)];
			const movements: string[] = [];
			for (let frame = 0; frame < 12; frame++) {
				await window.knead.frames(1);
				positions.push(window.knead.translateX(element));
				opacities.push(Number(getComputedStyle(element).opacity));
				movements.push(...window.knead.movements(element));
			}
			return { positions, opacities, movements };
		});
		expect(
			witness.positions.every((value) => value === 0 || value === 200),
			JSON.stringify(witness)
		).toBe(true);
		expect(witness.positions.at(-1)).toBe(200);
		expect(witness.movements).toEqual([]);
		if (preference === 'none') {
			expect(witness.opacities.every((value) => value === 1 || value === 0.6)).toBe(true);
		}
		await expect(box).toHaveCSS('opacity', '0.6');
		await expect(box).toHaveAttribute('data-callbacks', '0');
	});
}

for (const scope of ['provided', 'nested'] as const) {
	test(`detaching active animation targets releases their runs in ${scope} roots`, async ({
		page
	}) => {
		await open(page);
		const witness = await page.evaluate(async (scope) => {
			const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
			const playBox = find(`${scope}-play-box`);
			const motionBox = find(`${scope}-motion-box`);
			const unrelated = find('island-motion-box');
			const sibling = find(`${scope}-callback-box`);
			find(`${scope}-play-toggle`).click();
			find(`${scope}-motion-toggle`).click();
			find(`${scope}-callback-toggle`).click();
			find('island-motion-toggle').click();
			await window.knead.frames(3);
			const animation = playBox.getAnimations()[0];
			const playBefore = animation?.playState;
			const motionBefore = window.knead.translateX(motionBox);
			const playParent = playBox.parentElement!;
			const motionParent = motionBox.parentElement!;
			// A synchronous remove/reinsert does not detach at observer delivery.
			playBox.remove();
			motionBox.remove();
			playParent.append(playBox);
			motionParent.append(motionBox);
			await window.knead.frames(2);
			const playAfterMove = animation?.playState;
			const motionAfterMove = await window.knead.moving(motionBox);
			playBox.remove();
			motionBox.remove();
			await window.knead.frames(4);
			const playAfter = animation?.playState;
			// Motion may use a WAAPI-backed transform; measure its settled value once
			// the element is connected again, rather than reading detached inline CSS.
			playParent.append(playBox);
			motionParent.append(motionBox);
			await window.knead.frames(2);
			const motionAfter = window.knead.translateX(motionBox);
			await window.knead.frames(4);
			return {
				playBefore,
				playAfter,
				playAfterMove,
				motionAfterMove,
				motionBefore,
				motionAfter,
				motionFinal: window.knead.translateX(motionBox),
				ownerConnected: find(`${scope}-engines`).isConnected,
				unrelatedMoving: await window.knead.moving(unrelated),
				siblingMoving: await window.knead.moving(sibling)
			};
		}, scope);
		expect(witness.playBefore).toBe('running');
		expect(witness.motionBefore).toBeGreaterThan(0);
		expect(witness.motionBefore).toBeLessThan(200);
		expect(witness.ownerConnected).toBe(true);
		expect(witness.unrelatedMoving).toBe(true);
		expect(witness.siblingMoving).toBe(true);
		expect(witness.playAfterMove).toBe('running');
		expect(witness.motionAfterMove).toBe(true);
		expect.soft(witness.playAfter, JSON.stringify(witness)).toBe('idle');
		expect.soft(witness.motionAfter, JSON.stringify(witness)).toBe(200);
		expect(witness.motionFinal).toBe(witness.motionAfter);
	});
}

test('detaching a partly superseded Motion run preserves the latest value for each property', async ({
	page
}) => {
	await open(page);
	const witness = await page.evaluate(async () => {
		const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
		const box = find('nested-partial-box');
		find('nested-partial-go').click();
		await window.knead.frames(3);
		find('nested-partial-fade').click();
		await window.knead.frames(2);
		const before = window.knead.translateX(box);
		const parent = box.parentElement!;
		box.remove();
		await window.knead.frames(4);
		parent.append(box);
		await window.knead.frames(3);
		const after = window.knead.translateX(box);
		const opacity = getComputedStyle(box).opacity;
		await window.knead.frames(4);
		return {
			before,
			after,
			opacity,
			final: window.knead.translateX(box),
			finalOpacity: getComputedStyle(box).opacity
		};
	});
	expect(witness.before).toBeGreaterThan(0);
	expect(witness.before).toBeLessThan(200);
	expect(witness.after, JSON.stringify(witness)).toBe(200);
	expect(witness.opacity).toBe('1');
	expect(witness.final).toBe(200);
	expect(witness.finalOpacity).toBe('1');
});

test('detaching a Motion target immediately after intent settles before it can resume on reconnect', async ({
	page
}) => {
	await open(page);
	const witness = await page.evaluate(async () => {
		const box = document.querySelector<HTMLElement>('[data-testid="nested-motion-box"]')!;
		const button = document.querySelector<HTMLButtonElement>(
			'[data-testid="nested-motion-toggle"]'
		)!;
		const parent = box.parentElement!;
		button.click();
		box.remove();
		await window.knead.frames(4);
		parent.append(box);
		await window.knead.frames(3);
		const after = window.knead.translateX(box);
		await window.knead.frames(4);
		return { after, final: window.knead.translateX(box) };
	});
	expect(witness.after, JSON.stringify(witness)).toBe(200);
	expect(witness.final).toBe(200);
});

test('detaching an endless jiggle stops it and the last ceiling observer disconnects', async ({
	page
}) => {
	await page.addInitScript(() => {
		const original = window.MutationObserver;
		const tracked = new Set<MutationObserver>();
		let peak = 0;
		window.MutationObserver = class extends original {
			override observe(target: Node, options?: MutationObserverInit) {
				super.observe(target, options);
				if (
					target === document &&
					options?.attributeFilter?.includes('data-knead-theme') &&
					options.attributeFilter.includes('data-motion')
				) {
					tracked.add(this);
					peak = Math.max(peak, tracked.size);
				}
			}
			override disconnect() {
				tracked.delete(this);
				super.disconnect();
			}
		};
		Object.defineProperty(window, 'kneadCeilingObserverCount', {
			value: () => ({ active: tracked.size, peak })
		});
	});
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/consumer/motion?lifecycle=1');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const counts = () =>
		page.evaluate(() =>
			(
				window as unknown as { kneadCeilingObserverCount(): { active: number; peak: number } }
			).kneadCeilingObserverCount()
		);
	await expect(
		page.getByTestId('nested-flow').locator('xpath=self::number-flow-svelte')
	).toHaveCount(1);
	await expect.poll(async () => (await counts()).active).toBe(1);
	await page.getByTestId('nested-play-timing').selectOption('jiggle');
	const witness = await page.evaluate(async () => {
		const box = document.querySelector<HTMLElement>('[data-testid="nested-play-box"]')!;
		document.querySelector<HTMLButtonElement>('[data-testid="nested-play-toggle"]')!.click();
		await window.knead.frames(2);
		const animation = box.getAnimations()[0];
		const before = animation?.playState;
		const iterations = animation?.effect?.getTiming().iterations;
		const parent = box.parentElement!;
		box.remove();
		await window.knead.frames(4);
		const after = animation?.playState;
		parent.append(box);
		await window.knead.frames(2);
		return { before, infinite: iterations === Infinity, after, running: window.knead.running(box) };
	});
	expect(witness).toEqual({ before: 'running', infinite: true, after: 'idle', running: 0 });
	for (let cycle = 0; cycle < 3; cycle++) {
		await page.getByTestId('engines-toggle').click();
		await expect(page.getByTestId('nested-engines')).toHaveCount(0);
		await expect.poll(async () => (await counts()).active).toBe(0);
		await page.getByTestId('engines-toggle').click();
		await expect(
			page.getByTestId('nested-flow').locator('xpath=self::number-flow-svelte')
		).toHaveCount(1);
		await expect.poll(async () => (await counts()).active).toBe(1);
	}
	await page.getByTestId('engines-toggle').click();
	await expect.poll(async () => (await counts()).active).toBe(0);
	expect((await counts()).peak).toBe(1);
});

test('an endless animation registered on an already detached target cannot survive reattachment', async ({
	page
}) => {
	await open(page);
	await page.getByTestId('nested-play-timing').selectOption('jiggle');
	const witness = await page.evaluate(async () => {
		const box = document.querySelector<HTMLElement>('[data-testid="nested-play-box"]')!;
		const parent = box.parentElement!;
		box.remove();
		await window.knead.frames(2);
		document.querySelector<HTMLButtonElement>('[data-testid="nested-play-toggle"]')!.click();
		await window.knead.frames(4);
		parent.append(box);
		await window.knead.frames(3);
		return window.knead.running(box);
	});
	expect(witness).toBe(0);
});

test('NumberFlow follows a restriction on its own element rather than only the original parent', async ({
	page,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Uses Chrome’s DevTools protocol');
	await open(page);
	const flow = page.getByTestId('nested-flow');
	const number = page.getByTestId('nested-number');
	await expect.poll(() => flowAccessibleValue(page)).toBe('120');
	await flow.evaluate((node) => {
		const wrapper = document.createElement('div');
		wrapper.dataset.kneadTheme = '';
		wrapper.dataset.motion = 'none';
		node.before(wrapper);
		wrapper.append(node);
	});
	await page.evaluate(() => window.knead.frames(3));
	await page
		.getByTestId('nested-number-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect.poll(() => flowAccessibleValue(page)).toBe('98,765');
	expect(await running(number)).toBe(0);
	await flow.evaluate((node) => {
		const wrapper = node.parentElement!;
		wrapper.before(node);
		wrapper.remove();
	});
	await page.evaluate(() => window.knead.frames(3));
	await page
		.getByTestId('nested-number-toggle')
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect.poll(() => flowAccessibleValue(page)).toBe('120');
	expect(await running(number)).toBeGreaterThan(0);
});

test('a cross-root reduced fade settles when the ancestor tightens to none', async ({ page }) => {
	await open(page);
	await choose(page, 'reduced');
	const witness = await page.evaluate(async () => {
		const holder = document.querySelector<HTMLElement>('[data-testid="nested-holder"]')!;
		const outer = holder.closest('[data-knead-theme][data-motion]')!;
		document.querySelector<HTMLButtonElement>('[data-testid="nested-fly-toggle"]')!.click();
		await window.knead.frames(2);
		const box = holder.querySelector('[data-testid="nested-fly-box"]')!;
		const animations = box.getAnimations().filter((animation) => animation.playState === 'running');
		// Slow the already-started fade so natural completion cannot satisfy this assertion.
		for (const animation of animations) animation.updatePlaybackRate(0.1);
		outer.setAttribute('data-motion', 'none');
		await window.knead.frames(3);
		return {
			before: animations.length,
			after: window.knead.running(box),
			opacity: getComputedStyle(box).opacity
		};
	});
	expect(witness.before).toBeGreaterThan(0);
	expect(witness.after).toBe(0);
	expect(witness.opacity).toBe('1');
});
