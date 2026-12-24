import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, openPart } from './part-harness';

test('controlled comparison accepts only the previewed native value and restores confirmed position', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	await slider.focus();
	await slider.press('ArrowRight');
	await expect(page.getByTestId('requested')).toHaveText('Requested 45%');
	await expect(slider).toHaveValue('40');
	await expect(slider).toHaveAttribute('aria-busy', 'true');
	await expect(slider).toBeEnabled();
	await page.getByRole('button', { name: 'Confirm request' }).click();
	await expect(slider).toHaveValue('45');
	await slider.evaluate((input) => {
		const range = input as HTMLInputElement;
		range.value = '70';
		range.dispatchEvent(new Event('input', { bubbles: true }));
		range.value = '90';
		range.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
	await expect(slider).toHaveValue('45');
	// A matching input/change pair may be delivered in one task without rendering a draft.
	await slider.evaluate((input) => {
		const range = input as HTMLInputElement;
		range.value = '65';
		range.dispatchEvent(new Event('input', { bubbles: true }));
		range.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('requested')).toHaveText('Requested 65%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 2');
	await expect(slider).toHaveValue('45');
	await expect(slider).toHaveAttribute('aria-valuetext', '45%');
});

test('native keyboard, forced colors, reduced/none and disabled remain operable', async ({
	page,
	browserName
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await openPart(page, 'slider', { mode: 'dark', motion: 'system' });
	await expect(page.locator('[data-motion="reduced"]').first()).toBeVisible();
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	await expectNoAxeViolations(page, 'slider dark');
	await openPart(page, 'slider', { mode: 'dark', motion: 'none' });
	await expect(page.locator('[data-motion="none"]').first()).toBeVisible();
	await page.emulateMedia({ forcedColors: 'active' });
	await slider.focus();
	await slider.press('End');
	await expect(page.getByTestId('requested')).toHaveText('Requested 100%');
	await expect(slider).toBeFocused();
	await expect(slider).toHaveAttribute('aria-valuetext', '40%');
	const style = await slider.evaluate((range) => {
		const css = getComputedStyle(range);
		return {
			appearance: css.appearance,
			outline: css.outlineStyle,
			width: parseFloat(css.outlineWidth)
		};
	});
	expect(style.appearance).toBe('auto');
	expect(style.outline).not.toBe('none');
	expect(style.width).toBeGreaterThanOrEqual(2);
	if (browserName !== 'webkit') await expectNoAxeViolations(page, 'slider forced colors');
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	await expect(slider).toBeDisabled();
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('touch tap commits one intent without changing the confirmed value', async ({
	browser,
	baseURL,
	browserName
}) => {
	test.skip(
		browserName === 'webkit',
		'Playwright’s WebKit sends a tapped range no change event; needs a real iPhone'
	);
	const context = await browser.newContext({
		baseURL,
		hasTouch: true,
		isMobile: true,
		viewport: { width: 390, height: 844 }
	});
	try {
		const page = await context.newPage();
		await openPart(page, 'slider');
		const slider = page.getByRole('slider', { name: 'Comparison reveal' });
		const box = (await slider.boundingBox())!;
		await page.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height / 2);
		await expect(page.getByTestId('commits')).toHaveText('Commits 1');
		await expect(slider).toHaveValue('40');
	} finally {
		await context.close();
	}
});

test('mouse drag previews without committing and emits one intent on release', async ({ page }) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const box = (await slider.boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width * 0.4, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.8, y, { steps: 8 });
	await expect(slider).not.toHaveValue('40');
	await expect(page.getByTestId('confirmed')).toHaveText('Confirmed 40%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	const previewed = await slider.inputValue();
	await page.mouse.up();
	await expect(page.getByTestId('requested')).toHaveText('Requested ' + previewed + '%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
	await expect(slider).toHaveValue('40');
	await expect(slider).toBeFocused();
});

test('source replacement during a native mouse drag discards stale release and permits a new gesture', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const box = (await slider.boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width * 0.4, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.7, y, { steps: 6 });
	await expect(slider).not.toHaveValue('40');
	await page
		.getByRole('button', { name: 'Replace source' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(slider).toHaveValue('40');
	await page.mouse.move(box.x + box.width * 0.9, y, { steps: 4 });
	await page.mouse.up();
	await expect(slider).toHaveValue('40');
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	await expect(slider).toBeFocused();
	await slider.press('ArrowRight');
	await expect(page.getByTestId('requested')).toHaveText('Requested 45%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('RTL uses a mirrored track direction and keyboard and pointer values agree', async ({
	page
}) => {
	await page.goto('/consumer/slider?dir=rtl');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	await expect(slider).toHaveCSS('direction', 'rtl');
	const rail = page.locator('[data-knead="slider"] .track');
	const fill = rail.locator('.track-fill');
	const railBox = (await rail.boundingBox())!;
	const fillBox = (await fill.boundingBox())!;
	expect(fillBox.x + fillBox.width).toBeCloseTo(railBox.x + railBox.width, 0);
	expect(fillBox.width / railBox.width).toBeCloseTo(0.4, 2);
	await slider.focus();
	await slider.press('ArrowLeft');
	await expect(page.getByTestId('requested')).toHaveText('Requested 45%');
	await expect(slider).toHaveValue('40');
	await page.getByRole('button', { name: 'Confirm request' }).click();
	await expect(slider).toHaveValue('45');
	const box = (await slider.boundingBox())!;
	await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
	const requested = Number(
		(await page.getByTestId('requested').innerText()).match(/([0-9]+)%/)?.[1]
	);
	expect(requested).toBeGreaterThan(70);
	await expect(page.getByTestId('commits')).toHaveText('Commits 2');
	await expect(slider).toHaveValue('45');
});

test('local reveal consumers can update the caller value continuously without losing a commit', async ({
	page
}) => {
	await page.goto('/consumer/slider?policy=live');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const box = (await slider.boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width * 0.4, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.75, y, { steps: 6 });
	const previewed = await slider.inputValue();
	expect(Number(previewed)).toBeGreaterThan(65);
	await expect(page.getByTestId('confirmed')).toHaveText('Confirmed ' + previewed + '%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	await page.mouse.up();
	await expect(page.getByTestId('requested')).toHaveText('Requested ' + previewed + '%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
	await expect(slider).toHaveValue(previewed);
});

test('native emulated touch drag previews then commits once and a cancellation restores the caller value', async ({
	browser,
	baseURL,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Uses Chrome’s DevTools protocol');
	const context = await browser.newContext({
		baseURL,
		hasTouch: true,
		isMobile: true,
		viewport: { width: 390, height: 844 }
	});
	try {
		const page = await context.newPage();
		await openPart(page, 'slider');
		const slider = page.getByRole('slider', { name: 'Comparison reveal' });
		const box = (await slider.boundingBox())!;
		const y = Math.round(box.y + box.height / 2);
		const cdp = await context.newCDPSession(page);
		async function touch(
			type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
			ratio?: number
		) {
			await cdp.send('Input.dispatchTouchEvent', {
				type,
				touchPoints:
					ratio === undefined ? [] : [{ x: Math.round(box.x + box.width * ratio), y, id: 1 }]
			});
		}
		await touch('touchStart', 0.4);
		for (const ratio of [0.48, 0.55, 0.65, 0.78]) await touch('touchMove', ratio);
		await expect(slider).not.toHaveValue('40');
		await expect(page.getByTestId('commits')).toHaveText('Commits 0');
		const previewed = await slider.inputValue();
		await touch('touchEnd');
		await expect(page.getByTestId('requested')).toHaveText('Requested ' + previewed + '%');
		await expect(page.getByTestId('commits')).toHaveText('Commits 1');
		await expect(slider).toHaveValue('40');

		await touch('touchStart', 0.4);
		for (const ratio of [0.46, 0.55, 0.68]) await touch('touchMove', ratio);
		await expect(slider).not.toHaveValue('40');
		await touch('touchCancel');
		await expect(slider).toHaveValue('40');
		await expect(page.getByTestId('commits')).toHaveText('Commits 1');
		await page.touchscreen.tap(box.x + box.width * 0.2, y);
		await expect(page.getByTestId('commits')).toHaveText('Commits 2');
		await expect(slider).toHaveValue('40');
	} finally {
		await context.close();
	}
});

test('an ambiguous native pointer blur allows only the matching release change', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	await slider.focus();
	await slider.evaluate((el) => {
		const input = el as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 21 })
		);
		input.value = '70';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		// A real element blur with no next target is the WebKit focus ordering.
		input.blur();
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 21 }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('requested')).toHaveText('Requested 70%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
	await expect(slider).toHaveValue('40');
	await slider.focus();
	await slider.evaluate((el) => {
		const input = el as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 22 })
		);
		input.value = '65';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.blur();
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 22 }));
		// A release with no change must clean up, not invent a commit.
	});
	await expect(slider).toHaveValue('40');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
	await slider.dispatchEvent('change');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('explicit focus transfer and window blur still invalidate a held pointer draft', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const outside = page.getByRole('button', { name: 'Replace source' });
	for (const reason of ['focus transfer', 'window blur']) {
		await slider.focus();
		await slider.evaluate((el) => {
			const input = el as HTMLInputElement;
			input.dispatchEvent(
				new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 23 })
			);
			input.value = '80';
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await expect(slider).toHaveValue('80');
		if (reason === 'focus transfer') await outside.focus();
		else await page.evaluate(() => window.dispatchEvent(new FocusEvent('blur')));
		await expect(slider).toHaveValue('40');
		await slider.evaluate((el) => {
			window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 23 }));
			el.dispatchEvent(new Event('change', { bubbles: true }));
		});
		await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	}
	await slider.focus();
	await slider.press('ArrowRight');
	await expect(page.getByTestId('requested')).toHaveText('Requested 45%');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('an enclosing pointer-focus fallback does not authorize unrelated focus changes', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const group = page.getByRole('region', { name: 'Comparison reveal example' });
	await group.evaluate((element) => element.setAttribute('tabindex', '-1'));
	await slider.focus();
	await slider.evaluate((el) => {
		const input = el as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 24 })
		);
		input.value = '70';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.closest('section')?.focus();
	});
	await expect(slider).toHaveValue('70');
	await expect(group).toBeFocused();
	await page.getByRole('button', { name: 'Replace source' }).focus();
	await expect(slider).toHaveValue('40');
	await slider.evaluate((el) => {
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 24 }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	await slider.focus();
	await slider.press('ArrowRight');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('review regression: Escape cancels a held range gesture after enclosing focus handoff', async ({
	page
}) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const group = page.getByRole('region', { name: 'Comparison reveal example' });
	await group.evaluate((element) => element.setAttribute('tabindex', '-1'));
	await slider.focus();
	await slider.evaluate((element) => {
		const input = element as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 29 })
		);
		input.value = '70';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.closest('section')?.focus();
	});
	await expect(group).toBeFocused();
	await expect(slider).toHaveValue('70');
	await page.keyboard.press('Escape');
	await expect(slider).toHaveValue('40');
	await slider.evaluate((element) => {
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 29 }));
		element.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
	await slider.focus();
	await slider.press('ArrowRight');
	await expect(page.getByTestId('commits')).toHaveText('Commits 1');
});

test('focus transfer inside one shadow root cancels a retained pointer draft', async ({ page }) => {
	await openPart(page, 'slider');
	await page.getByRole('button', { name: 'Mount shadow range' }).click();
	const slider = page.getByRole('slider', { name: 'Shadow reveal' });
	const group = page.getByRole('region', { name: 'Shadow range region' });
	await slider.focus();
	await slider.evaluate((element) => {
		const input = element as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, composed: true, button: 0, pointerId: 26 })
		);
		input.value = '75';
		input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
		input.closest('section')?.focus();
	});
	await expect(slider).toHaveValue('75');
	await expect(group).toBeFocused();
	await page.getByRole('button', { name: 'Shadow sibling control' }).focus();
	await slider.evaluate((element) => {
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 26 }));
		element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
	});
	await expect(page.getByTestId('shadow-commits')).toHaveText('Commits 0');
	await expect(page.getByTestId('shadow-cancels')).toHaveText('Cancels 1');
	await expect(slider).toHaveValue('40');
});

test('re-review: held range cannot consume Escape from a different control', async ({ page }) => {
	await openPart(page, 'slider');
	const slider = page.getByRole('slider', { name: 'Comparison reveal' });
	const group = page.getByRole('region', { name: 'Comparison reveal example' });
	const outside = page.getByRole('button', { name: 'Replace source' });
	await group.evaluate((el) => el.setAttribute('tabindex', '-1'));
	await outside.evaluate((el) => {
		el.addEventListener('focusin', (event) => event.stopPropagation());
		el.addEventListener('keydown', (event) => {
			if ((event as KeyboardEvent).key === 'Escape') (el as HTMLElement).dataset.escaped = 'yes';
		});
	});
	await slider.focus();
	await slider.evaluate((el) => {
		const input = el as HTMLInputElement;
		input.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 31 })
		);
		input.value = '70';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.closest('section')?.focus();
	});
	await expect(group).toBeFocused();
	await outside.focus();
	await page.keyboard.press('Escape');
	await expect(outside).toHaveAttribute('data-escaped', 'yes');
	await expect(slider).toHaveValue('40');
	await slider.evaluate((el) => {
		window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 31 }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await expect(page.getByTestId('commits')).toHaveText('Commits 0');
});
