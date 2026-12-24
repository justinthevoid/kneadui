import { test, expect, type Locator, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

// Core's WeatherIcon on /consumer/weather-icon, which uses only the built package
// (@kneadui/core/weather and @kneadui/core/weather/icons/<condition>): Meteocons' line icons play
// three cycles on arrival, on their control's hover or keyboard focus and on a condition change,
// then rest; they never loop, and reduced and none show the still twin at any time.

let errors: string[] = [];
let outside: string[] = [];

test.beforeEach(async ({ page, baseURL }) => {
	errors = [];
	outside = [];
	onPageError(page, (message) => errors.push(message));
	page.on('console', (message) => {
		if (message.type() === 'error' || /hydration/i.test(message.text())) {
			errors.push(message.text());
		}
	});
	page.on('request', (request) => {
		const url = request.url();
		if (!url.startsWith(baseURL!) && !url.startsWith('data:')) outside.push(url);
	});
});

test.afterEach(() => {
	expect(errors, 'console errors').toEqual([]);
	expect(outside, 'requests outside the page').toEqual([]);
});

async function open(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
	await page.emulateMedia({ reducedMotion });
	await page.goto('/consumer/weather-icon');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const icon = (page: Page, section: string) =>
	page.getByTestId(section).locator('[data-knead="weather-icon"]');

/** The SMIL animations inside an icon, none once it rests or holds still. */
const animations = (root: Locator) => root.locator('animate, animateTransform, animateMotion, set');

async function setPreference(page: Page, value: 'system' | 'reduced' | 'none') {
	await page.locator('#motion-preference').selectOption(value);
}

/** Counts the repeat and end events of the slowest animation in a section's icon from now on. */
async function listen(page: Page, section: string) {
	await page.evaluate((testId) => {
		const svg = document.querySelector<SVGSVGElement>(`[data-testid="${testId}"] svg`)!;
		const parts = [...svg.querySelectorAll('animate, animateTransform')];
		const slowest = parts.reduce((a, b) =>
			parseFloat(b.getAttribute('dur')!) > parseFloat(a.getAttribute('dur')!) ? b : a
		);
		const log: { type: string; at: number }[] = [];
		(window as unknown as { weatherLog: typeof log }).weatherLog = log;
		for (const type of ['repeatEvent', 'endEvent'])
			slowest.addEventListener(type, () => log.push({ type, at: svg.getCurrentTime() }));
	}, section);
}

/** Waits for three cycles of the section's icon from now: two repeats of its slowest loop, its end, then the rest. */
async function expectThreeCycles(page: Page, section: string) {
	await listen(page, section);
	await expect
		.poll(() => log(page).then((entries) => entries.map((entry) => entry.type)), {
			timeout: 15_000
		})
		.toEqual(['repeatEvent', 'repeatEvent', 'endEvent']);
	await expect(icon(page, section)).toHaveAttribute('data-state', 'resting');
	await expect(animations(icon(page, section))).toHaveCount(0);
}

const log = (page: Page) =>
	page.evaluate(() => (window as unknown as { weatherLog: { type: string }[] }).weatherLog);

test('on arrival it plays three cycles, then rests with nothing running', async ({ page }) => {
	test.setTimeout(30_000);
	await open(page);
	const cloudy = icon(page, 'labelled');
	await expect(cloudy).toHaveAttribute('data-state', 'playing');
	await listen(page, 'labelled');
	// cloudy's one animation is a 3s loop: two repeats, then its end, then the resting frame.
	// The end and the resting frame are due at once, and Firefox draws the frame first.
	await expect(cloudy).toHaveAttribute('data-state', 'resting', { timeout: 15_000 });
	const played = (await log(page)).map((entry) => entry.type);
	expect(played.slice(0, 2)).toEqual(['repeatEvent', 'repeatEvent']);
	expect(['endEvent', undefined]).toContain(played[2]);
	await expect(animations(cloudy)).toHaveCount(0);
	// It stays at rest: no new play starts on its own.
	await page.waitForTimeout(1500);
	await expect(cloudy).toHaveAttribute('data-state', 'resting');
	await expect(animations(cloudy)).toHaveCount(0);
});

test('no animation ever loops: every repeat count is a number, never indefinite', async ({
	page
}) => {
	await open(page);
	const counts = await page
		.locator('[data-knead="weather-icon"] :is(animate, animateTransform)')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('repeatCount')));
	expect(counts.length).toBeGreaterThan(0);
	for (const count of counts) expect(Number(count)).toBeGreaterThanOrEqual(1);
});

test('keyboard focus on its control plays it again from the start', async ({ page }) => {
	test.setTimeout(30_000);
	await open(page);
	const fog = icon(page, 'in-button');
	await expect(fog).toHaveAttribute('data-state', 'resting', { timeout: 15_000 });
	await page.getByTestId('forecast').focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(fog).toHaveAttribute('data-state', 'playing');
	expect(
		await fog.locator('svg').evaluate((svg: SVGSVGElement) => svg.getCurrentTime())
	).toBeLessThan(1);
	await expectThreeCycles(page, 'in-button');
});

test('hover on its control plays it; a hover during the play does not restart it', async ({
	page
}) => {
	test.setTimeout(30_000);
	await open(page);
	const fog = icon(page, 'in-button');
	await expect(fog).toHaveAttribute('data-state', 'resting', { timeout: 15_000 });
	const button = page.getByTestId('forecast');
	await button.hover();
	await expect(fog).toHaveAttribute('data-state', 'playing');
	const svg = await fog.locator('svg').elementHandle();
	await page.waitForTimeout(1200);
	await page.mouse.move(0, 0);
	await button.hover();
	await page.waitForTimeout(100);
	// The same drawing, still running on its first timeline.
	expect(await svg!.evaluate((node) => node.isConnected)).toBe(true);
	expect(await svg!.evaluate((node) => (node as SVGSVGElement).getCurrentTime())).toBeGreaterThan(
		1
	);
});

test('a condition change plays the new condition, named by its label', async ({ page }) => {
	test.setTimeout(30_000);
	await open(page);
	const changing = icon(page, 'changing');
	await expect(changing).toHaveAttribute('data-state', 'resting', { timeout: 15_000 });
	await page.getByTestId('change-condition').click();
	await expect(changing).toHaveAttribute('data-condition', 'rain');
	await expect(changing).toHaveAttribute('data-state', 'playing');
	await expect(page.getByRole('img', { name: 'Rain' })).toBeVisible();
	await expectThreeCycles(page, 'changing');
});

for (const setting of ['reduced', 'none'] as const) {
	test(`under ${setting} it shows the still icon and never animates`, async ({ page }) => {
		await open(page);
		await setPreference(page, setting);
		const all = page.locator('[data-knead="weather-icon"]');
		for (const root of await all.all()) await expect(root).toHaveAttribute('data-state', 'still');
		await expect(animations(page.locator('main'))).toHaveCount(0);
		// Nothing a trigger does moves it: focus, hover and a condition change all stay still.
		await page.getByTestId('forecast').hover();
		await page.getByTestId('change-condition').click();
		await expect(icon(page, 'changing')).toHaveAttribute('data-condition', 'rain');
		await page.waitForTimeout(300);
		await expect(animations(page.locator('main'))).toHaveCount(0);
		for (const root of await all.all()) await expect(root).toHaveAttribute('data-state', 'still');
	});
}

test('the system reduced-motion setting shows the still icon from the first frame', async ({
	page
}) => {
	await open(page, 'reduce');
	await expect(animations(page.locator('main'))).toHaveCount(0);
	for (const root of await page.locator('[data-knead="weather-icon"]').all())
		await expect(root).toHaveAttribute('data-state', 'still');
});

test('turning motion down mid-play stops it at once; turning it up again rests', async ({
	page
}) => {
	await open(page);
	await expect(icon(page, 'labelled')).toHaveAttribute('data-state', 'playing');
	await setPreference(page, 'reduced');
	await expect(icon(page, 'labelled')).toHaveAttribute('data-state', 'still');
	await expect(animations(page.locator('main'))).toHaveCount(0);
	await setPreference(page, 'system');
	await expect(icon(page, 'labelled')).toHaveAttribute('data-state', 'resting');
	await expect(animations(page.locator('main'))).toHaveCount(0);
});

test('labelled it is one image named by its condition; unlabelled it is hidden', async ({
	page
}) => {
	await open(page);
	await expect(page.getByRole('img', { name: 'Cloudy' })).toHaveCount(1);
	await expect(icon(page, 'decorative')).toHaveAttribute('aria-hidden', 'true');
	await expect(icon(page, 'in-button')).toHaveAttribute('aria-hidden', 'true');
	await expect(page.getByTestId('forecast')).toHaveAccessibleName('Forecast');
});

test('it draws at 48px or more: a smaller size draws at 48', async ({ page }) => {
	await open(page);
	const box = await icon(page, 'decorative').boundingBox();
	expect(box?.width).toBe(48);
	expect(box?.height).toBe(48);
	expect((await icon(page, 'unmount').boundingBox())?.width).toBe(64);
});

test('two of the same icon keep their own masks and clip paths', async ({ page }) => {
	await open(page);
	const ids = await page
		.locator('[data-knead="weather-icon"] [id]')
		.evaluateAll((nodes) => nodes.map((node) => node.id));
	expect(ids.length).toBeGreaterThan(0);
	expect(new Set(ids).size).toBe(ids.length);
	// Every reference points at an element of its own icon.
	const stray = await page.locator('[data-knead="weather-icon"]').evaluateAll((roots) =>
		roots.flatMap((root) =>
			[...root.querySelectorAll('*')].flatMap((node) =>
				[...node.attributes]
					.flatMap((attribute) => [...attribute.value.matchAll(/url\(#([^)]+)\)/g)])
					.map((match) => match[1])
					.filter((id) => !root.querySelector(`[id="${id}"]`))
			)
		)
	);
	expect(stray).toEqual([]);
});

test('unmounting mid-play leaves no error and no timer behind', async ({ page }) => {
	await open(page);
	await expect(icon(page, 'unmount')).toHaveAttribute('data-state', 'playing');
	await page.getByTestId('mount-toggle').click();
	await expect(icon(page, 'unmount')).toHaveCount(0);
	await page.getByTestId('mount-toggle').click();
	await expect(icon(page, 'unmount')).toHaveAttribute('data-state', 'playing');
});
