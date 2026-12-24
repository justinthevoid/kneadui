// What to do with each page's live example, by keyboard alone. A part or template page with no
// entry here fails pages.e2e.ts.
import { expect, type Locator, type Page } from '@playwright/test';

export interface Example {
	page: Page;
	/** The live example's frame. */
	frame: Locator;
	/** Presses Tab, from where focus is, until the target has it. */
	tabTo(target: Locator): Promise<void>;
	press(...keys: string[]): Promise<void>;
}

/** Starts at the example's frame, so the page's own links aren't walked first. */
export async function exampleOn(page: Page): Promise<Example> {
	const frame = page.locator('.knead-example').first();
	await expect(frame.locator('astro-island[ssr]')).toHaveCount(0);
	await frame.evaluate((element) => {
		element.tabIndex = -1;
		element.focus();
	});
	return {
		page,
		frame,
		press: async (...keys) => {
			for (const key of keys) await page.keyboard.press(key);
		},
		tabTo: async (target) => {
			for (let count = 0; count < 40; count++) {
				await page.keyboard.press('Tab');
				if (await target.evaluate((element) => element === document.activeElement)) return;
			}
			throw new Error(`Tab never reached ${target}.`);
		}
	};
}

const button = (frame: Locator, name: string | RegExp) =>
	frame.getByRole('button', { name, exact: typeof name === 'string' });

/** Tabs to a button, presses it and expects words to show. */
const pressing =
	(name: string | RegExp, words: string | RegExp, key = 'Enter') =>
	async ({ frame, tabTo, press }: Example) => {
		await tabTo(button(frame, name));
		await press(key);
		await expect(frame).toContainText(words);
	};

/** Scrolls a named region with the arrow keys. */
const scrolling =
	(label: string) =>
	async ({ page, frame, tabTo }: Example) => {
		const region = frame.getByRole('region', { name: label });
		await tabTo(region);
		await expect
			.poll(async () => {
				await page.keyboard.press('ArrowDown');
				return region.evaluate((element) => element.scrollTop);
			})
			.toBeGreaterThan(0);
	};

export const keyboard: Record<string, (example: Example) => Promise<void>> = {
	'parts/theme-provider': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('radio', { name: 'Light' }));
		await press('ArrowRight');
		await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'dark');
	},
	'parts/button': async ({ frame, tabTo, press }) => {
		const favourite = button(frame, 'Favourite');
		await tabTo(favourite);
		await press('Space');
		await expect(favourite).toHaveAttribute('aria-pressed', 'true');
	},
	'parts/toolbar': pressing('Zoom in', '125%'),
	'parts/popover': async ({ page, frame, tabTo, press }) => {
		const trigger = button(frame, 'Add a note');
		await tabTo(trigger);
		await press('Enter');
		await expect(page.getByRole('dialog', { name: 'Note for the printer' })).toBeVisible();
		const note = page.getByRole('textbox', { name: 'Note' });
		if (!(await note.evaluate((element) => element === document.activeElement))) await tabTo(note);
		await page.keyboard.type('Ring twice');
		await press('Escape');
		await expect(frame).toContainText('Note: Ring twice');
		await expect(trigger).toBeFocused();
	},
	'parts/tooltip': async ({ page, frame, tabTo, press }) => {
		await tabTo(button(frame, 'Copy address'));
		await expect(page.getByRole('tooltip')).toBeVisible();
		await press('Enter');
		await expect(frame).toContainText('Copied 1 times');
	},
	'parts/menu': async ({ page, frame, tabTo, press }) => {
		const trigger = button(frame, 'Albums');
		await tabTo(trigger);
		await press('Enter');
		await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
		// Export is off, so Down skips it.
		await press('ArrowDown');
		await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
		await press('Enter');
		await expect(frame).toContainText('Last chosen: Delete');
		await expect(trigger).toBeFocused();
	},
	'parts/dialog': async ({ page, frame, tabTo, press }) => {
		await tabTo(button(frame, 'Send to print'));
		await press('Enter');
		const dialog = page.getByRole('dialog', { name: 'Send 24 prints?' });
		await expect(dialog).toBeVisible();
		await tabTo(dialog.getByRole('button', { name: 'Send', exact: true }));
		await press('Enter');
		await expect(dialog).toBeHidden();
		await expect(frame).toContainText('Sent');
		await expect(button(frame, 'Send to print')).toBeFocused();
	},
	'parts/drawer': async ({ page, frame, tabTo, press }) => {
		const trigger = button(frame, 'Choose paper');
		await tabTo(trigger);
		await press('Enter');
		const drawer = page.getByRole('dialog', { name: 'Paper' });
		await expect(drawer).toBeVisible();
		await press('Escape');
		await expect(drawer).toBeHidden();
		await expect(trigger).toBeFocused();
		await press('Enter');
		await tabTo(drawer.getByRole('button', { name: 'Gloss' }));
		await press('Enter');
		await expect(frame).toContainText('Paper: Gloss');
	},
	'parts/bottom-sheet': async ({ page, frame, tabTo, press }) => {
		await tabTo(button(frame, 'Share'));
		await press('Enter');
		const sheet = page.getByRole('dialog', { name: 'Share this album' });
		await expect(sheet).toBeVisible();
		await tabTo(sheet.getByRole('button', { name: 'Copy link' }));
		await press('Enter');
		await expect(sheet).toBeHidden();
		await expect(frame).toContainText('Link copied');
	},
	'parts/disclosure': async ({ frame, tabTo, press }) => {
		await tabTo(frame.locator('summary'));
		await press('Enter');
		await expect(frame.getByText('Left with a neighbour')).toBeVisible();
		await expect(frame).toContainText('Open');
	},
	'parts/segmented-control': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('radio', { name: 'Day' }));
		await press('ArrowRight');
		await expect(frame).toContainText('Showing one week');
	},
	'parts/radio-group': async ({ frame, tabTo, press }) => {
		// The answer already chosen is the one Tab stops at.
		await tabTo(frame.locator('[role="radio"][tabindex="0"]'));
		await press('ArrowRight');
		// With manual activation the arrows only move.
		await expect(frame).toContainText('Not rated');
		await press('Space');
		await expect(frame).toContainText('Rated 2 of 3');
	},
	'parts/tabs': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('tab', { name: 'Front' }));
		await press('ArrowRight');
		await expect(frame.getByRole('tabpanel')).toContainText('A note about the paper');
	},
	'parts/chip': async ({ frame, tabTo, press }) => {
		const unread = button(frame, /^Unread only/);
		await tabTo(unread);
		await press('Space');
		await expect(unread).toHaveAttribute('aria-pressed', 'true');
		await tabTo(button(frame, /Harbour/));
		await press('Enter');
		await expect(frame.getByText('Harbour')).toHaveCount(0);
	},
	'parts/text-field': async ({ page, frame, tabTo }) => {
		await tabTo(frame.getByRole('textbox', { name: /Album name/ }));
		await page.keyboard.type('a/b');
		await expect(frame).toContainText('A name can’t have a slash in it.');
	},
	'parts/text-area': async ({ page, frame, tabTo }) => {
		await tabTo(frame.getByRole('textbox', { name: 'Caption' }));
		await page.keyboard.type('One\nTwo');
		await expect(frame).toContainText('7 characters');
	},
	'parts/number-input': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('spinbutton', { name: /Copies/ }));
		await press('ArrowUp', 'Enter');
		await expect(frame).toContainText('Ordering 5');
	},
	'parts/file-input': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, /Remove/));
		await press('Enter');
		await expect(frame.getByText('cover-note.txt')).toHaveCount(0);
	},
	'parts/select': async ({ page, frame, tabTo, press }) => {
		const field = frame.locator('[aria-haspopup="listbox"]');
		await tabTo(field);
		await press('Enter');
		await expect(page.getByRole('listbox')).toBeVisible();
		await press('ArrowDown', 'Enter');
		await expect(field).toContainText('Gloss');
	},
	'parts/switch': async ({ frame, tabTo, press }) => {
		const control = frame.getByRole('switch');
		await tabTo(control);
		await press('Space');
		// It waits for the save before it moves.
		await expect(control).toHaveAttribute('aria-checked', 'false');
		await expect(control).toHaveAttribute('aria-checked', 'true');
	},
	'parts/checkbox': async ({ frame, tabTo, press }) => {
		const all = frame.getByRole('checkbox', { name: /Every page/ });
		await expect(all).toHaveAttribute('aria-checked', 'mixed');
		await tabTo(all);
		await press('Space');
		await expect(all).toHaveAttribute('aria-checked', 'true');
	},
	'parts/slider': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('slider'));
		await press('ArrowRight');
		await expect(frame).toContainText('Saved at 45%');
	},
	'parts/status-badge': pressing('Next report', 'Review saved'),
	'parts/live-activity': pressing('Next report from the press', '20'),
	'parts/toast': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, 'Archive album'));
		await press('Enter');
		await expect(frame).toContainText('Album archived');
		await tabTo(button(frame, /Undo/));
		await press('Enter');
		await expect(frame).toContainText('Archive undone');
	},
	'parts/action-notice': pressing('Try again', 'The printer is back'),
	'parts/meter': pressing('Print four more', '16 of 24'),
	'parts/skeleton': pressing('Finish loading', 'Two prints and a frame'),
	'parts/empty-state': pressing('Clear the search', 'No albums yet'),
	'parts/result-receipt': pressing('Check again', 'The printer has all 24 files.'),
	'parts/card': pressing('Add the address', 'It goes out with the next post.'),
	'parts/widget-board': async ({ frame, tabTo, press }) => {
		await tabTo(frame.locator('[data-knead="widget-board"] button', { hasText: 'Sales' }).first());
		await press('Enter');
		await expect(frame).toContainText('Asked to open: sales');
	},
	'parts/widget': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('radio', { name: 'Small' }));
		await press('ArrowRight');
		await expect(frame).toContainText('52°, rain from 1 PM');
	},
	'parts/table': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, /^Album/));
		await press('Enter');
		await expect(frame.getByRole('columnheader', { name: /Album/ })).toHaveAttribute(
			'aria-sort',
			'ascending'
		);
		await expect(frame.getByRole('rowheader').first()).toHaveText('Bridge');
	},
	'parts/scroll-area': scrolling('Print log'),
	'parts/metadata-list': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, 'Copy order code'));
		await press('Enter');
		await expect(frame.getByRole('status')).toContainText(/Copied|Copying isn’t allowed/);
	},
	'parts/code-block': scrolling('Reply from the printer'),
	'parts/number': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, 'Count again'));
		await press('Enter');
		await expect(frame).toContainText('Counting');
		await expect(frame.locator('[data-knead="number"]')).toHaveAttribute('data-state', 'confirmed');
	},
	'parts/trend-card': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('radio', { name: 'This week' }));
		await press('ArrowRight');
		await expect(frame).toContainText('Down 6 from the week before');
	},
	'parts/sparkline': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, 'Add a day'));
		await press('Enter');
		await expect(frame.getByRole('img', { name: 'Prints sold on the last 8 days' })).toBeVisible();
	},
	'parts/icon': async ({ frame, tabTo, press }) => {
		const alerts = button(frame, 'Alerts');
		await tabTo(alerts);
		await press('Space');
		await expect(alerts).toHaveAttribute('aria-pressed', 'true');
	},
	'parts/weather-icon': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, 'Change the weather'));
		await press('Enter');
		await expect(frame.getByRole('img', { name: 'Clear' })).toBeVisible();
	},
	'parts/media-artwork': pressing('Remove the cover', 'Add the cover'),
	'parts/media-frame': async ({ frame, tabTo, press }) => {
		const media = frame.locator('[data-knead="media-frame"]');
		const before = (await media.boundingBox())!;
		await tabTo(frame.getByRole('radio', { name: 'Wide' }));
		await press('ArrowRight');
		await expect
			.poll(async () => (await media.boundingBox())!.height)
			.toBeGreaterThan(before.height);
	},
	'parts/media-comparison': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('radio', { name: /Side by side/ }));
		await press('ArrowRight');
		const wipe = frame.getByRole('slider');
		await tabTo(wipe);
		const before = await wipe.inputValue();
		await press('ArrowRight');
		await expect(wipe).not.toHaveValue(before);
	},
	'parts/media-identity': pressing('Slow harbour', 'Recorded in one take'),
	'parts/seek-control': async ({ frame, tabTo, press }) => {
		const bar = frame.getByRole('slider');
		await tabTo(bar);
		await press('ArrowRight');
		await expect(bar).toHaveValue('65');
	},
	'parts/player-queue': async ({ frame, tabTo, press }) => {
		await tabTo(button(frame, /^Play$/));
		await press('Enter');
		await expect(button(frame, /^Pause$/)).toBeVisible();
	},
	'parts/task-panel': pressing('Start', 'Working'),
	'parts/task-steps': pressing('Approve', 'Hold it again'),
	'parts/task-composer': async ({ page, frame, tabTo, press }) => {
		await tabTo(frame.getByRole('textbox'));
		await page.keyboard.type('Twelve captions');
		await tabTo(button(frame, 'Prepare'));
		await press('Enter');
		await expect(frame).toContainText('Ready to send: Twelve captions');
	},
	'parts/context-sources': async ({ frame, tabTo, press }) => {
		await tabTo(frame.getByRole('checkbox', { name: /captions/ }));
		await press('Space');
		await expect(frame).toContainText('2 of 3 chosen');
	},
	'templates/dashboard': async ({ page, frame, tabTo, press }) => {
		const detail = button(frame, 'Where revenue came from');
		await tabTo(detail);
		await press('Enter');
		await expect(page.getByRole('dialog', { name: 'Where revenue came from' })).toBeVisible();
		await press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(detail).toBeFocused();
	},
	'templates/home': async ({ page, frame, tabTo, press }) => {
		const tile = button(frame, /^Sales/);
		await tabTo(tile);
		await press('Enter');
		await expect(page.getByRole('dialog')).toBeVisible();
		await press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(tile).toBeFocused();
	},
	'templates/review-desk': async ({ frame, tabTo, press }) => {
		// The answer already chosen is the one Tab stops at.
		await tabTo(frame.locator('[role="radio"][tabindex="0"]'));
		await press('ArrowRight', 'Space');
		await expect(frame).toContainText('Saved');
	},
	'templates/settings': async ({ frame, tabTo, press }) => {
		const control = frame.getByRole('switch');
		await tabTo(control);
		await press('Space');
		await expect(control).toHaveAttribute('aria-checked', 'false');
	}
};
