import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart } from './part-harness';

const comparison = (page: Page) => page.locator('[data-knead="media-comparison"]');
const figures = (page: Page) => comparison(page).locator('figure');
const frames = (page: Page) => comparison(page).locator('[data-knead="media-frame"]');
const slider = (page: Page) => page.getByRole('slider', { name: 'Comparison reveal' });

async function chooseWipe(page: Page) {
	await page.getByRole('radio', { name: 'Wipe', exact: true }).press('Space');
	await expect(comparison(page)).toHaveAttribute('data-view', 'wipe');
	await expect(slider(page)).toHaveValue('50');
}

async function samples(page: Page, target: Locator, positions: [number, number][]) {
	const png = (await target.screenshot()).toString('base64');
	return page.evaluate(
		async ({ png, positions }) => {
			const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
			const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
			const canvas = document.createElement('canvas');
			canvas.width = bitmap.width;
			canvas.height = bitmap.height;
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(bitmap, 0, 0);
			bitmap.close();
			return positions.map(([x, y]) =>
				Array.from(
					ctx.getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), 1, 1).data
				).slice(0, 3)
			);
		},
		{ png, positions }
	);
}

test('side default, keyboard reveal and actual pixels, with the same two media nodes', async ({
	page
}) => {
	const external: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.protocol.startsWith('http') && !['127.0.0.1', 'localhost'].includes(url.hostname))
			external.push(url.href);
	});
	await openPart(page, 'media-comparison');
	await expect(page.getByText('Same public components: true', { exact: false })).toBeVisible();
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(figures(page)).toHaveCount(2);
	await expect(page.getByRole('img', { name: 'Original light gray frame' })).toBeVisible();
	await expect(page.getByRole('img', { name: 'Candidate dark gray frame' })).toBeVisible();
	await expect(slider(page)).toHaveCount(0);
	const original = frames(page).first().locator('svg');
	await original.evaluate((node) => node.setAttribute('data-pinned', 'original'));
	await frames(page)
		.last()
		.locator('svg')
		.evaluate((node) => node.setAttribute('data-pinned', 'candidate'));
	const side = page.getByRole('radio', { name: 'Side by side', exact: true });
	await side.focus();
	await side.press('ArrowRight');
	await expect(comparison(page)).toHaveAttribute('data-view', 'wipe');
	await expect(slider(page)).toHaveValue('50');
	const bed = comparison(page).locator('.bed');
	expect(
		await samples(page, bed, [
			[0.25, 0.15],
			[0.75, 0.15]
		])
	).toEqual([
		[96, 96, 96],
		[224, 224, 224]
	]);
	await slider(page).focus();
	await slider(page).press('Home');
	await expect(slider(page)).toHaveValue('0');
	expect(
		await samples(page, bed, [
			[0.25, 0.15],
			[0.75, 0.15]
		])
	).toEqual([
		[224, 224, 224],
		[224, 224, 224]
	]);
	await slider(page).press('End');
	await expect(slider(page)).toHaveValue('100');
	expect(
		await samples(page, bed, [
			[0.25, 0.15],
			[0.75, 0.15]
		])
	).toEqual([
		[96, 96, 96],
		[96, 96, 96]
	]);
	await expect(slider(page)).toHaveAttribute('aria-valuetext', '100% Restored');
	await side.press('Space');
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(original).toHaveAttribute('data-pinned', 'original');
	await expect(frames(page).last().locator('svg')).toHaveAttribute('data-pinned', 'candidate');
	await expect(frames(page)).toHaveCount(2);
	expect(external).toEqual([]);
});

test('alignment revocation during drag restores focus and cannot resurrect wipe or draft', async ({
	page
}) => {
	await openPart(page, 'media-comparison');
	await chooseWipe(page);
	await slider(page).scrollIntoViewIfNeeded();
	const box = (await slider(page).boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width * 0.5, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.75, y, { steps: 6 });
	await expect(slider(page)).not.toHaveValue('50');
	await page
		.getByRole('button', { name: 'Toggle alignment' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(comparison(page).locator('[data-comparison-layout]')).toBeFocused();
	await expect(slider(page)).toHaveCount(0);
	await page
		.getByRole('button', { name: 'Toggle alignment' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await page.mouse.up();
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await page.getByRole('button', { name: 'Toggle alignment' }).click();
	await expect(page.getByRole('button', { name: 'Toggle alignment' })).toBeFocused();
	await page.getByRole('button', { name: 'Toggle alignment' }).click();
	await expect(page.getByRole('button', { name: 'Toggle alignment' })).toBeFocused();
	await chooseWipe(page);
	await slider(page).press('End');
	await expect(slider(page)).toHaveValue('100');
	await page
		.getByRole('button', { name: 'Replace pair' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(comparison(page).locator('[data-comparison-layout]')).toBeFocused();
	await expect(frames(page).first().locator('svg rect').first()).toHaveAttribute('fill', '#d0d0d0');
	await chooseWipe(page);
	await expect(slider(page)).toHaveValue('50');
});

test('mouse preview cancellation restores previous local value, and replacement invalidates held gesture', async ({
	page
}) => {
	await openPart(page, 'media-comparison');
	await chooseWipe(page);
	await slider(page).press('ArrowRight');
	await expect(slider(page)).toHaveValue('51');
	await slider(page).scrollIntoViewIfNeeded();
	const box = (await slider(page).boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width * 0.51, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.77, y, { steps: 5 });
	await expect(slider(page)).not.toHaveValue('51');
	await page.keyboard.press('Escape');
	await expect(slider(page)).toHaveValue('51');
	await page.mouse.up();
	await expect(slider(page)).toHaveValue('51');
	await page.mouse.move(box.x + box.width * 0.51, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.8, y, { steps: 4 });
	await expect(slider(page)).not.toHaveValue('51');
	await page
		.getByRole('button', { name: 'Replace pair' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(comparison(page).locator('[data-comparison-layout]')).toBeFocused();
	await page.mouse.up();
	await chooseWipe(page);
});

test('unready and invalid geometry fail closed; mixed aspect ratio stacks in allocated narrow region', async ({
	page
}) => {
	await openPart(page, 'media-comparison');
	for (const state of ['loading', 'missing', 'error']) {
		await chooseWipe(page);
		await page.getByRole('button', { name: 'Set ' + state }).click();
		await expect(comparison(page)).toHaveAttribute('data-view', 'side');
		await expect(page.getByText('Candidate ' + state, { exact: true })).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Wipe' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Set ready' }).click();
		await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	}
	await page.getByRole('button', { name: 'Toggle mixed ratios' }).click();
	await expect(page.getByRole('radio', { name: 'Wipe' })).toHaveCount(0);
	const ref = (await frames(page).first().boundingBox())!;
	const candidate = (await frames(page).last().boundingBox())!;
	expect(ref.width / ref.height).toBeCloseTo(16 / 9, 1);
	expect(candidate.width / candidate.height).toBeCloseTo(3 / 4, 1);
	expect(candidate.x).toBeGreaterThan(ref.x);
	await page.getByRole('button', { name: 'Toggle narrow allocation' }).click();
	const narrowRef = (await frames(page).first().boundingBox())!;
	const narrowCandidate = (await frames(page).last().boundingBox())!;
	expect(narrowCandidate.y).toBeGreaterThan(narrowRef.y + narrowRef.height);
	expect(narrowCandidate.x).toBeCloseTo(narrowRef.x, 0);
	await page.getByRole('button', { name: 'Toggle invalid ratio' }).click();
	await expect(page.getByRole('radio', { name: 'Wipe' })).toHaveCount(0);
	const invalid = (await frames(page).last().boundingBox())!;
	expect(invalid.width / invalid.height).toBeCloseTo(16 / 9, 1);
	await page.setViewportSize({ width: 320, height: 844 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	await expectNoAxeViolations(page, 'narrow mixed/unready media');
});

test('neutral contain frame survives light, dark, custom and forced colors without recoloring media', async ({
	page
}) => {
	for (const query of ['mode=light', 'mode=dark', 'mode=light&custom']) {
		await page.goto('/consumer/media-comparison?' + query);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const frame = page.locator('[data-knead="media-frame"]').last();
		const style = await frame.evaluate((el) => {
			const img = el.querySelector('img')!;
			return {
				bed: getComputedStyle(el).backgroundColor,
				text: getComputedStyle(el).color,
				fit: getComputedStyle(img).objectFit,
				filter: getComputedStyle(img).filter
			};
		});
		expect(style).toEqual({
			bed: 'rgb(32, 32, 32)',
			text: 'rgb(242, 242, 242)',
			fit: 'contain',
			filter: 'none'
		});
		expect(
			await samples(page, frame, [
				[0.5, 0.1],
				[0.5, 0.5]
			])
		).toEqual([
			[32, 32, 32],
			[170, 170, 170]
		]);
		await expectNoAxeViolations(page, query);
	}
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await chooseWipe(page);
	await slider(page).press('ArrowRight');
	await expect(slider(page)).toBeFocused();
	await expectNoAxeViolations(page, 'forced colors wipe');
	const outline = await frames(page)
		.first()
		.evaluate((el) => getComputedStyle(el).outlineStyle);
	expect(outline).not.toBe('none');
	await expect(comparison(page).locator('.separator')).toBeVisible();
});

test('RTL reveal mirrors candidate pixels and has immediate state under no motion', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?dir=rtl&motion=none');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await chooseWipe(page);
	expect(
		await samples(page, comparison(page).locator('.bed'), [
			[0.25, 0.15],
			[0.75, 0.15]
		])
	).toEqual([
		[224, 224, 224],
		[96, 96, 96]
	]);
	await slider(page).press('ArrowLeft');
	await expect(slider(page)).toHaveValue('51');
	await expect(comparison(page).locator('.bed')).toHaveCSS('--reveal', '51%');
	expect(await comparison(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(
		0
	);
});

test('interactive caller content remains operable in side view but not clipped wipe layers', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?interactive');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Inspect original' }).click();
	await expect(page.getByTestId('interactions')).toHaveText('Interactions 1');
	await expect(page.getByRole('radio', { name: 'Wipe' })).toHaveCount(0);
	// Deliberately violate the owner permission contract to verify the inert-layer defense.
	await page.getByRole('button', { name: 'Toggle alignment' }).click();
	await chooseWipe(page);
	await expect(page.getByRole('button', { name: 'Inspect original' })).toHaveCount(0);
	await expect(comparison(page).locator('figure > div[inert]')).toHaveCount(2);
	await page.getByRole('radio', { name: 'Side by side', exact: true }).press('Space');
	await page.getByRole('button', { name: 'Inspect original' }).click();
	await expect(page.getByTestId('interactions')).toHaveText('Interactions 2');
});

test('native emulated touch selects a local reveal without a media request', async ({
	browser,
	baseURL
}) => {
	test.skip(browser.browserType().name() === 'firefox', 'Playwright’s Firefox has no phone mode');
	const context = await browser.newContext({
		baseURL,
		hasTouch: true,
		isMobile: true,
		viewport: { width: 390, height: 844 }
	});
	try {
		const page = await context.newPage();
		await openPart(page, 'media-comparison');
		await chooseWipe(page);
		await slider(page).scrollIntoViewIfNeeded();
		const box = (await slider(page).boundingBox())!;
		await page.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height / 2);
		const value = Number(await slider(page).inputValue());
		expect(value).toBeGreaterThan(65);
		await expect(comparison(page).locator('.bed')).toHaveCSS('--reveal', value + '%');
		await expect(
			page.getByText('Restored: ' + value + '% · Original: ' + (100 - value) + '%', { exact: true })
		).toBeVisible();
	} finally {
		await context.close();
	}
});

test('server rendering exposes both captions and media before hydration', async ({
	browser,
	baseURL
}) => {
	const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto('/consumer/media-comparison');
		await expect(comparison(page)).toHaveAttribute('data-view', 'side');
		await expect(page.getByRole('img', { name: 'Original light gray frame' })).toBeVisible();
		await expect(page.getByRole('img', { name: 'Candidate dark gray frame' })).toBeVisible();
		await expect(figures(page).locator('figcaption')).toHaveText(['Original', 'Restored']);
		await expect(page.getByRole('radio', { name: 'Wipe' })).toHaveCount(0);
	} finally {
		await context.close();
	}
});

test('programmatic side selection restores visible focus from reveal', async ({ page }) => {
	await openPart(page, 'media-comparison');
	await chooseWipe(page);
	await slider(page).focus();
	await page
		.getByRole('radio', { name: 'Side by side', exact: true })
		.evaluate((radio) => (radio as HTMLInputElement).click());
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	await expect(comparison(page).locator('[data-comparison-layout]')).toBeFocused();
});

test('revocation from a tall narrow wipe returns to a visible compact focus target', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?tall');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Toggle narrow allocation' }).click();
	await chooseWipe(page);
	await slider(page).scrollIntoViewIfNeeded();
	await slider(page).focus();
	await page
		.getByRole('button', { name: 'Toggle alignment' })
		.evaluate((button) => (button as HTMLButtonElement).click());
	const target = comparison(page).locator('[data-comparison-layout]');
	await expect(target).toBeFocused();
	await expect(target).toBeInViewport();
});

test('computed CSS RTL mirrors the reveal even without a matching dir attribute', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?css-rtl');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await chooseWipe(page);
	const bed = comparison(page).locator('.bed');
	expect(
		await samples(page, bed, [
			[0.25, 0.15],
			[0.75, 0.15]
		])
	).toEqual([
		[224, 224, 224],
		[96, 96, 96]
	]);
	await slider(page).press('ArrowLeft');
	await expect(slider(page)).toHaveValue('51');
	const rail = comparison(page).locator('[data-knead="slider"] .track');
	const fill = rail.locator('.track-fill');
	const railBox = (await rail.boundingBox())!;
	const fillBox = (await fill.boundingBox())!;
	expect(fillBox.x + fillBox.width).toBeCloseTo(railBox.x + railBox.width, 0);
	expect(fillBox.width / railBox.width).toBeCloseTo(0.51, 2);
	// The two actual painted halves agree with the CSS-computed track colors.
	const colors = await rail.evaluate((element) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d')!;
		const parse = (color: string) => {
			// Computed CSS colors can use color(srgb ...) rather than rgb(...).
			context.clearRect(0, 0, 1, 1);
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
		};
		return [
			parse(getComputedStyle(element).backgroundColor),
			parse(getComputedStyle(element.firstElementChild!).backgroundColor)
		];
	});
	expect(
		await samples(page, slider(page), [
			[0.2, 0.5],
			[0.8, 0.5]
		])
	).toEqual(colors);
});

test('local layout controls never enter owner form data or reset with the owner form', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?form');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await chooseWipe(page);
	const form = page.getByRole('form', { name: 'Owner form' });
	await slider(page).press('End');
	expect(
		await form.evaluate((el) => Array.from(new FormData(el as HTMLFormElement).entries()))
	).toEqual([['owner', 'saved']]);
	await page.getByRole('button', { name: 'Reset owner form' }).click();
	await expect(page.getByRole('radio', { name: 'Wipe', exact: true })).toBeChecked();
	await expect(slider(page)).toHaveValue('100');
	await expect(comparison(page)).toHaveAttribute('data-view', 'wipe');
});

test('a shallow missing-media frame expands to preserve wrapped fallback text', async ({
	page
}) => {
	await page.goto('/consumer/media-comparison?shallow');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Toggle narrow allocation' }).click();
	await page.getByRole('button', { name: 'Set error' }).click();
	await expect(comparison(page)).toHaveAttribute('data-view', 'side');
	const frame = frames(page).last();
	const placeholder = frame.locator('.placeholder');
	await expect(placeholder).toBeVisible();
	const box = (await frame.boundingBox())!;
	const text = (await placeholder.boundingBox())!;
	expect(text.y).toBeGreaterThanOrEqual(box.y - 1);
	expect(text.y + text.height).toBeLessThanOrEqual(box.y + box.height + 1);
	expect(box.height).toBeGreaterThan(box.width / 8);
});

test('caller media stacking cannot obscure the authorized wipe and divider stays contained', async ({
	page
}) => {
	for (const direction of ['ltr', 'rtl']) {
		await page.goto('/consumer/media-comparison?dir=' + direction);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		await frames(page)
			.first()
			.locator('svg')
			.evaluate((node) => {
				(node as SVGElement).style.zIndex = '999';
			});
		await chooseWipe(page);
		const bed = comparison(page).locator('.bed');
		await slider(page).press('End');
		expect(
			await samples(page, bed, [
				[0.25, 0.15],
				[0.75, 0.15]
			])
		).toEqual([
			[96, 96, 96],
			[96, 96, 96]
		]);
		await slider(page).press('Home');
		expect(
			await samples(page, bed, [
				[0.25, 0.15],
				[0.75, 0.15]
			])
		).toEqual([
			[224, 224, 224],
			[224, 224, 224]
		]);
		await page.locator('.allocation').evaluate((el) => {
			(el as HTMLElement).style.maxInlineSize = '150px';
		});
		await slider(page).press('End');
		await slider(page).press(direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft');
		await expect(slider(page)).toHaveValue('99');
		const stage = (await bed.boundingBox())!;
		const separator = (await bed.locator('.separator').boundingBox())!;
		expect(separator.x).toBeGreaterThanOrEqual(stage.x - 0.1);
		expect(separator.x + separator.width).toBeLessThanOrEqual(stage.x + stage.width + 0.1);
	}
});
