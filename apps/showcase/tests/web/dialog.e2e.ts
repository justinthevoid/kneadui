import { expect, test, type Page } from '@playwright/test';
import {
	expectNoAxeViolations,
	openPart,
	runningOnOpen,
	expectMotion,
	watchErrors
} from './part-harness';

const owner = (page: Page, name: string) =>
	page
		.getByRole('button', { name, exact: true })
		.evaluate((button: HTMLButtonElement) => button.click());
const modal = (page: Page) => page.getByRole('dialog', { name: 'Apply fixture change?' });
const inline = (page: Page) => page.getByRole('region', { name: 'Apply fixture change?' });

for (const host of ['none', 'chatgpt', 'claude-fullscreen', 'codex']) {
	test(`confirmation remains pending until caller outcome in ${host}`, async ({ page }) => {
		const errors = watchErrors(page);
		await openPart(page, 'dialog', { host, motion: 'none' });
		await expect(page.getByTestId('same-exports')).toHaveText('true');
		const opener = page.getByRole('button', { name: 'Open confirmation' });
		await opener.click();
		const inPlace = host === 'claude-fullscreen' || host === 'codex';
		const content = inPlace ? inline(page) : modal(page);
		await expect(content).toBeVisible();
		await expect(content).toHaveAccessibleDescription('Only the owner can report the outcome.');
		const apply = content.getByRole('button', { name: 'Apply', exact: true });
		await apply.click();
		await expect(page.getByTestId('requests')).toHaveText('1');
		await expect(content).toBeVisible();
		await expect(content.getByRole('status')).toHaveText('Pending confirmation…');
		await expect(apply).toHaveAttribute('aria-disabled', 'true');
		await apply.evaluate((button: HTMLButtonElement) => button.click());
		await page.keyboard.press('Escape');
		await expect(content).toBeVisible();
		await expect(page.getByTestId('requests')).toHaveText('1');
		await expect(page.getByTestId('closes')).toHaveText('');
		await owner(page, 'Report pending');
		await expect(content.getByRole('status')).toHaveText('Checking the fixture…');
		await owner(page, 'Report failure');
		await expect(content.getByRole('status')).toHaveText('Fixture declined the request.');
		await expect(apply).not.toHaveAttribute('aria-disabled', 'true');
		await apply.click();
		await expect(page.getByTestId('requests')).toHaveText('2');
		await expect(content.getByRole('status')).toHaveText('Pending confirmation…');
		await owner(page, 'Report confirmation');
		await expect(content).toHaveCount(0);
		await expect(opener).toBeFocused();
		await expect(page.getByTestId('closes')).toHaveText('programmatic');
		await opener.click();
		await expect(content).toBeVisible();
		await apply.click();
		await expect(page.getByTestId('requests')).toHaveText('3');
		await expect(content).toBeVisible();
		await owner(page, 'Owner closes');
		await expect(content).toHaveCount(0);
		await expect(page.getByTestId('closes')).toHaveText('programmatic,programmatic');
		expect(errors).toEqual([]);
	});
}

test('modal uses drawer scrim, keeps inset, traps focus, and returns through nested modal', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	const opener = page.getByRole('button', { name: 'Open ordinary dialog' });
	await opener.click();
	const ordinary = page.getByRole('dialog', { name: 'Ordinary dialog' });
	await expect(ordinary).toBeVisible();
	await expect(ordinary).toHaveAttribute('aria-modal', 'true');
	await expect(ordinary.getByRole('textbox', { name: 'Fixture note' })).toBeFocused();
	expect(
		await ordinary.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight - 112)
	).toBe(true);
	const outside = page.getByRole('button', { name: 'Report pending' });
	await outside.evaluate((el: HTMLElement) => el.focus());
	await expect(ordinary.getByRole('textbox', { name: 'Fixture note' })).toBeFocused();
	await ordinary.getByRole('button', { name: 'Open nested confirmation' }).click();
	const child = page.getByRole('dialog', { name: 'Nested dialog' });
	await expect(child).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(child).toHaveCount(0);
	await expect(ordinary).toBeVisible();
	await expect(ordinary.getByRole('button', { name: 'Open nested confirmation' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(ordinary).toHaveCount(0);
	await expect(opener).toBeFocused();
	await expect(page.getByTestId('closes')).toHaveText('escape');
});

test('live capability changes preserve pending intent and restore original opener', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	const opener = page.getByRole('button', { name: 'Open confirmation' });
	await opener.click();
	await modal(page).getByRole('button', { name: 'Apply' }).click();
	await owner(page, 'Toggle floating capability');
	await expect(inline(page)).toBeVisible();
	await expect(modal(page)).toHaveCount(0);
	await expect(page.locator('[data-part="scrim"]')).toHaveCount(0);
	await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('');
	await expect(inline(page).getByRole('status')).toHaveText('Pending confirmation…');
	await expect(page.getByTestId('closes')).toHaveText('');
	await owner(page, 'Toggle floating capability');
	await expect(modal(page)).toBeVisible();
	await expect(inline(page)).toHaveCount(0);
	await expect(modal(page).getByRole('status')).toHaveText('Pending confirmation…');
	await owner(page, 'Report confirmation');
	await expect(modal(page)).toHaveCount(0);
	await expect(opener).toBeFocused();
	await expect(page.getByTestId('closes')).toHaveText('programmatic');
});

test('inline dialog is not a modal and idle Escape closes locally', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'claude-fullscreen' });
	const opener = page.getByRole('button', { name: 'Open ordinary dialog' });
	await opener.click();
	const region = page.getByRole('region', { name: 'Ordinary dialog' });
	await expect(region).toBeVisible();
	await expect(region.getByRole('textbox', { name: 'Fixture note' })).toBeFocused();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('[data-part="scrim"]')).toHaveCount(0);
	await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('');
	await page.getByRole('button', { name: 'Report pending' }).focus();
	await expect(page.getByRole('button', { name: 'Report pending' })).toBeFocused();
	await region.getByRole('textbox').focus();
	await page.keyboard.press('Escape');
	await expect(region).toHaveCount(0);
	await expect(opener).toBeFocused();
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`dialog entrance uses shared ${motion} policy`, async ({ page }) => {
		await openPart(page, 'dialog', { motion, host: 'chatgpt' });
		const running = await runningOnOpen(
			page,
			'Open ordinary dialog',
			'[data-knead="dialog"] > [data-part="surface"]'
		);
		expectMotion(motion, running);
	});
}

test('pending confirm is accessible in narrow light and dark floating and inline modes', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	for (const host of ['chatgpt', 'claude-fullscreen']) {
		for (const mode of ['light', 'dark'] as const) {
			await openPart(page, 'dialog', { host, mode, motion: 'none' });
			await page.getByRole('button', { name: 'Open confirmation' }).click();
			const content = host === 'chatgpt' ? modal(page) : inline(page);
			await content.getByRole('button', { name: 'Apply' }).click();
			await expect(content.getByRole('status')).toHaveText('Pending confirmation…');
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
				true
			);
			await expectNoAxeViolations(page, host + ' ' + mode);
		}
	}
});

test('explicit pointer-enabled background above the scrim cannot activate', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	await page.getByRole('button', { name: 'Raised background' }).click();
	await expect(page.getByTestId('high-clicks')).toHaveText('1');
	await page.getByRole('button', { name: 'Open ordinary dialog' }).click();
	await expect(page.getByRole('dialog', { name: 'Ordinary dialog' })).toBeVisible();
	const box = (await page.getByRole('button', { name: 'Raised background' }).boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect(page.getByTestId('high-clicks')).toHaveText('1');
	await expect(page.getByRole('dialog', { name: 'Ordinary dialog' })).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Raised background' }).click();
	await expect(page.getByTestId('high-clicks')).toHaveText('2');
});

test('nested dialog inside right drawer centers in viewport, not drawer', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	await page.getByRole('button', { name: 'Open right drawer' }).click();
	const drawer = page.getByRole('dialog', { name: 'Right drawer' });
	const opener = drawer.getByRole('button', { name: 'Open dialog inside drawer' });
	await opener.click();
	const child = page.getByRole('dialog', { name: 'Dialog inside drawer' });
	await expect(child).toBeVisible();
	const geometry = await child.evaluate((element) => {
		const box = element.getBoundingClientRect();
		return {
			center: box.x + box.width / 2,
			viewport: innerWidth / 2,
			bottom: box.bottom,
			limit: innerHeight - 112
		};
	});
	expect(Math.abs(geometry.center - geometry.viewport)).toBeLessThanOrEqual(2);
	expect(geometry.bottom).toBeLessThanOrEqual(geometry.limit);
	await page.keyboard.press('Escape');
	await expect(child).toHaveCount(0);
	await expect(opener).toBeFocused();
	await expect(drawer).toBeVisible();
});

test('live capability changes preserve the same uncontrolled field and text selection', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	await page.getByRole('button', { name: 'Open ordinary dialog' }).click();
	const input = page.getByRole('textbox', { name: 'Fixture note' });
	await input.fill('Unsubmitted draft');
	await input.evaluate((element: HTMLInputElement) => {
		element.setSelectionRange(2, 8);
		element.dataset.identityProbe = 'original';
	});
	await owner(page, 'Toggle floating capability');
	await expect(page.getByRole('region', { name: 'Ordinary dialog' })).toBeVisible();
	await expect(input).toHaveValue('Unsubmitted draft');
	await expect(input).toHaveAttribute('data-identity-probe', 'original');
	await expect(input).toBeFocused();
	await owner(page, 'Toggle floating capability');
	await expect(page.getByRole('dialog', { name: 'Ordinary dialog' })).toBeVisible();
	await expect(input).toHaveValue('Unsubmitted draft');
	await expect(input).toHaveAttribute('data-identity-probe', 'original');
	await expect(input).toBeFocused();
	expect(
		await input.evaluate((element: HTMLInputElement) => [
			element.selectionStart,
			element.selectionEnd
		])
	).toEqual([2, 8]);
});

test('disposing an open dialog returns focus and releases scroll and pointer guards', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	const opener = page.getByRole('button', { name: 'Open confirmation' });
	await opener.click();
	await modal(page).getByRole('button', { name: 'Apply' }).focus();
	await owner(page, 'Toggle mounted');
	await expect(modal(page)).toHaveCount(0);
	await expect(opener).toBeFocused();
	await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('');
	await page.getByRole('button', { name: 'Raised background' }).click();
	await expect(page.getByTestId('high-clicks')).toHaveText('1');
	await expect(page.getByTestId('closes')).toHaveText('');
});

test('last opened sibling owns both pointer input and paint order without a portal', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	await page.evaluate(() => document.querySelector('[data-knead="portal"]')?.remove());
	await page.getByRole('button', { name: 'Open ordinary dialog' }).click();
	const ordinary = page.getByRole('dialog', { name: 'Ordinary dialog' });
	await expect(ordinary).toBeVisible();
	await owner(page, 'Open confirmation');
	await expect(modal(page)).toBeVisible();
	await modal(page).getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByTestId('requests')).toHaveText('1');
	await owner(page, 'Report confirmation');
	await expect(modal(page)).toHaveCount(0);
	await expect(ordinary).toBeVisible();
	await ordinary.getByRole('button', { name: 'Done' }).click();
	await expect(ordinary).toHaveCount(0);
});

test('disposal does not steal focus already claimed by a replacement view', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt', motion: 'none' });
	await page.getByRole('button', { name: 'Open confirmation' }).click();
	await modal(page).getByRole('button', { name: 'Apply' }).focus();
	await owner(page, 'Replace confirmation');
	await expect(modal(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Replacement action' })).toBeFocused();
	await expect(page.getByTestId('closes')).toHaveText('');
});
