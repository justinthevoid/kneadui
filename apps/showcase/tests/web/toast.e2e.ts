import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness.ts';

const stack = (page: Page) => page.getByRole('region', { name: 'Notifications', exact: true });
const toast = (page: Page, id = 'save') => stack(page).locator('[data-toast-id="' + id + '"]');
const log = (page: Page) => page.getByTestId('intent-log');
const origin = (page: Page) => page.locator('[data-knead="toast"]').first();
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const announce = (page: Page, kind: 'status' | 'alert') =>
	origin(page).locator('[data-part="toast-' + kind + '"]');

test('pending survives its proposed duration; only explicit confirmation starts the terminal clock', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await expect(page.getByTestId('same-toast')).toHaveText('Same Toast: true');
	await click(page, 'Request save');
	await expect(toast(page)).toHaveAttribute('data-state', 'pending');
	await expect(announce(page, 'status')).toHaveText('Save layout. In progress');
	await page.clock.runFor(20000);
	await expect(toast(page)).toHaveAttribute('data-state', 'pending');
	await expect(log(page)).toBeEmpty();
	await click(page, 'Confirm save');
	await expect(toast(page)).toHaveAttribute('data-state', 'confirmed');
	await expect(announce(page, 'status')).toHaveText('Save layout. Confirmed — Layout saved');
	await page.clock.runFor(6000);
	await click(page, 'Republish');
	await page.clock.runFor(2100);
	await expect(log(page)).toHaveText('save: timeout');
	await expect(stack(page)).toHaveCount(0);
});

test('failure is assertive, retains its reason and never becomes a success or expires by default', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await click(page, 'Fail save');
	await expect(toast(page)).toHaveAttribute('data-state', 'failed');
	await expect(toast(page).locator('[data-part="toast-message"]')).toHaveText(
		'Failed: Connection lost'
	);
	await expect(announce(page, 'status')).toBeEmpty();
	await expect(announce(page, 'alert')).toHaveAttribute('aria-live', 'assertive');
	await expect(announce(page, 'alert')).toHaveText('Save layout. Failed: Connection lost');
	await page.clock.runFor(30000);
	await expect(toast(page)).toBeVisible();
	await expect(log(page)).toBeEmpty();
});

test('focus and hover pause independently; keyboard action is intent only; expiry is emitted once', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Retain on dismissal');
	await click(page, 'Confirm save');
	await page.clock.runFor(2000);
	await toast(page).hover();
	await page.clock.runFor(10000);
	const undo = toast(page).getByRole('button', { name: 'Undo' });
	await undo.focus();
	await undo.press('Enter');
	await expect(log(page)).toHaveText('save: action');
	await page.mouse.move(0, 0);
	await page.clock.runFor(10000);
	await expect(toast(page)).toBeVisible();
	await expect(log(page)).toHaveText('save: action');
	await page.getByRole('button', { name: 'Republish' }).focus();
	await page.clock.runFor(6100);
	await expect(log(page)).toHaveText('save: actionsave: timeout');
	await page.clock.runFor(20000);
	await expect(log(page).locator('li')).toHaveCount(2);
	await expect(toast(page)).toHaveAttribute('data-state', 'confirmed');
});

test('keyboard dismissal is named, emits once and returns focus to the preceding external control', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	const request = page.getByRole('button', { name: 'Request save' });
	await request.focus();
	await request.press('Enter');
	await expect(toast(page)).toBeVisible();
	const dismiss = toast(page).getByRole('button', { name: 'Dismiss Save layout' });
	await dismiss.focus();
	await dismiss.press('Space');
	await expect(log(page)).toHaveText('save: dismiss');
	await expect(stack(page)).toHaveCount(0);
	await expect(request).toBeFocused();
});

test('stack is portaled to the owning Knead root, tracks inset and falls back inline without duplicate announcement nodes', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await expect(page.locator('[data-knead="portal"] [data-part="toast-stack"]')).toHaveCount(1);
	const marker = await announce(page, 'status').elementHandle();
	await expect
		.poll(async () => {
			const box = await stack(page).boundingBox();
			return box ? page.viewportSize()!.height - (box.y + box.height) : 0;
		})
		.toBeGreaterThanOrEqual(80);
	await click(page, 'Increase inset');
	await expect
		.poll(async () => {
			const box = await stack(page).boundingBox();
			return box ? page.viewportSize()!.height - (box.y + box.height) : 0;
		})
		.toBeGreaterThanOrEqual(160);
	await click(page, 'Inline host');
	await expect(origin(page)).toHaveAttribute('data-placement', 'inline');
	await expect(origin(page).locator('[data-part="toast-stack"]')).toHaveCount(1);
	await expect(page.locator('[data-knead="portal"] [data-part="toast-stack"]')).toHaveCount(0);
	expect(await marker!.evaluate((el) => el.isConnected)).toBe(true);
	await expect(announce(page, 'status')).toHaveText('Save layout. In progress');
	await click(page, 'Floating host');
	await expect(page.locator('[data-knead="portal"] [data-part="toast-stack"]')).toHaveCount(1);
	await expect(toast(page)).toBeVisible();
	expect(errors).toEqual([]);
});

for (const host of ['claude-inline', 'claude-fullscreen', 'codex']) {
	test(
		host + ' exposes accessible inline notifications with no portal escape',
		async ({ page }) => {
			await openPart(page, 'toast', { host, motion: 'none' });
			await click(page, 'Request save');
			await expect(origin(page)).toHaveAttribute('data-placement', 'inline');
			await expect(origin(page).locator('[data-part="toast-stack"]')).toHaveCount(1);
			await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeEnabled();
		}
	);
}

test('native dialog notifications stay reachable inside the modal', async ({ page }) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Open native dialog');
	const dialog = page.getByRole('dialog', { name: 'Native dialog' });
	await expect(dialog.getByRole('region', { name: 'Modal notifications' })).toBeVisible();
	await expect(dialog.locator('[data-knead="toast"]')).toHaveAttribute('data-placement', 'inline');
	await expect(dialog.getByRole('button', { name: 'Dismiss Modal notification' })).toBeEnabled();
	await expect(page.locator('[data-knead="portal"] [data-toast-id="modal"]')).toHaveCount(0);
});

test('duplicate snapshots do not recreate live announcement elements; disabled action stays disabled', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await click(page, 'Add export');
	const node = await announce(page, 'status').locator('span').first().elementHandle();
	await click(page, 'Republish');
	await click(page, 'Reverse');
	expect(await node!.evaluate((el) => el.isConnected)).toBe(true);
	await expect(announce(page, 'status').locator('span')).toHaveCount(2);
	await expect(toast(page, 'other').getByRole('button', { name: 'Open' })).toBeDisabled();
	await expect(log(page)).toBeEmpty();
});

for (const mode of ['light', 'dark'] as const) {
	test(
		'320px long content and both status channels stay accessible in ' + mode,
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 800 });
			await openPart(page, 'toast', { host: 'chatgpt', mode, motion: 'none' });
			await click(page, 'Request save');
			await click(page, 'Add long');
			await expect(toast(page, 'long')).toBeVisible();
			await expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
				.toBe(true);
			await expect
				.poll(() => stack(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
				.toBe(true);
			await expectNoAxeViolations(page, mode);
		}
	);
}

for (const motion of ['system', 'reduced', 'none'] as const) {
	test('entrance honors ' + motion + ' motion policy', async ({ page }) => {
		await openPart(page, 'toast', { host: 'chatgpt', motion });
		const running = await page.evaluate(async () => {
			[...document.querySelectorAll('button')]
				.find((b) => b.textContent?.trim() === 'Request save')!
				.click();
			let count = 0;
			const props = new Set<string>();
			for (let i = 0; i < 6; i++) {
				await new Promise(requestAnimationFrame);
				const el = document.querySelector('[data-toast-id="save"]');
				for (const a of el?.getAnimations() ?? []) {
					if (a.playState !== 'running') continue;
					count++;
					for (const frame of (a.effect as KeyframeEffect).getKeyframes())
						for (const k of Object.keys(frame))
							if (!['offset', 'computedOffset', 'easing', 'composite'].includes(k)) props.add(k);
				}
			}
			return { count, props: [...props] };
		});
		if (motion === 'none') expect(running.count).toBe(0);
		else if (motion === 'reduced') expect(running.props.every((p) => p === 'opacity')).toBe(true);
		else expect(running.count).toBeGreaterThan(0);
		await expect(toast(page)).toHaveAttribute('data-state', 'pending');
	});
}

test('Telegram follows the floating capability and moves inline if it is revoked', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'telegram', motion: 'none' });
	await click(page, 'Request save');
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await expect(page.locator('[data-knead="portal"] [data-part="toast-stack"]')).toHaveCount(1);
	await click(page, 'Inline host');
	await expect(origin(page).locator('[data-part="toast-stack"]')).toHaveCount(1);
	await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeEnabled();
});

test('a host placement change retains focused action and remaining countdown', async ({ page }) => {
	await page.clock.install();
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Confirm save');
	await page.clock.runFor(3000);
	await toast(page).getByRole('button', { name: 'Undo' }).focus();
	// The host changes asynchronously without the user moving focus.
	await page
		.getByRole('button', { name: 'Inline host' })
		.evaluate((el) => (el as HTMLElement).click());
	await expect(origin(page)).toHaveAttribute('data-placement', 'inline');
	await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeFocused();
	await page.clock.runFor(10000);
	await expect(log(page)).toBeEmpty();
	await page
		.getByRole('button', { name: 'Floating host' })
		.evaluate((el) => (el as HTMLElement).click());
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeFocused();
	await page.clock.runFor(10000);
	await expect(log(page)).toBeEmpty();
	await page.getByRole('button', { name: 'Republish' }).focus();
	await page.mouse.move(0, 0);
	// Short of the 5 seconds left by more than a slow browser spends between these steps, because
	// the clock also runs by itself.
	await page.clock.runFor(3500);
	await expect(log(page)).toBeEmpty();
	await page.clock.runFor(1600);
	await expect(log(page)).toHaveText('save: timeout');
});

test('reversing visual records never moves existing live announcement elements', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await click(page, 'Add export');
	const channel = announce(page, 'status');
	const before = await channel.locator('span').allTextContents();
	await click(page, 'Reverse');
	await expect(channel.locator('span')).toHaveText(before);
	await expect(stack(page).locator('[data-toast-id]').first()).toHaveAttribute(
		'data-toast-id',
		'other'
	);
});

test('even identical adapter message text announces explicit confirmation', async ({ page }) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await expect(announce(page, 'status')).toHaveText('Save layout. In progress');
	await click(page, 'Confirm with same copy');
	await expect(announce(page, 'status')).toHaveText('Save layout. Confirmed — In progress');
	await expect(toast(page)).toHaveAttribute('data-state', 'confirmed');
});

test('a short host frame with a large inset falls back inline instead of clipping all controls', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await page.setViewportSize({ width: 480, height: 240 });
	await page
		.getByRole('button', { name: 'Tiny usable frame' })
		.evaluate((el) => (el as HTMLElement).click());
	await expect(origin(page)).toHaveAttribute('data-placement', 'inline');
	await expect(origin(page).getByRole('button', { name: 'Undo' })).toBeEnabled();
	await page
		.getByRole('button', { name: 'Clear inset' })
		.evaluate((el) => (el as HTMLElement).click());
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
});

test('dismissing a scrolled notification focuses a visible neighboring control', async ({
	page
}) => {
	await page.setViewportSize({ width: 480, height: 450 });
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Fill stack');
	const last = toast(page, 'item-11').getByRole('button', { name: 'Dismiss Notification 11' });
	await last.focus();
	await last.press('Enter');
	const previous = toast(page, 'item-10').getByRole('button', { name: 'Dismiss Notification 10' });
	await expect(previous).toBeFocused();
	await expect
		.poll(async () => {
			const bounds = await stack(page).boundingBox();
			const focus = await previous.boundingBox();
			return Boolean(
				bounds &&
				focus &&
				focus.y >= bounds.y &&
				focus.y + focus.height <= bounds.y + bounds.height + 1
			);
		})
		.toBe(true);
});

test('the floating stack clips its shadows only when it has to scroll', async ({ page }) => {
	await page.setViewportSize({ width: 480, height: 450 });
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await expect(stack(page)).toHaveCSS('overflow-y', 'visible');
	await click(page, 'Fill stack');
	await expect(stack(page)).toHaveCSS('overflow-y', 'auto');
	const frame = await stack(page).boundingBox();
	expect(frame!.y).toBeGreaterThanOrEqual(0);
	await page.setViewportSize({ width: 480, height: 4000 });
	await expect(stack(page)).toHaveCSS('overflow-y', 'visible');
});

test('detached owning portal falls back inline and reattachment restores floating placement', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Request save');
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await page.evaluate(() => {
		const target = document.querySelector<HTMLElement>('[data-knead="portal"]')!;
		const parent = target.parentElement!;
		Object.assign(window, { reattachToastPortal: () => parent.appendChild(target) });
		target.remove();
	});
	await expect(origin(page)).toHaveAttribute('data-placement', 'inline');
	await expect(origin(page).getByRole('button', { name: 'Undo' })).toBeEnabled();
	await page.evaluate(() =>
		(window as unknown as { reattachToastPortal: () => void }).reattachToastPortal()
	);
	await expect(origin(page)).toHaveAttribute('data-placement', 'floating');
	await expect(page.locator('[data-knead="portal"] [data-part="toast-stack"]')).toHaveCount(1);
});

test('review regression: dismissal within a shadow root moves focus to the next control and origin', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Mount shadow notifications');
	const host = page.getByTestId('shadow-toast');
	const first = host.getByRole('button', { name: 'Dismiss Shadow first' });
	const second = host.getByRole('button', { name: 'Dismiss Shadow second' });
	await host.getByRole('button', { name: 'Shadow origin' }).focus();
	await first.focus();
	await first.press('Space');
	await expect(first).toHaveCount(0);
	await expect(second).toBeFocused();
	await second.press('Space');
	await expect(second).toHaveCount(0);
	await expect(host.getByRole('button', { name: 'Shadow origin' })).toBeFocused();
});

test('batch integration: Toast within rebuilt Dialog stays inline and keyboard reachable', async ({
	page
}) => {
	await openPart(page, 'toast', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Open rebuilt dialog');
	const modal = page.getByRole('dialog', { name: 'Rebuilt dialog' });
	await expect(modal.getByRole('region', { name: 'Dialog notifications' })).toBeVisible();
	await expect(modal.locator('[data-knead="toast"]')).toHaveAttribute('data-placement', 'inline');
	const button = modal.getByRole('button', { name: 'Dismiss Dialog notification' });
	await button.focus();
	await button.press('Space');
	await expect(button).toHaveCount(0);
	await expect(modal).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(modal).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Open rebuilt dialog' })).toBeFocused();
});
