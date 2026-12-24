import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

const initialOrder = [
	'entry-dusk',
	'entry-window',
	'entry-orbit',
	'entry-afterglow',
	'entry-dusk-reprise'
];

const player = (page: Page) => page.locator('[data-knead="player-queue"]').first();
const rows = (scope: Locator) => scope.locator('[data-queue-entry-id]');
const row = (scope: Locator, id: string) => scope.locator(`[data-queue-entry-id="${id}"]`);
const select = (scope: Locator, id: string) => scope.locator(`[data-entry-id="${id}"]`);
const move = (scope: Locator, id: string, direction: 'up' | 'down') =>
	row(scope, id).locator(`[data-action="move-${direction}"]`);
const status = (scope: Locator) => scope.locator('[data-knead="player-status"]');
const receipt = (scope: Locator) => scope.locator('[data-knead="queue-status"]');

async function gotoApp(page: Page, path = '/') {
	await page.goto(path);
	await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
}

async function stressControls(page: Page) {
	const controls = page.locator('details.stress-controls');
	if (!(await controls.evaluate((node) => (node as HTMLDetailsElement).open))) {
		await controls.locator(':scope > summary').click();
	}
}

/** 4000 outlasts what a test does while a move is pending, in a slow browser too. */
async function delay(page: Page, milliseconds: 0 | 4000) {
	await stressControls(page);
	const field = page.getByLabel('Response delay', { exact: true });
	if (milliseconds) await field.evaluate((select) => select.append(new Option('4 s', '4000')));
	await field.selectOption(String(milliseconds));
}

async function order(scope: Locator) {
	return rows(scope).evaluateAll((nodes) =>
		nodes.map((node) => node.getAttribute('data-queue-entry-id'))
	);
}

async function expectOrder(scope: Locator, ids: string[]) {
	await expect.poll(() => order(scope), { timeout: 15_000 }).toEqual(ids);
}

async function lastIntent(page: Page) {
	return JSON.parse((await page.locator('.intent-inspector pre').textContent()) ?? 'null');
}

async function afterLayout(scope: Locator) {
	await scope.evaluate(
		() =>
			new Promise<void>((resolve) => {
				requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
			})
	);
}

async function expectQueueAtRest(scope: Locator) {
	// Allow a queued layout response to start before inspecting its eventual resting state.
	await afterLayout(scope);
	await expect
		.poll(() =>
			rows(scope).evaluateAll(
				(nodes) =>
					nodes.flatMap((node) =>
						node
							.getAnimations()
							.filter((animation) => ['running', 'paused'].includes(animation.playState))
					).length
			)
		)
		.toBe(0);
	await expect
		.poll(() =>
			rows(scope).evaluateAll((nodes) =>
				nodes.every((node) => getComputedStyle(node).transform === 'none')
			)
		)
		.toBe(true);
}

/** Hold an observed, real layout animation at its midpoint so interruption is reproducible. */
async function holdNextQueueMovement(target: Locator) {
	return target.evaluateHandle(
		(node) =>
			new Promise<Animation>((resolve, reject) => {
				const deadline = performance.now() + 3000;
				function inspect() {
					const animation = node.getAnimations().find((candidate) => {
						const effect = candidate.effect;
						return (
							candidate.playState === 'running' &&
							effect instanceof KeyframeEffect &&
							effect.getKeyframes().some((frame) => 'transform' in frame)
						);
					});
					if (animation) {
						const duration = Number(animation.effect?.getComputedTiming().duration);
						if (!Number.isFinite(duration) || duration <= 0) {
							reject(new Error('Queue movement has no finite duration'));
							return;
						}
						animation.playbackRate = 0.01;
						animation.currentTime = duration / 2;
						resolve(animation);
						return;
					}
					if (performance.now() >= deadline) {
						reject(new Error('No queue movement was observed after the acknowledged move'));
						return;
					}
					// Not by the frame: a slow browser can take longer over one than the movement lasts.
					setTimeout(inspect);
				}
				inspect();
			})
	);
}

test('a move stays pending in the confirmed order and emits an occurrence-based destination', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 4000);
	const queue = player(page);
	await expectOrder(queue, initialOrder);
	await move(queue, 'entry-window', 'down').click();
	await expect(status(queue)).toHaveAttribute('data-pending', 'true');
	await expectOrder(queue, initialOrder);
	await expect(receipt(queue)).toHaveText('');
	expect(await lastIntent(page)).toEqual({
		type: 'move',
		entryId: 'entry-window',
		destination: { type: 'after', entryId: 'entry-orbit' },
		sourceEpoch: expect.any(String),
		queueRevision: expect.any(String)
	});

	// A guarded boundary action is still focusable, but cannot replace a valid pending request.
	const operationId = await status(queue).getAttribute('data-operation-id');
	const boundary = move(queue, 'entry-dusk', 'up');
	await expect(boundary).toHaveAttribute('aria-disabled', 'true');
	await boundary.focus();
	await boundary.press('Enter');
	await expect(status(queue)).toHaveAttribute('data-operation-id', operationId!);
	await expectOrder(queue, initialOrder);
	await expectOrder(queue, [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
	await expect(boundary).toBeFocused();
});

test('newer move intent supersedes a pending destination without displaying the older order', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 4000);
	const queue = player(page);
	const history = await rows(queue)
		.first()
		.evaluateHandle((node) => {
			const list = node.parentElement!;
			const read = () =>
				Array.from(list.querySelectorAll('[data-queue-entry-id]')).map((entry) =>
					entry.getAttribute('data-queue-entry-id')
				);
			const result = { orders: [read()], observer: null as MutationObserver | null };
			result.observer = new MutationObserver(() => {
				const next = read();
				if (JSON.stringify(next) !== JSON.stringify(result.orders.at(-1))) {
					result.orders.push(next);
				}
			});
			result.observer.observe(list, { childList: true });
			return result;
		});
	await move(queue, 'entry-window', 'down').focus();
	await move(queue, 'entry-window', 'down').press('Enter');
	await expect(status(queue)).toHaveAttribute('data-pending', 'true');
	await move(queue, 'entry-window', 'up').focus();
	await move(queue, 'entry-window', 'up').press('Space');
	await expectOrder(queue, initialOrder);
	const expected = [
		'entry-window',
		'entry-dusk',
		'entry-orbit',
		'entry-afterglow',
		'entry-dusk-reprise'
	];
	await expectOrder(queue, expected);
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(receipt(queue)).toHaveText('Moved Open window to position 1 of 5.');
	expect(await history.evaluate((record) => record.orders)).toEqual([initialOrder, expected]);
	await history.evaluate((record) => record.observer?.disconnect());
	await history.dispose();
});

test('duplicate recordings retain separate occurrence, selection, playback, and move identities', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	const original = select(queue, 'entry-dusk');
	const reprise = select(queue, 'entry-dusk-reprise');
	await reprise.click();
	await expect(reprise).toHaveAttribute('data-current', 'true');
	await original.evaluate((node) =>
		node.setAttribute('data-review-identity', 'original-occurrence')
	);
	await reprise.evaluate((node) => node.setAttribute('data-review-identity', 'reprise-occurrence'));
	expect(await move(queue, 'entry-dusk', 'up').getAttribute('aria-label')).not.toBe(
		await move(queue, 'entry-dusk-reprise', 'up').getAttribute('aria-label')
	);
	await move(queue, 'entry-dusk', 'down').focus();
	await move(queue, 'entry-dusk', 'down').press('Enter');
	await expectOrder(queue, [
		'entry-window',
		'entry-dusk',
		'entry-orbit',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await expect(reprise).toHaveAttribute('data-current', 'true');
	await expect(reprise).toHaveAttribute('data-selected', 'true');
	await expect(original).not.toHaveAttribute('data-current', 'true');
	await expect(original).toHaveAttribute('data-review-identity', 'original-occurrence');
	await expect(reprise).toHaveAttribute('data-review-identity', 'reprise-occurrence');
	await expect(row(queue, 'entry-dusk')).toHaveCount(1);
	await expect(row(queue, 'entry-dusk-reprise')).toHaveCount(1);
	await expect(receipt(queue)).toHaveText('Moved As the city slows to position 2 of 5.');
});

test('native keyboard movement keeps the same focused action when it reaches either boundary', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	const up = move(queue, 'entry-window', 'up');
	await up.evaluate((node) => node.setAttribute('data-review-identity', 'same-up-control'));
	await up.focus();
	await up.press('Enter');
	await expect(rows(queue).first()).toHaveAttribute('data-queue-entry-id', 'entry-window');
	await expect(up).toBeFocused();
	await expect(up).toHaveAttribute('data-review-identity', 'same-up-control');
	await expect(up).toHaveAttribute('aria-disabled', 'true');
	const upperOrder = await order(queue);
	const upperIntent = await lastIntent(page);
	await up.press('Space');
	expect(await order(queue)).toEqual(upperOrder);
	expect(await lastIntent(page)).toEqual(upperIntent);
	await expect(up).toBeFocused();

	const down = move(queue, 'entry-afterglow', 'down');
	await down.evaluate((node) => node.setAttribute('data-review-identity', 'same-down-control'));
	await down.focus();
	await down.press('Space');
	await expect(rows(queue).last()).toHaveAttribute('data-queue-entry-id', 'entry-afterglow');
	await expect(down).toBeFocused();
	await expect(down).toHaveAttribute('data-review-identity', 'same-down-control');
	await expect(down).toHaveAttribute('aria-disabled', 'true');
	const lowerOrder = await order(queue);
	const lowerIntent = await lastIntent(page);
	await down.press('Enter');
	expect(await order(queue)).toEqual(lowerOrder);
	expect(await lastIntent(page)).toEqual(lowerIntent);
	await expect(down).toBeFocused();
	await expect(queue).toHaveAttribute('data-current-entry-id', 'entry-dusk');
});

test('failed movement keeps confirmed order and focus until an explicit retry succeeds', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	await page.getByRole('button', { name: 'Make next command fail', exact: true }).click();
	const up = move(queue, 'entry-dusk-reprise', 'up');
	await up.focus();
	await up.press('Enter');
	await expect(queue.getByRole('alert')).toContainText('The demo command failed.');
	await expectOrder(queue, initialOrder);
	await expect(receipt(queue)).toHaveText('');
	await expect(up).toBeFocused();
	await expectQueueAtRest(queue);
	await queue.getByRole('button', { name: 'Try again', exact: true }).click();
	await expectOrder(queue, [
		'entry-dusk',
		'entry-window',
		'entry-orbit',
		'entry-dusk-reprise',
		'entry-afterglow'
	]);
	await expect(queue.getByRole('alert')).toHaveCount(0);
	await expect(receipt(queue)).toHaveText('Moved As the city slows to position 4 of 5.');
	await expect(queue).toHaveAttribute('data-current-entry-id', 'entry-dusk');
});

test('reversing an acknowledged movement in flight settles the latest order on the same row', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1100 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	const target = row(queue, 'entry-window');
	await target.evaluate((node) => node.setAttribute('data-review-identity', 'same-moving-row'));
	await target.scrollIntoViewIfNeeded();
	await afterLayout(target);
	const firstMovement = holdNextQueueMovement(target);
	await move(queue, 'entry-window', 'down').focus();
	await move(queue, 'entry-window', 'down').press('Enter');
	const interrupted = await firstMovement;
	await expectOrder(queue, [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
	await expect(move(queue, 'entry-window', 'down')).toBeFocused();
	expect(await interrupted.evaluate((animation) => animation.playState)).toBe('running');
	const reverse = move(queue, 'entry-window', 'up');
	await reverse.focus();
	await reverse.press('Enter');
	await expectOrder(queue, initialOrder);
	await expect(receipt(queue)).toHaveText('Moved Open window to position 2 of 5.');
	await expect
		.poll(() => interrupted.evaluate((animation) => animation.playState))
		.not.toBe('running');
	await expectQueueAtRest(queue);
	await expect(target).toHaveAttribute('data-review-identity', 'same-moving-row');
	await expect(reverse).toBeFocused();
	await expect(queue).toHaveAttribute('data-current-entry-id', 'entry-dusk');
	await interrupted.dispose();
});

for (const preference of ['reduced', 'none'] as const) {
	test(`${preference} motion keeps queue movement, truthful receipts, and keyboard focus usable`, async ({
		page
	}) => {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await gotoApp(page);
		await delay(page, 0);
		await page.getByLabel('Motion preference', { exact: true }).selectOption(preference);
		const queue = player(page);
		const up = move(queue, 'entry-dusk-reprise', 'up');
		await up.focus();
		await up.press('Enter');
		await expectOrder(queue, [
			'entry-dusk',
			'entry-window',
			'entry-orbit',
			'entry-dusk-reprise',
			'entry-afterglow'
		]);
		await expect(receipt(queue)).toHaveText('Moved As the city slows to position 4 of 5.');
		await expect(up).toBeFocused();
		await expectQueueAtRest(queue);
		await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute(
			'data-motion',
			preference
		);
	});
}

test('a system preference change cancels active queue travel and lifting it does not replay', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1100 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	const target = row(queue, 'entry-window');
	await target.scrollIntoViewIfNeeded();
	await afterLayout(target);
	const movement = holdNextQueueMovement(target);
	const down = move(queue, 'entry-window', 'down');
	await down.focus();
	await down.press('Enter');
	const interrupted = await movement;
	const confirmed = [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	];
	await expectOrder(queue, confirmed);
	await expect(down).toBeFocused();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute(
		'data-motion',
		'reduced'
	);
	await expectQueueAtRest(queue);
	await expect
		.poll(() => interrupted.evaluate((animation) => animation.playState))
		.not.toBe('running');
	await expect(down).toBeFocused();
	await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-motion', 'full');
	await expectOrder(queue, confirmed);
	await expectQueueAtRest(queue);
	await expect(down).toBeFocused();
	await interrupted.dispose();
});

test('a source reset invalidates a pending move before the new source accepts another', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 4000);
	const queue = player(page);
	await move(queue, 'entry-dusk', 'down').click();
	await expect(status(queue)).toHaveAttribute('data-pending', 'true');
	const oldIntent = await lastIntent(page);
	await page.getByRole('button', { name: 'Reset this scene', exact: true }).click();
	await expectOrder(queue, initialOrder);
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(receipt(queue)).toHaveText('');
	await move(queue, 'entry-afterglow', 'up').click();
	const newIntent = await lastIntent(page);
	expect(newIntent.sourceEpoch).not.toBe(oldIntent.sourceEpoch);
	await expectOrder(queue, [
		'entry-dusk',
		'entry-window',
		'entry-afterglow',
		'entry-orbit',
		'entry-dusk-reprise'
	]);
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(receipt(queue)).toHaveText('Moved Afterglow, again to position 3 of 5.');
	await expect(queue.getByRole('alert')).toHaveCount(0);
});

test('external removal cannot resurrect a pending occurrence and transfers focus to its neighbor', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 4000);
	const queue = player(page);
	const down = move(queue, 'entry-dusk', 'down');
	await down.focus();
	await down.press('Enter');
	await expect(status(queue)).toHaveAttribute('data-pending', 'true');
	// Source updates do not first move focus to the lab's simulation control.
	await page
		.getByRole('button', { name: 'Remove selected entry', exact: true })
		.evaluate((node) => (node as HTMLButtonElement).click());
	await expect(row(queue, 'entry-dusk')).toHaveCount(0);
	await expect(move(queue, 'entry-window', 'down')).toBeFocused();
	await expectOrder(queue, initialOrder.slice(1));
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(queue.getByRole('alert')).toBeVisible();
	await expect(queue.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
	await expect(row(queue, 'entry-dusk')).toHaveCount(0);
	await expectOrder(queue, initialOrder.slice(1));
	await expect(receipt(queue)).toHaveText('');
	await expect(move(queue, 'entry-window', 'down')).toBeFocused();
});

test('resetting a source with the same current occurrence discards an active seek gesture', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	const seek = queue.getByRole('slider', { name: /^Seek/ });
	await seek.evaluate((node) => node.setAttribute('data-review-identity', 'same-seek-input'));
	await seek.focus();
	await seek.evaluate((node) => {
		const input = node as HTMLInputElement;
		input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
		input.value = '88';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(queue.locator('[data-knead="seek-preview"]')).toHaveText('Preview 1:28');
	await page
		.getByRole('button', { name: 'Reset this scene', exact: true })
		.evaluate((node) => (node as HTMLButtonElement).click());
	await expect(queue.locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await expect(seek).toHaveValue('42');
	await expect(seek).toBeFocused();
	await expect(seek).toHaveAttribute('data-review-identity', 'same-seek-input');
	await seek.evaluate((node) => {
		const input = node as HTMLInputElement;
		input.value = '59';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
	});
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(queue.locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await expect(page.locator('.intent-inspector pre')).toHaveText(
		'Use a player control to inspect its intent.'
	);
	await expect(seek).toBeFocused();
});

test('loss of movement capability rejects pending work and exposes an operable recovery state', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 4000);
	const queue = player(page);
	await move(queue, 'entry-window', 'down').click();
	await expect(status(queue)).toHaveAttribute('data-pending', 'true');
	await page.getByRole('checkbox', { name: /^Allow queue movement/ }).uncheck();
	await expect(queue.locator('[data-action="move-up"], [data-action="move-down"]')).toHaveCount(0);
	await expect(select(queue, 'entry-window')).toBeEnabled();
	await expectOrder(queue, initialOrder);
	await expect(status(queue)).toHaveAttribute('data-pending', 'false', { timeout: 15_000 });
	await expect(queue.getByRole('alert')).toBeVisible();
	await expect(receipt(queue)).toHaveText('');
	await expectOrder(queue, initialOrder);
	await page.getByRole('checkbox', { name: /^Allow queue movement/ }).check();
	await delay(page, 0);
	await move(queue, 'entry-window', 'down').click();
	await expectOrder(queue, [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await expect(queue.getByRole('alert')).toHaveCount(0);
	await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
});

test('publishing the same applied snapshot does not mutate its live receipt or replay movement', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const queue = player(page);
	await expect(receipt(queue)).toHaveText('');
	await page.getByRole('button', { name: 'Publish same queue snapshot', exact: true }).click();
	await expect(receipt(queue)).toHaveText('');
	await move(queue, 'entry-window', 'down').click();
	await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
	await expectQueueAtRest(queue);
	const confirmed = await order(queue);
	const announcements = await receipt(queue).evaluateHandle((node) => {
		const record = { changes: [] as string[], observer: null as MutationObserver | null };
		record.observer = new MutationObserver(() => record.changes.push(node.textContent ?? ''));
		record.observer.observe(node, { childList: true, characterData: true, subtree: true });
		return record;
	});
	for (let refresh = 0; refresh < 3; refresh += 1) {
		await page.getByRole('button', { name: 'Publish same queue snapshot', exact: true }).click();
		await expect(receipt(queue)).toHaveText('Moved Open window to position 3 of 5.');
		await expectQueueAtRest(queue);
	}
	expect(await order(queue)).toEqual(confirmed);
	expect(await announcements.evaluate((record) => record.changes)).toEqual([]);
	await announcements.evaluate((record) => record.observer?.disconnect());
	await announcements.dispose();
});

test('built-package consumers keep reorder results and motion policy independent', async ({
	page
}) => {
	const errors: string[] = [];
	onPageError(page, (message) => errors.push(message));
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page, '/consumer');
	const first = page.getByRole('region', { name: 'First package instance', exact: true });
	const second = page.getByRole('region', { name: 'Second package instance', exact: true });
	await move(first, 'entry-window', 'down').click();
	await expectOrder(first, [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await expectOrder(second, initialOrder);
	await expect(receipt(first)).toHaveText('Moved Open window to position 3 of 5.');
	await expect(receipt(second)).toHaveText('');
	const secondMove = move(second, 'entry-dusk-reprise', 'up');
	await secondMove.focus();
	await secondMove.press('Enter');
	await expectOrder(second, [
		'entry-dusk',
		'entry-window',
		'entry-orbit',
		'entry-dusk-reprise',
		'entry-afterglow'
	]);
	await expectQueueAtRest(second);
	await expect(secondMove).toBeFocused();
	await expect(second.locator('[data-knead-theme]').first()).toHaveAttribute('data-motion', 'none');
	await expect(receipt(first)).toHaveText('Moved Open window to position 3 of 5.');
	await expect(receipt(second)).toHaveText('Moved As the city slows to position 4 of 5.');
	await expect(select(first, 'entry-dusk')).toHaveAttribute('data-current', 'true');
	await expect(select(second, 'entry-dusk')).toHaveAttribute('data-current', 'true');
	expect(errors).toEqual([]);
});

test('long queue labels and native move controls remain accessible on a narrow surface', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 900 });
	await gotoApp(page);
	await delay(page, 0);
	await page.getByLabel('Fixture scene', { exact: true }).selectOption('long');
	await page.getByLabel('Motion preference', { exact: true }).selectOption('none');
	const queue = player(page);
	await select(queue, 'entry-dusk').focus();
	await page.keyboard.press('Tab');
	await expect(move(queue, 'entry-dusk', 'up')).toBeFocused();
	await page.keyboard.press('Tab');
	const down = move(queue, 'entry-dusk', 'down');
	await expect(down).toBeFocused();
	await expect(down).toHaveAccessibleName(/move down: Somewhere between/i);
	await down.press('Enter');
	await expect(rows(queue).nth(1)).toHaveAttribute('data-queue-entry-id', 'entry-dusk');
	await expect(down).toBeFocused();
	await expect(down).toBeVisible();
	expect(await queue.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true
	);
	const result = await new AxeBuilder({ page }).include('[data-knead="player-queue"]').analyze();
	expect(result.violations).toEqual([]);
});
