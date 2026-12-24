// What the board says of saving: its toast and spoken words follow the outcome the app
// gives, and say nothing of saving without one. Then Telegram's own swipes, off only while the board
// is edited, on the real adapter over a stub of Telegram. No real client is tested.
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Outcome } from '@kneadui/core';
import { expectNoAxeViolations, watchErrors } from './part-harness';

interface BoardPage {
	said: string[];
	kneadBoard: {
		outcome(next?: Outcome): void;
		fail(reason: string): void;
		edit(on: boolean): void;
		intents: { kind: string; id?: string }[];
	};
	kneadHome: { outcome(next?: Outcome): void; edit(on: boolean): void };
	kneadHostStub: { calls: { action: string; args: unknown[] }[] };
}

const shots = process.env.KNEAD_BOARD_SHOTS;
const wide = [1748, 1014] as const;
const phone = [390, 844] as const;
const reset = 'Home reset to the default layout.';
const reason = "The app can't be reached";

const board = (page: Page) => page.locator('[data-knead="widget-board"]');
const toast = (page: Page) => page.locator('[data-toast-id]');
const message = (page: Page) => toast(page).locator('[data-part="toast-message"]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tile = (page: Page, id: string) => page.locator(`[data-board-tile="${id}"]`);

async function open(
	page: Page,
	query: Record<string, string> = {},
	[width, height]: readonly [number, number] = wide,
	at = 'widget-board'
) {
	const errors = watchErrors(page);
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams({
		host: 'chatgpt',
		width: String(width),
		height: String(height),
		edit: 'on',
		motion: 'none',
		...query
	});
	await page.goto(`/consumer/${at}?${params}`);
	await expect(page.locator('main').first()).toHaveAttribute('data-ready', 'true');
	await page.evaluate(() => {
		const view = window as unknown as BoardPage;
		view.said = [];
		const region = document.querySelector('[data-part="announcements"]')!;
		new MutationObserver(() => view.said.push(region.textContent!.trim())).observe(region, {
			childList: true,
			characterData: true,
			subtree: true
		});
	});
	await (at === 'home'
		? page.evaluate(() => (window as unknown as BoardPage).kneadHome.edit(true))
		: page.evaluate(() => (window as unknown as BoardPage).kneadBoard.edit(true)));
	await expect(board(page)).toHaveAttribute('data-editing', 'true');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as BoardPage).said.length))
		.toBeGreaterThan(0);
	await forget(page);
	return errors;
}
const forget = (page: Page) =>
	page.evaluate(() => void ((window as unknown as BoardPage).said = []));
/** Everything said since the last time, in order. */
async function heard(page: Page, expected: string[]) {
	await expect
		.poll(() => page.evaluate(() => (window as unknown as BoardPage).said))
		.toEqual(expected);
	await forget(page);
}
const tell = (page: Page, next?: Outcome) =>
	page.evaluate((next) => (window as unknown as BoardPage).kneadBoard.outcome(next), next);
const fail = (page: Page) =>
	page.evaluate((why) => (window as unknown as BoardPage).kneadBoard.fail(why), reason);
const enlarge = (page: Page) =>
	page
		.getByRole('radiogroup', { name: 'Machines size', exact: true })
		.getByRole('radio', { name: 'Large' })
		.click();

for (const [size, name] of [
	[wide, 'wide'],
	[phone, 'phone']
] as const) {
	const shoot = async (page: Page, state: string) => {
		if (shots) await page.screenshot({ path: path.join(shots, `toast-${state}-${name}.png`) });
	};

	test(`${name}: with no outcome the reset says only what happened on screen`, async ({ page }) => {
		const errors = await open(page, {}, size);
		await enlarge(page);
		await forget(page);
		await button(page, 'Reset').click();
		await expect(toast(page)).toHaveAttribute('data-state', 'notice');
		await expect(toast(page)).toContainText('Home reset');
		await expect(message(page)).toHaveCount(0);
		await expect(toast(page)).not.toContainText(/confirm|sav/i);
		await heard(page, [reset]);
		await expectNoAxeViolations(page, `notice ${name}`);
		await shoot(page, 'none');
		await button(page, 'Done').click();
		await heard(page, ['Done editing.']);
		expect(errors).toEqual([]);
	});

	test(`${name}: a reset waits, then is saved, and the words follow`, async ({ page }) => {
		const errors = await open(page, { outcome: 'on' }, size);
		await enlarge(page);
		await forget(page);
		await button(page, 'Reset').click();
		await expect(toast(page)).toHaveAttribute('data-state', 'pending');
		await expect(message(page)).toHaveText('In progress');
		await heard(page, [`${reset} Layout not saved yet.`]);
		await shoot(page, 'pending');
		await tell(page, { status: 'pending', message: 'Waiting for the app' });
		await expect(message(page)).toHaveText('In progress — Waiting for the app');
		await heard(page, ['Layout not saved yet. Waiting for the app']);
		await tell(page, { status: 'confirmed' });
		await expect(toast(page)).toHaveCount(1);
		await expect(toast(page)).toHaveAttribute('data-state', 'confirmed');
		await expect(message(page)).toHaveText('Confirmed');
		await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
		await heard(page, ['Layout saved.']);
		await shoot(page, 'confirmed');
		await button(page, 'Done').click();
		await heard(page, ['Done editing. Layout saved.']);
		expect(errors).toEqual([]);
	});

	test(`${name}: a reset that fails says so, with no word of it being done`, async ({ page }) => {
		const errors = await open(page, { outcome: 'on' }, size);
		await enlarge(page);
		await button(page, 'Reset').click();
		await expect(toast(page)).toHaveAttribute('data-state', 'pending');
		await expect(tile(page, 'machines')).not.toHaveAttribute('data-board-size', 'L');
		await forget(page);
		await fail(page);
		await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
		await expect(toast(page)).toHaveCount(1);
		await expect(toast(page)).toHaveAttribute('data-state', 'failed');
		await expect(toast(page)).toContainText('Layout not saved');
		await expect(toast(page)).not.toContainText('Home reset');
		await expect(message(page)).toHaveText(`Failed: ${reason}`);
		// The old layout is back, so there is nothing to undo.
		await expect(toast(page).getByRole('button', { name: 'Undo' })).toHaveCount(0);
		await heard(page, [`Layout not saved. Failed: ${reason}`]);
		await expectNoAxeViolations(page, `failed ${name}`);
		await shoot(page, 'failed');
		await button(page, 'Done').click();
		await heard(page, [`Done editing. Layout not saved. Failed: ${reason}`]);
		expect(errors).toEqual([]);
	});
}

test('a resize shows no toast until it fails, and the failure can be dismissed', async ({
	page
}) => {
	await open(page, { outcome: 'on' });
	await enlarge(page);
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
	await expect(toast(page)).toHaveCount(0);
	await forget(page);
	await tell(page, { status: 'confirmed' });
	await expect(toast(page)).toHaveCount(0);
	await tell(page, { status: 'pending' });
	await fail(page);
	await expect(toast(page)).toContainText('Layout not saved');
	await heard(page, [`Layout not saved. Failed: ${reason}`]);
	// A retry by the app is followed too.
	await tell(page, { status: 'pending' });
	await expect(toast(page)).toHaveCount(0);
	await heard(page, ['Layout not saved yet.']);
	await fail(page);
	await expect(toast(page)).toHaveAttribute('data-state', 'failed');
	await toast(page)
		.getByRole('button', { name: /^Dismiss/ })
		.click();
	await expect(toast(page)).toHaveCount(0);
	await enlarge(page);
	await expect(toast(page)).toHaveCount(0);
});

test('the outcome of an earlier change says nothing of the next one', async ({ page }) => {
	// The app gives outcomes, but not yet for the reset.
	await open(page);
	await enlarge(page);
	await tell(page, { status: 'confirmed' });
	await forget(page);
	await button(page, 'Reset').click();
	await expect(toast(page)).toHaveAttribute('data-state', 'notice');
	await heard(page, [reset]);
	await tell(page, { status: 'pending' });
	await expect(toast(page)).toHaveAttribute('data-state', 'pending');
	await tell(page, { status: 'confirmed' });
	await expect(toast(page)).toHaveAttribute('data-state', 'confirmed');
});

test('Home hands the outcome to its board', async ({ page }) => {
	await open(page, {}, wide, 'home');
	const say = (next: Outcome) =>
		page.evaluate((next) => (window as unknown as BoardPage).kneadHome.outcome(next), next);
	await button(page, 'Hide Machines').click();
	await button(page, 'Reset').click();
	await expect(toast(page)).toHaveAttribute('data-state', 'notice');
	for (const next of [
		{ status: 'pending' },
		{ status: 'confirmed' },
		{ status: 'failed', reason }
	] as const) {
		await say(next);
		await expect(toast(page)).toHaveAttribute('data-state', next.status);
	}
});

test('a pick-up in edit mode gives one haptic, where the host has them', async ({ page }) => {
	for (const host of ['telegram', 'chatgpt']) {
		await open(page, { host });
		const box = (await tile(page, 'weather').boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2, { steps: 4 });
		await expect(page.locator('[data-board-slot="weather"]')).toHaveAttribute(
			'data-lifted',
			'true'
		);
		const felt = await page.evaluate(() =>
			(window as unknown as BoardPage).kneadHostStub.calls
				.filter(({ action }) => action === 'haptic')
				.map(({ args }) => args[0])
		);
		expect(felt).toEqual(host === 'telegram' ? ['medium'] : []);
		await page.mouse.up();
	}
});

test.describe('on Telegram', () => {
	interface TelegramPage {
		telegram: {
			stub: { verticalSwipes: boolean; pressBack(): void; calls: { method: string }[] };
			connection: {
				ready: Promise<boolean>;
				close(): void;
				port: { saveViewState(patch: object): Promise<unknown> };
			};
			edit(on: boolean): void;
			show(on: boolean): void;
		};
		Telegram: { WebApp: { disableVerticalSwipes(): void } };
	}
	const start = async (page: Page, query = '') => {
		const errors = watchErrors(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/consumer/telegram?show=home${query}`);
		await expect(page.locator('main').first()).toHaveAttribute('data-ready', 'true');
		await page.evaluate(() => (window as unknown as TelegramPage).telegram.connection.ready);
		await expect(board(page)).toBeVisible();
		return errors;
	};
	const swipes = (page: Page, on: boolean) =>
		expect
			.poll(() =>
				page.evaluate(() => (window as unknown as TelegramPage).telegram.stub.verticalSwipes)
			)
			.toBe(on);
	const edit = async (page: Page) => {
		await page.evaluate(() => (window as unknown as TelegramPage).telegram.edit(true));
		await expect(board(page)).toHaveAttribute('data-editing', 'true');
	};
	const asked = (page: Page) =>
		page.evaluate(() =>
			(window as unknown as TelegramPage).telegram.stub.calls
				.map(({ method }) => method)
				.filter((method) => method.endsWith('VerticalSwipes'))
		);

	const exits: Record<string, (page: Page) => Promise<unknown>> = {
		Done: (page) => button(page, 'Done').click(),
		Escape: (page) => page.keyboard.press('Escape'),
		Back: (page) =>
			page.evaluate(() => (window as unknown as TelegramPage).telegram.stub.pressBack()),
		'the app': (page) =>
			page.evaluate(() => (window as unknown as TelegramPage).telegram.edit(false)),
		'a hidden page': (page) =>
			page.evaluate(() => {
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
				document.dispatchEvent(new Event('visibilitychange'));
			}),
		'an unmount': (page) =>
			page.evaluate(() => (window as unknown as TelegramPage).telegram.show(false)),
		'a closed connection': (page) =>
			page.evaluate(() => (window as unknown as TelegramPage).telegram.connection.close())
	};
	for (const [name, leave] of Object.entries(exits))
		test(`vertical swipes are off only while editing, until ${name}`, async ({ page }) => {
			const errors = await start(page);
			await swipes(page, true);
			expect(await asked(page)).toEqual([]);
			await edit(page);
			await swipes(page, false);
			await leave(page);
			await swipes(page, true);
			expect(await asked(page)).toEqual(['disableVerticalSwipes', 'enableVerticalSwipes']);
			expect(errors).toEqual([]);
		});

	test('saving view state while editing does not let swipes back on', async ({ page }) => {
		const errors = await start(page);
		await edit(page);
		await swipes(page, false);
		await page.evaluate(async () => {
			const { connection } = (window as unknown as TelegramPage).telegram;
			for (const step of [1, 2]) await connection.port.saveViewState({ step });
		});
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
		expect(await asked(page)).toEqual(['disableVerticalSwipes']);
		expect(errors).toEqual([]);
	});

	test('swipes the app turned off itself stay off', async ({ page }) => {
		await start(page);
		await page.evaluate(() =>
			(window as unknown as TelegramPage).Telegram.WebApp.disableVerticalSwipes()
		);
		await edit(page);
		await button(page, 'Done').click();
		await expect(board(page)).not.toHaveAttribute('data-editing');
		await swipes(page, false);
		expect(await asked(page)).toEqual(['disableVerticalSwipes']);
	});

	test('a client before 7.7 is asked nothing', async ({ page }) => {
		const errors = await start(page, '&version=7.6');
		await edit(page);
		await button(page, 'Done').click();
		expect(await asked(page)).toEqual([]);
		expect(errors).toEqual([]);
	});
});
