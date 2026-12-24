// The rating-control gaps a review desk found. /consumer/rating-controls renders the
// built parts with the app saving each choice as it changes and binding letter shortcuts of its own.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAxeViolations, watchErrors } from './part-harness';

async function open(page: Page, query = '', width = 390) {
	await page.setViewportSize({ width, height: 900 });
	await page.goto('/consumer/rating-controls?' + query);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const group = (page: Page, name: string) => page.getByRole('radiogroup', { name, exact: true });
const saves = (page: Page) => page.getByTestId('saves');

/** What shows a selection beyond text and fill: the edge and any inner ring. */
const edge = (element: Locator) =>
	element.evaluate((node) => {
		const style = getComputedStyle(node);
		return `${style.borderTopWidth} ${style.borderTopColor} ${style.boxShadow}`;
	});

/** A system colour as this page paints it. */
const systemColour = (page: Page, name: string) =>
	page.evaluate((colour) => {
		const probe = document.createElement('span');
		probe.style.cssText = 'forced-color-adjust: none; color: ' + colour;
		document.querySelector('[data-knead-theme]')!.append(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	}, name);

test('a scale hides its label, drops the circle and puts the number above the label', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page);
	const scale = group(page, 'Likeness');
	await expect(scale).toHaveAccessibleName('Likeness');
	expect((await scale.getByText('Likeness', { exact: true }).boundingBox())!.width).toBe(1);
	await expect(scale.locator('.indicator')).toHaveCount(0);
	const boxes = await scale.getByRole('radio').evaluateAll((radios) =>
		radios.map((radio) => {
			const { x, y, width } = radio.getBoundingClientRect();
			const number = radio.querySelector('.ordinal')!.getBoundingClientRect();
			const label = radio.querySelector('.option-label')!.getBoundingClientRect();
			return { x, y, width: Math.round(width), above: number.bottom <= label.top };
		})
	);
	expect(boxes).toHaveLength(5);
	expect(new Set(boxes.map(({ y }) => y)).size).toBe(1);
	expect(new Set(boxes.map(({ width }) => width)).size).toBe(1);
	expect(boxes.every(({ above }) => above)).toBe(true);
	// The boxes fill the section, and each choice still says its whole label.
	const row = (await page.getByTestId('scale').boundingBox())!;
	expect(boxes[4].x + boxes[4].width).toBeGreaterThan(row.x + row.width - 2);
	await expect(scale.getByRole('radio', { name: '4 · Strong resemblance' })).toBeVisible();

	// Circles stay by default, alone or above a stacked number.
	await expect(group(page, 'Standard answer').locator('.indicator')).toHaveCount(4);
	await expect(group(page, 'Stacked with circles').locator('.indicator')).toHaveCount(3);
	await expect(group(page, 'Standard answer').getByText('Standard answer')).toBeVisible();
	expect(errors).toEqual([]);
});

test('manual activation moves focus with the arrows and chooses on Space or Enter', async ({
	page
}) => {
	await open(page);
	const scale = group(page, 'Likeness');
	const radio = (n: number) => scale.getByRole('radio').nth(n - 1);
	await radio(1).focus();
	const steps = [
		['ArrowRight', 2],
		['ArrowDown', 3],
		['ArrowLeft', 2],
		['ArrowUp', 1],
		['ArrowLeft', 5],
		['ArrowRight', 1],
		['End', 5],
		['Home', 1],
		['ArrowRight', 2]
	] as const;
	for (const [key, target] of steps) {
		await page.keyboard.press(key);
		await expect(radio(target)).toBeFocused();
	}
	await expect(scale.getByRole('radio', { checked: true })).toHaveCount(0);
	await expect(saves(page)).toHaveText('');
	await page.keyboard.press('Space');
	await expect(radio(2)).toBeChecked();
	await expect(saves(page)).toHaveText('2');

	// With a choice made, the arrows still only move. Tab leaves, and returns to the choice.
	await page.keyboard.press('ArrowLeft');
	await expect(radio(1)).toBeFocused();
	await expect(radio(2)).toBeChecked();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Clear likeness' })).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(radio(2)).toBeFocused();
	await page.keyboard.press('End');
	await expect(saves(page)).toHaveText('2');
	await page.keyboard.press('Enter');
	await expect(radio(5)).toBeChecked();
	await expect(saves(page)).toHaveText('2|5');
	await radio(3).click();
	await expect(saves(page)).toHaveText('2|5|3');
	// A modified arrow is the browser's or the app's.
	await page.keyboard.press('Control+ArrowRight');
	await expect(radio(3)).toBeFocused();
	await expect(saves(page)).toHaveText('2|5|3');
});

test('manual activation holds for a named group, which stays a native radio group', async ({
	page
}) => {
	await open(page);
	const named = group(page, 'Named answer');
	const use = named.getByRole('radio', { name: 'Use as-is' });
	const work = named.getByRole('radio', { name: 'Needs work' });
	const cannot = named.getByRole('radio', { name: 'Cannot judge' });
	await use.focus();
	// The disabled option is skipped.
	await page.keyboard.press('ArrowRight');
	await expect(work).toBeFocused();
	await expect(named.getByRole('radio', { checked: true })).toHaveCount(0);
	await expect(saves(page)).toHaveText('');
	// Enter chooses, rather than sending the form.
	await page.keyboard.press('Enter');
	await expect(work).toBeChecked();
	await expect(page.getByTestId('submitted')).toHaveText('');
	await expect(saves(page)).toHaveText('needs_work');
	await page.keyboard.press('ArrowUp');
	await expect(use).toBeFocused();
	await expect(work).toBeChecked();
	// Tab leaves the group without stopping at the chosen radio on the way.
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Send answer' })).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(work).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Space');
	await expect(cannot).toBeChecked();
	await page.getByRole('button', { name: 'Send answer' }).click();
	await expect(page.getByTestId('submitted')).toHaveText('[["verdict",""]]');
});

test('the default still chooses as the arrows move', async ({ page }) => {
	await open(page);
	const standard = group(page, 'Standard answer');
	await standard.getByRole('radio', { name: 'Use as-is' }).focus();
	await page.keyboard.press('ArrowDown');
	await expect(standard.getByRole('radio', { name: 'Needs work' })).toBeChecked();
	await expect(saves(page)).toHaveText('needs_work');
});

test('right-to-left swaps the horizontal arrows under manual activation', async ({ page }) => {
	await open(page, 'dir=rtl');
	const scale = group(page, 'Likeness').getByRole('radio');
	await scale.first().focus();
	await page.keyboard.press('ArrowLeft');
	await expect(scale.nth(1)).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(scale.nth(2)).toBeFocused();
});

test('every choice carries its plain value, and the existing attribute is unchanged', async ({
	page
}) => {
	await open(page);
	const values = (name: string, attribute: string) =>
		group(page, name)
			.locator('[data-choice-value]')
			.evaluateAll((all, key) => all.map((choice) => choice.getAttribute(key)), attribute);
	const plain = ['use', 'skip', 'needs_work', ''];
	expect(await values('Answer', 'data-choice-value')).toEqual(plain);
	expect(await values('Named answer', 'data-choice-value')).toEqual(plain);
	expect(await values('Answer', 'data-value')).toEqual(plain.map((value) => 'choice:' + value));
});

for (const [mode, forced] of [
	['light', false],
	['dark', false],
	['light', true],
	['dark', true]
] as const) {
	test(`a selection without its mark still shows: ${mode}${forced ? ', forced colours' : ''}`, async ({
		page
	}) => {
		if (forced) await page.emulateMedia({ forcedColors: 'active', colorScheme: mode });
		await open(page, 'mode=' + mode);
		const highlight = await systemColour(page, 'Highlight');
		for (const name of ['Likeness', 'Answer', 'Named answer']) {
			const choices = group(page, name).locator('[data-choice-value]');
			const visual = choices.nth(2).locator('.visual');
			const rest = await edge(visual);
			const height = (await choices.nth(2).boundingBox())!.height;
			await choices.nth(2).click();
			await page.mouse.move(0, 0);
			await expect(group(page, name).getByRole('radio', { checked: true })).toHaveCount(1);
			const selected = await edge(visual);
			expect(selected, name).not.toBe(rest);
			expect(selected, name).not.toBe(await edge(choices.nth(0).locator('.visual')));
			if (forced) expect(selected, name).toContain('2px ' + highlight);
			expect((await choices.nth(2).boundingBox())!.height, name).toBe(height);
			// Hovering another choice never looks chosen.
			await choices.nth(0).hover();
			expect(await edge(choices.nth(0).locator('.visual')), name).toBe(rest);
		}

		const chips = page.getByTestId('chips');
		const eyes = chips.locator('[data-knead="chip"]').filter({ hasText: 'Eyes' });
		const before = await edge(eyes);
		const width = (await eyes.boundingBox())!.width;
		await eyes.getByRole('button').click();
		await expect(eyes.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
		await expect(eyes.locator('svg')).toHaveCount(0);
		const chosen = await edge(eyes);
		expect(chosen).not.toBe(before);
		if (forced) expect(chosen).toContain('2px ' + highlight);
		// Leaving the mark out also keeps the row still.
		else expect((await eyes.boundingBox())!.width).toBe(width);
		await expect(chips.locator('[data-knead="chip"]').nth(2).locator('svg')).toHaveCount(1);
	});
}

test('a Tooltip button is a toggle, takes a class and is described once', async ({ page }) => {
	await open(page);
	const compare = page.getByRole('button', { name: 'Compare' });
	await expect(compare).toHaveClass(/(^| )canvas-tool( |$)/);
	await expect(page.locator('.canvas-tool-root')).toHaveAttribute('data-knead', 'tooltip');
	await expect(compare).toHaveAttribute('aria-pressed', 'false');
	const rest = await edge(compare.locator('.visual'));
	await compare.click();
	await page.mouse.move(0, 0);
	await expect(compare).toHaveAttribute('aria-pressed', 'true');
	expect(await edge(compare.locator('.visual'))).not.toBe(rest);
	await expect(compare).toHaveAccessibleDescription('Compare with the reference');

	// Text that repeats the name shows on focus and is not spoken again.
	const undo = page.getByRole('button', { name: 'Undo' });
	await expect(undo).not.toHaveAttribute('aria-pressed');
	await expect(undo).toHaveAccessibleDescription('');
	await undo.focus();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Shift+Tab');
	await expect(undo).toBeFocused();
	await expect(page.getByRole('tooltip')).toHaveText('Undo');
	await expect(undo).toHaveAccessibleDescription('');
	await expect(undo).not.toHaveAttribute('aria-describedby');
});

test('a disabled button can keep its reason out of sight and still give it', async ({ page }) => {
	await open(page);
	const actions = page.getByTestId('actions');
	for (const [name, reason] of [
		['Pin issue', 'Rate the quality first.'],
		['Mark area', 'Unlock the group first.']
	]) {
		const button = actions.getByRole('button', { name });
		await expect(button).toBeDisabled();
		await expect(button).toHaveAccessibleDescription(reason);
		const hint = actions.getByText(reason);
		await expect(hint).toHaveCSS('clip-path', 'inset(50%)');
		expect((await hint.boundingBox())!.width).toBe(1);
		// Hidden from sight only: the reason stays in the accessibility tree.
		expect(await actions.ariaSnapshot()).toContain(reason);
	}
	expect((await actions.getByText('Nothing to redo.').boundingBox())!.width).toBeGreaterThan(20);

	await page.getByRole('button', { name: 'Toggle lock' }).click();
	const pin = actions.getByRole('button', { name: 'Pin issue' });
	await expect(pin).toBeEnabled();
	await pin.hover();
	await expect(page.getByRole('tooltip')).toHaveText('Rate the quality first.');
});

test('a name repeated inline is read once where the host forbids floating panels', async ({
	page
}) => {
	await open(page, 'host=claude-fullscreen');
	const actions = page.getByTestId('actions');
	await expect(actions.locator('[data-part="hint"]').filter({ hasText: /^Undo$/ })).toBeVisible();
	expect((await actions.ariaSnapshot()).match(/Undo/g)).toHaveLength(1);
});

test('a StatusBadge takes a class and says each thing once', async ({ page }) => {
	await open(page);
	const badge = page.getByTestId('status').locator('[data-knead="status"]');
	const spoken = [
		'Offline · on this device',
		'Review stored',
		'On this device — Pending',
		'Error log — Saved',
		'Error log — Error'
	];
	for (const [index, text] of spoken.entries()) {
		await expect(badge.nth(index).getByRole('status')).toHaveText(text);
		await expect(badge.nth(index)).toHaveText(text);
	}
	await expect(page.locator('.save-status')).toHaveAttribute('data-state', 'offline');
	await expect(page.locator('.log-status')).toHaveAttribute('data-state', 'saved');
	await expect(page.locator('.plain-status')).toHaveText('Plain');
	await expect(page.locator('.plain-status').getByRole('status')).toHaveCount(0);
});

test("the documented guard lets an app's shortcuts work beside a SegmentedControl", async ({
	page
}) => {
	await open(page);
	const heard = page.getByTestId('heard');
	const mode = group(page, 'Mode');
	await mode.getByRole('radio', { name: 'Quick' }).click();
	await expect(mode.getByRole('radio', { name: 'Quick' })).toBeFocused();
	await page.keyboard.press('e');
	await expect(heard).toHaveText('e');
	await expect(mode.getByRole('radio', { name: 'Quick' })).toBeChecked();
	// The group keeps its own keys.
	await page.keyboard.press('ArrowRight');
	await expect(mode.getByRole('radio', { name: 'Detailed' })).toBeChecked();
	await expect(heard).toHaveText('e');
	// Typing is typing, and elsewhere the arrow is the app's again.
	const note = page.getByRole('textbox', { name: 'Note' });
	await note.pressSequentially('eye');
	await expect(note).toHaveValue('eye');
	await expect(heard).toHaveText('e');
	await note.blur();
	await page.keyboard.press('ArrowRight');
	await expect(heard).toHaveText('e|ArrowRight');
});

test('choices keep 44px targets at touch density', async ({ page }) => {
	await open(page, 'density=touch', 320);
	const small = await page
		.locator('[data-choice-value]')
		.evaluateAll((all) =>
			all
				.map((choice) => choice.getBoundingClientRect())
				.filter(({ width, height }) => width < 43.99 || height < 43.99)
		);
	expect(small).toEqual([]);
});

for (const mode of ['light', 'dark'] as const) {
	test(`axe and narrow, enlarged widths hold with selections made, ${mode}`, async ({
		page
	}, info) => {
		await open(page, 'mode=' + mode);
		await group(page, 'Likeness').getByRole('radio').nth(3).click();
		await group(page, 'Answer').getByRole('radio').nth(2).click();
		await page.getByRole('button', { name: 'Eyes' }).click();
		await page.getByRole('button', { name: 'Compare' }).click();
		await page.mouse.move(0, 0);
		await expectNoAxeViolations(page, 'rating controls ' + mode);
		await page.screenshot({ path: info.outputPath(`rating-${mode}.png`), fullPage: true });
		await page.setViewportSize({ width: 320, height: 900 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
		await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			321
		);
	});
}
