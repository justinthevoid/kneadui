// Shared checks for a part's consumer page (/consumer/<part>), so each part tests the
// same things the same way: open the page under a stub host, axe in light and dark, the ARIA
// snapshot, which animations run under each motion setting, and the host's bottom inset.
import { expect, type FileChooser, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { onPageError } from '../page-errors.ts';

/** The viewport every part page opens in: tall enough for the low fixtures' 250 px gap. */
export const viewport = { width: 1280, height: 900 } as const;

/** ChatGPT's stub covers this much of the frame's bottom (its composer). */
export const chatgptInset = 112;

export interface PartQuery {
	/** A stub name (`chatgpt`, `claude-fullscreen`, `codex`, …) or `none` for core's default. */
	host?: string;
	/** Takes floating panels away from the stub. */
	floating?: 'off';
	motion?: 'system' | 'reduced' | 'none';
	mode?: 'light' | 'dark';
}

/** Collects uncaught page errors; expect the list empty after each test. */
export function watchErrors(page: Page): string[] {
	const errors: string[] = [];
	onPageError(page, (message) => errors.push(message));
	return errors;
}

/**
 * Waits until the page has hydrated. A busy PC can take longer over that than an assertion's five
 * seconds, so this has whatever is left of the test's own time.
 */
export const hydrated = (page: Page) =>
	page.locator('main[data-ready="true"]').waitFor({ state: 'attached' });

/** Opens /consumer/<part> with the query and waits until it has hydrated. */
/**
 * The file chooser that `press` opens. Headless Chrome sometimes drops one that comes soon after
 * another, for a bare file input too, so a press that opened nothing is made again.
 */
export async function chooserFrom(page: Page, press: () => Promise<void>): Promise<FileChooser> {
	for (let tries = 0; tries < 5; tries++) {
		const opened = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => undefined);
		await press();
		const chooser = await opened;
		if (chooser) return chooser;
	}
	throw new Error('five presses opened no file chooser');
}

export async function openPart(page: Page, part: string, query: PartQuery = {}) {
	const params = new URLSearchParams(
		Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	await page.goto(`/consumer/${part}?${params}`);
	await hydrated(page);
}

/** The Knead root's one portal target. */
export const portalOf = (page: Page) => page.locator('[data-knead="portal"]');

/** Waits until the element's entrance has finished, so axe and boxes read its resting state. */
export const settled = (locator: Locator) =>
	expect.poll(() => locator.evaluate((element) => element.getAnimations().length)).toBe(0);

/** Axe finds nothing on the page as it stands; `label` names the run in a failure. */
export async function expectNoAxeViolations(page: Page, label: string) {
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations, label).toEqual([]);
}

/**
 * Runs `open` (which opens the part) for each mode and checks axe on the open part in each,
 * after `content` has settled.
 */
export async function expectAxeInModes(
	page: Page,
	part: string,
	query: Omit<PartQuery, 'mode'>,
	open: (page: Page) => Promise<Locator>
) {
	for (const mode of ['light', 'dark'] as const) {
		await openPart(page, part, { ...query, mode });
		const content = await open(page);
		await expect(content).toBeVisible();
		await settled(content);
		await expectNoAxeViolations(page, `${part} ${query.host ?? 'none'} ${mode}`);
	}
}

/** What the animations seen on an element while it opened changed, how many ran, how long. */
export interface Running {
	most: number;
	properties: string[];
	longest: number;
}

/**
 * Clicks the button named `trigger` from inside the page and watches `selector` for a few frames,
 * reporting the running animations on it.
 */
export function runningOnOpen(page: Page, trigger: string, selector: string): Promise<Running> {
	return page.evaluate(
		async ({ trigger, selector }) => {
			const button = [...document.querySelectorAll('button')].find(
				(element) => element.textContent?.trim() === trigger
			)!;
			button.click();
			let most = 0;
			const properties = new Set<string>();
			let longest = 0;
			for (let frame = 0; frame < 9; frame++) {
				// First before any frame: a slow browser can take longer over one than a fade lasts.
				await new Promise<unknown>((next) =>
					frame ? requestAnimationFrame(next) : setTimeout(next)
				);
				const content = document.querySelector(selector);
				const running = content
					? content.getAnimations().filter((animation) => animation.playState === 'running')
					: [];
				most = Math.max(most, running.length);
				for (const animation of running) {
					const effect = animation.effect as KeyframeEffect;
					longest = Math.max(longest, Number(effect.getComputedTiming().duration));
					for (const keyframe of effect.getKeyframes())
						for (const key of Object.keys(keyframe))
							if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key))
								properties.add(key);
				}
			}
			return { most, properties: [...properties].sort(), longest };
		},
		{ trigger, selector }
	);
}

/** The house rule for each motion setting: full plays, reduced fades 120ms, none holds still. */
export function expectMotion(motion: 'system' | 'reduced' | 'none', running: Running) {
	if (motion === 'none') expect(running.most).toBe(0);
	else expect(running.most).toBeGreaterThan(0);
	if (motion === 'reduced') {
		expect(running.properties).toEqual(['opacity']);
		expect(running.longest).toBeLessThanOrEqual(120);
	}
}

/** The element ends at least the host's inset above the viewport's bottom. */
export async function expectClearOfInset(page: Page, locator: Locator, inset = chatgptInset) {
	await settled(locator);
	const box = (await locator.boundingBox())!;
	const height = page.viewportSize()!.height;
	expect(height - (box.y + box.height)).toBeGreaterThanOrEqual(inset);
}

/**
 * The open part's content matches its ARIA snapshot (Playwright's YAML form), so every part states
 * its roles and names the same way, floating or inline.
 */
export async function expectAriaSnapshot(content: Locator, snapshot: string) {
	await expect(content).toBeVisible();
	await expect(content).toMatchAriaSnapshot(snapshot);
}
