// Drawer. /consumer/drawer renders the built @kneadui/core/drawer under each stub
// host: where the host allows floating panels it floats in the Knead root's one portal target
// over a scrim, clear of the host's bottom inset, and drags toward its edge to dismiss (the
// release following the motion policy); where it forbids them it opens inline as a labelled
// region. Inside a modal Dialog it stays in that dialog. BottomSheet is Drawer with side="bottom".
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	chatgptInset,
	expectAriaSnapshot,
	expectAxeInModes,
	expectClearOfInset,
	expectMotion,
	openPart,
	portalOf,
	runningOnOpen,
	settled,
	viewport,
	watchErrors,
	type PartQuery
} from './part-harness.ts';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
	pageErrors = watchErrors(page);
	await page.setViewportSize(viewport);
});

test.afterEach(() => {
	expect(pageErrors).toEqual([]);
});

const open = (page: Page, query: PartQuery) => openPart(page, 'drawer', query);
const trigger = (page: Page, name = 'Open the drawer') =>
	page.getByRole('button', { name, exact: true });
const drawerOf = (page: Page, name = 'Filters') => page.getByRole('dialog', { name, exact: true });
const surfaceOf = (drawer: Locator) => drawer.locator('[data-part="surface"]');
const scrimOf = (page: Page) => page.locator('[data-part="scrim"]');
const closes = (page: Page) => page.locator('[data-log="close"] li');
/** The open bottom drawer: a dialog named by its title, with its heading and close button. */
const drawerSnapshot = `
	- dialog "Filters":
	  - heading "Filters" [level=2]
	  - paragraph: Narrow the list to what matters now.
	  - button "Close"
	  - paragraph: Show only the items that need you.
	  - button "Apply"
`;

/** What the drag leaves inline on the panel: nothing, once it is at rest. */
const inlineStyle = (surface: Locator) =>
	surface.evaluate((element) => {
		const style = (element as HTMLElement).style;
		return { translate: style.translate, transform: style.transform, opacity: style.opacity };
	});
const atRest = { translate: '', transform: '', opacity: '' };

/** Opens the drawer by its trigger and waits until its entrance has settled. */
async function openDrawer(page: Page, name = 'Open the drawer', title = 'Filters') {
	await trigger(page, name).click();
	const drawer = drawerOf(page, title);
	await expect(drawer).toBeVisible();
	await settled(surfaceOf(drawer));
	return drawer;
}

/** The middle of the drawer's title: on the grip, where a drag starts. */
async function gripPoint(drawer: Locator) {
	const box = (await drawer.getByRole('heading', { level: 2 }).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Presses on the grip and moves `by` pixels, slowly enough to be no fling once it pauses. */
async function dragBy(page: Page, drawer: Locator, by: { x?: number; y?: number }) {
	const start = await gripPoint(drawer);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x + (by.x ?? 0), start.y + (by.y ?? 0), { steps: 12 });
	return start;
}

test('the sub-path Drawer and BottomSheet are the root entry components', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	await expect(page.getByTestId('same-drawer')).toHaveText('Same Drawer: true');
	await expect(page.getByTestId('same-sheet')).toHaveText('Same BottomSheet: true');
});

test('chatgpt: Enter opens it in the portal over a scrim, clear of the inset; Escape closes it, focus back', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const button = trigger(page);
	await expect(button).toHaveAttribute('aria-haspopup', 'dialog');
	await button.focus();
	await page.keyboard.press('Enter');
	const drawer = drawerOf(page);
	await expect(drawer).toBeVisible();
	await expect(portalOf(page).getByRole('dialog', { name: 'Filters' })).toBeVisible();
	await expect(drawer).toHaveAttribute('data-knead', 'drawer');
	await expect(drawer).toHaveAttribute('data-side', 'bottom');
	await expect(portalOf(page).locator('[data-part="scrim"]')).toHaveCount(1);
	await expect(drawer.locator('[data-part="handle"]')).toHaveCount(1);
	// Focus moves inside: the first control, the close button.
	await expect(drawer.getByRole('button', { name: 'Close' })).toBeFocused();
	await expectClearOfInset(page, drawer, chatgptInset);
	await expectAriaSnapshot(drawer, drawerSnapshot);
	// The drawer's place in the shared order, over its scrim.
	const layers = await drawer.evaluate((element) => ({
		drawer: getComputedStyle(element).zIndex,
		scrim: getComputedStyle(document.querySelector('[data-part="scrim"]')!).zIndex
	}));
	expect(layers.drawer).toBe('150');
	expect(layers.scrim).toBe('150');

	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await expect(button).toBeFocused();
	await expect(closes(page)).toHaveText(['Filters: escape']);
	await expect(portalOf(page).locator('*')).toHaveCount(0);
});

test('chatgpt: the close button and a press on the scrim dismiss it, each with its reason', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	let drawer = await openDrawer(page);
	await drawer.getByRole('button', { name: 'Close' }).click();
	await expect(drawer).toBeHidden();
	await expect(trigger(page)).toBeFocused();

	drawer = await openDrawer(page);
	await expect(scrimOf(page)).toBeVisible();
	// The top-left corner is the scrim, outside the panel.
	await page.mouse.click(8, 8);
	await expect(drawer).toBeHidden();
	await expect(trigger(page)).toBeFocused();
	await expect(closes(page)).toHaveText(['Filters: close-button', 'Filters: backdrop']);
});

test('system: dragging the bottom drawer down past a quarter closes it, focus back on its opener', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	const height = (await surfaceOf(drawer).boundingBox())!.height;
	await dragBy(page, drawer, { y: height / 4 + 30 });
	// The panel follows the finger.
	expect((await inlineStyle(surfaceOf(drawer))).translate).toMatch(/^0px \d+(\.\d+)?px$/);
	// A pause, so the distance decides and not the speed.
	await page.waitForTimeout(150);
	await page.mouse.up();
	await expect(drawer).toBeHidden();
	await expect(trigger(page)).toBeFocused();
	await expect(closes(page)).toHaveText(['Filters: drag']);

	// Opening again starts at rest.
	const again = await openDrawer(page);
	expect(await inlineStyle(surfaceOf(again))).toEqual(atRest);
});

test('system: a quick flick down closes it however short', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	expect((await surfaceOf(drawer).boundingBox())!.height / 4).toBeGreaterThan(60 + 6);
	const start = await gripPoint(drawer);
	// A touch flick at a phone's pace: 60px in four moves 8ms apart, let go at once. Dispatched in
	// the page, because the test's own mouse moves arrive tens of milliseconds apart.
	await drawer.locator('[data-part="grip"]').evaluate(async (grip, { x, y }) => {
		const pause = () => new Promise((resolve) => setTimeout(resolve, 8));
		const fire = (type: string, dy: number) =>
			grip.dispatchEvent(
				new PointerEvent(type, {
					pointerId: 7,
					pointerType: 'touch',
					isPrimary: true,
					button: type === 'pointermove' ? -1 : 0,
					buttons: type === 'pointerup' ? 0 : 1,
					clientX: x,
					clientY: y + dy,
					bubbles: true,
					cancelable: true
				})
			);
		fire('pointerdown', 0);
		for (const dy of [15, 30, 45, 60]) {
			await pause();
			fire('pointermove', dy);
		}
		await pause();
		fire('pointerup', 60);
	}, start);
	await expect(drawer).toBeHidden();
	await expect(closes(page)).toHaveText(['Filters: drag']);
});

test('system: a short drag springs back open, leaving nothing inline', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	await dragBy(page, drawer, { y: 30 });
	await page.waitForTimeout(150);
	await page.mouse.up();
	// Longer than the spring needs, for browsers that take seconds over a redraw.
	await expect.poll(() => inlineStyle(surfaceOf(drawer)), { timeout: 20_000 }).toEqual(atRest);
	await expect(drawer).toBeVisible();
	await expect(closes(page)).toHaveCount(0);
});

test('a drag in the body, or up and away from the edge, never moves the drawer', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	const body = (await drawer.locator('[data-fixture="long"]').boundingBox())!;
	await page.mouse.move(body.x + 10, body.y + 4);
	await page.mouse.down();
	await page.mouse.move(body.x + 10, body.y + 160, { steps: 10 });
	expect(await inlineStyle(surfaceOf(drawer))).toEqual(atRest);
	await page.mouse.up();
	await dragBy(page, drawer, { y: -80 });
	expect(await inlineStyle(surfaceOf(drawer))).toEqual(atRest);
	await page.mouse.up();
	await expect(drawer).toBeVisible();
});

test('a pointercancel mid-drag ends fully open; Escape mid-drag ends fully closed', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	await page.evaluate(() => {
		document.addEventListener(
			'pointerdown',
			(event) => ((window as unknown as { lastPointer: number }).lastPointer = event.pointerId),
			true
		);
	});
	const drawer = await openDrawer(page);
	await dragBy(page, drawer, { y: 120 });
	expect((await inlineStyle(surfaceOf(drawer))).translate).not.toBe('');
	// The system takes the pointer (a call comes in, say).
	await drawer.locator('[data-part="grip"]').evaluate((grip) => {
		const pointerId = (window as unknown as { lastPointer: number }).lastPointer;
		grip.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true }));
	});
	expect(await inlineStyle(surfaceOf(drawer))).toEqual(atRest);
	await page.mouse.up();
	await expect(drawer).toBeVisible();
	await expect(closes(page)).toHaveCount(0);

	await dragBy(page, drawer, { y: 120 });
	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await page.mouse.up();
	await expect(closes(page)).toHaveText(['Filters: escape']);
	await expect(trigger(page)).toBeFocused();
	await expect(portalOf(page).locator('*')).toHaveCount(0);
});

test('the right drawer drags right to close', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page, 'Open the right drawer', 'Details');
	await expect(drawer).toHaveAttribute('data-side', 'right');
	await expect(drawer.locator('[data-part="handle"]')).toHaveCount(0);
	const box = (await drawer.boundingBox())!;
	expect(Math.round(box.x + box.width)).toBe(viewport.width);
	await expectClearOfInset(page, drawer, chatgptInset);
	await dragBy(page, drawer, { x: box.width / 4 + 30 });
	expect((await inlineStyle(surfaceOf(drawer))).translate).toMatch(/^\d+(\.\d+)?px( 0px)?$/);
	await page.waitForTimeout(150);
	await page.mouse.up();
	await expect(drawer).toBeHidden();
	await expect(closes(page)).toHaveText(['Details: drag']);
});

for (const motion of ['reduced', 'none'] as const) {
	test(`${motion}: the drawer follows the finger, then ${motion === 'reduced' ? 'fades out within 120ms' : 'jumps closed'}, and nothing else animates`, async ({
		page,
		browserName
	}) => {
		await open(page, { host: 'chatgpt', motion });
		const drawer = await openDrawer(page);
		const surface = surfaceOf(drawer);
		const height = (await surface.boundingBox())!.height;
		await dragBy(page, drawer, { y: height / 4 + 30 });
		expect((await inlineStyle(surface)).translate).toMatch(/^0px \d+(\.\d+)?px$/);
		await page.waitForTimeout(150);
		// Watch the panel from inside the page from the release on: its opacity each frame, and any
		// animation that runs on it or the scrim.
		// The watcher holds the panel before the release, so a release that closes at once (none)
		// can't remove it before the watcher looks.
		await page.evaluate(() => {
			const panel = document.querySelector<HTMLElement>(
				'[data-knead="drawer"] [data-part="surface"]'
			)!;
			(window as unknown as { watching: Promise<unknown> }).watching = (async () => {
				const opacities: number[] = [];
				const animations: string[] = [];
				const started = performance.now();
				let closedAt = -1;
				let faded = false;
				// Not by the frame: a slow browser can take longer over one than the fade lasts.
				while (performance.now() - started < 5000) {
					await new Promise((next) => setTimeout(next, 4));
					if (!panel.isConnected) {
						closedAt = performance.now() - started;
						break;
					}
					opacities.push(Number(getComputedStyle(panel).opacity));
					// Anything running that is more than reduced's 120ms opacity fade.
					for (const animation of document.getAnimations()) {
						if (animation.playState !== 'running') continue;
						const effect = animation.effect as KeyframeEffect | null;
						const duration = Number(effect?.getComputedTiming().duration);
						const properties =
							animation instanceof CSSTransition
								? [animation.transitionProperty]
								: (effect?.getKeyframes() ?? []).flatMap((frame) =>
										Object.keys(frame).filter(
											(key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)
										)
									);
						const fade = duration <= 120 && properties.every((name) => name === 'opacity');
						if (fade) faded = true;
						else animations.push(`${properties.join(',')} ${duration}ms`);
					}
				}
				return { opacities, animations, closedAt, faded };
			})();
		});
		await page.mouse.up();
		const seen = (await page.evaluate(
			() => (window as unknown as { watching: Promise<unknown> }).watching
		)) as {
			opacities: number[];
			animations: string[];
			closedAt: number;
			faded: boolean;
		};
		expect(seen.animations).toEqual([]);
		expect(seen.closedAt).toBeGreaterThanOrEqual(0);
		if (motion === 'reduced') {
			expect(seen.faded).toBe(true);
			// Drawn part-way and quick on the clock, so only where the test browser draws at full speed.
			if (browserName === 'chromium') {
				expect(seen.opacities.some((value) => value > 0 && value < 1)).toBe(true);
				expect(seen.closedAt).toBeLessThan(120 + 250);
			}
		} else {
			expect(seen.opacities.every((value) => value === 1)).toBe(true);
		}
		await expect(drawer).toBeHidden();
		await expect(closes(page)).toHaveText(['Filters: drag']);
		await expect(trigger(page)).toBeFocused();
	});

	test(`${motion}: a short drag snaps straight back`, async ({ page }) => {
		await open(page, { host: 'chatgpt', motion });
		const drawer = await openDrawer(page);
		await dragBy(page, drawer, { y: 30 });
		await page.waitForTimeout(150);
		await page.mouse.up();
		expect(await inlineStyle(surfaceOf(drawer))).toEqual(atRest);
		await expect(drawer).toBeVisible();
	});
}

test('system: a policy change mid-drag ends the drag fully open', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	await dragBy(page, drawer, { y: 120 });
	expect((await inlineStyle(surfaceOf(drawer))).translate).not.toBe('');
	// The system asks for reduced motion mid-drag: the provider's policy tightens.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect.poll(() => inlineStyle(surfaceOf(drawer))).toEqual(atRest);
	await page.mouse.up();
	await expect(drawer).toBeVisible();
	await expect(closes(page)).toHaveCount(0);
});

for (const [label, query] of [
	['claude-fullscreen', { host: 'claude-fullscreen' }],
	['chatgpt with floating panels off', { host: 'chatgpt', floating: 'off' }]
] as const) {
	test(`${label}: it opens inline as a labelled region in place, with no scrim, portal or trap`, async ({
		page
	}) => {
		await open(page, query);
		const button = trigger(page);
		await expect(button).toHaveAttribute('aria-expanded', 'false');
		await button.click();
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		const region = page.getByRole('region', { name: 'Filters', exact: true });
		await expect(region).toBeVisible();
		await expect(region).toHaveAttribute('data-placement', 'inline');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(scrimOf(page)).toHaveCount(0);
		await expect(portalOf(page).locator('*')).toHaveCount(0);
		const layout = await region.evaluate((element) => {
			const opener = [...document.querySelectorAll('button')].find(
				(candidate) => candidate.textContent?.trim() === 'Open the drawer'
			)!;
			return {
				position: getComputedStyle(element).position,
				afterTrigger: Boolean(
					opener.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
				),
				overflow: getComputedStyle(document.body).overflow
			};
		});
		expect(layout.position).toBe('static');
		expect(layout.afterTrigger).toBe(true);
		expect(layout.overflow).not.toBe('hidden');
		// No trap: Tab walks through it and out the other side.
		await region.getByRole('button', { name: 'Apply' }).focus();
		await page.keyboard.press('Tab');
		await expect(region.getByRole('button', { name: 'Apply' })).not.toBeFocused();
		await expect(region.locator(':focus')).toHaveCount(0);
		// The close button still closes it, with focus back on the opener.
		await region.getByRole('button', { name: 'Close' }).click();
		await expect(region).toBeHidden();
		await expect(button).toBeFocused();
		await expect(closes(page)).toHaveText(['Filters: close-button']);
		await expectAriaSnapshot(
			await (async () => {
				await button.click();
				return page.getByRole('region', { name: 'Filters', exact: true });
			})(),
			drawerSnapshot.replace('dialog "Filters"', 'region "Filters"')
		);
	});
}

test('claude-fullscreen: inline takes focus on opening, and Escape closes it with focus back', async ({
	page
}) => {
	await open(page, { host: 'claude-fullscreen' });
	// No initialFocus: the region itself takes focus.
	const button = trigger(page);
	await button.click();
	const region = page.getByRole('region', { name: 'Filters', exact: true });
	await expect(region).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(region).toBeHidden();
	await expect(button).toBeFocused();

	// An app-driven BottomSheet with initialFocus: focus goes where the app asked.
	const opener = page.getByRole('button', { name: 'Open the sheet' });
	await opener.click();
	const sheet = page.getByRole('region', { name: 'Device actions', exact: true });
	await expect(sheet.getByRole('button', { name: 'Wake' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(opener).toBeFocused();
	await expect(closes(page)).toHaveText(['Filters: escape', 'Device actions: escape']);
});

test('a press that leaves the grip and lets go outside before the threshold leaves no drag behind', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const drawer = await openDrawer(page);
	const start = await gripPoint(drawer);
	// Press on the grip, move away from the edge and off the grip, and let go outside: never a
	// drag toward the edge.
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x, start.y - 40, { steps: 4 });
	await page.mouse.up();
	// Hovering with no button down moves nothing.
	await page.mouse.move(start.x, start.y);
	await page.mouse.move(start.x, start.y + 120, { steps: 8 });
	expect(await inlineStyle(surfaceOf(drawer))).toEqual(atRest);
	await expect(drawer).toBeVisible();
	await expect(closes(page)).toHaveCount(0);
	// A normal drag still dismisses afterwards.
	const height = (await surfaceOf(drawer).boundingBox())!.height;
	await dragBy(page, drawer, { y: height / 4 + 30 });
	await page.waitForTimeout(150);
	await page.mouse.up();
	await expect(drawer).toBeHidden();
	await expect(closes(page)).toHaveText(['Filters: drag']);
});

test('opened from content in a modal Dialog, it stays inside that dialog and works', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	await page.getByRole('button', { name: 'Open the dialog' }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Open a drawer in the dialog' }).click();
	const drawer = drawerOf(page, 'Inside the dialog');
	await expect(drawer).toBeVisible();
	expect(
		await drawer.evaluate((element) =>
			Boolean(element.closest('[data-knead="dialog"][data-state="open"]'))
		)
	).toBe(true);
	await expect(portalOf(page).getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
	await drawer.getByRole('button', { name: 'Inner action' }).click();
	await expect(page.locator('[data-log="action"] li')).toHaveText(['Inner']);
	await expect(drawer).toBeVisible();
	// Escape closes the drawer only; the dialog stays.
	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Open a drawer in the dialog' })).toBeFocused();
	await expect(closes(page)).toHaveText(['Inside the dialog: escape']);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
});

test('BottomSheet is Drawer on the bottom edge, with its hook, actions and reasons', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const opener = page.getByRole('button', { name: 'Open the sheet' });
	await opener.click();
	const sheet = drawerOf(page, 'Device actions');
	await expect(sheet).toBeVisible();
	await expect(sheet).toHaveAttribute('data-knead', 'bottom-sheet');
	await expect(sheet).toHaveAttribute('data-side', 'bottom');
	await expect(sheet).toHaveAccessibleDescription('Choose what to do with this device.');
	await expectClearOfInset(page, sheet, chatgptInset);
	await sheet.getByRole('button', { name: 'Wake' }).click();
	await expect(sheet).toBeHidden();
	await expect(opener).toBeFocused();
	await opener.click();
	await expect(sheet).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(closes(page)).toHaveText(['Device actions: programmatic', 'Device actions: escape']);
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`motion=${motion}: the entrance ${motion === 'system' ? 'plays' : motion === 'reduced' ? 'only fades, within 120ms' : 'holds still'}`, async ({
		page
	}) => {
		await open(page, { host: 'chatgpt', motion });
		const running = await runningOnOpen(
			page,
			'Open the drawer',
			'[data-knead="drawer"] [data-part="surface"]'
		);
		expectMotion(motion, running);
		await expect(drawerOf(page)).toBeVisible();
	});
}

test('an open drawer has no axe violations, floating and inline, light and dark', async ({
	page
}) => {
	const openIt = async (page: Page) => {
		await trigger(page).click();
		return page.locator('[data-knead="drawer"]').first();
	};
	await expectAxeInModes(page, 'drawer', { host: 'chatgpt' }, openIt);
	await expectAxeInModes(page, 'drawer', { host: 'claude-fullscreen' }, openIt);
});
