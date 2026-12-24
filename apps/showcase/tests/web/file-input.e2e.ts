import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

const picker = (page: Page) => page.locator('#inspiration');
const rows = (page: Page) =>
	page
		.getByRole('group', { name: 'Inspiration images selected files' })
		.locator('li[data-file-id]');
const events = (page: Page) => page.getByTestId('events');
const last = async (page: Page) =>
	JSON.parse((await page.getByTestId('last-selection').textContent())!);
const owner = async (page: Page) => JSON.parse((await page.getByTestId('owner').textContent())!);
const image = (name = 'reference.png') => ({
	name,
	mimeType: 'image/png',
	buffer: Buffer.from('synthetic metadata fixture')
});

async function nativePick(
	page: Page,
	files: ReturnType<typeof image> | ReturnType<typeof image>[]
) {
	const pending = page.waitForEvent('filechooser');
	await picker(page).click();
	const chooser = await pending;
	await chooser.setFiles(files);
}

async function dropFiles(
	page: Page,
	id: string,
	specs: { name: string; type: string; size: number }[]
) {
	return page
		.locator('#' + id)
		.locator('xpath=..')
		.evaluate(async (surface, files) => {
			const transfer = new DataTransfer();
			for (const f of files)
				transfer.items.add(
					new File([new Uint8Array(f.size)], f.name, { type: f.type, lastModified: 0 })
				);
			const over = new DragEvent('dragover', {
				bubbles: true,
				cancelable: true,
				dataTransfer: transfer
			});
			const drop = new DragEvent('drop', {
				bubbles: true,
				cancelable: true,
				dataTransfer: transfer
			});
			surface.dispatchEvent(over);
			await Promise.resolve();
			const highlighted = surface.getAttribute('data-dragging');
			surface.dispatchEvent(drop);
			return {
				prevented: over.defaultPrevented && drop.defaultPrevented,
				highlighted,
				effect: transfer.dropEffect
			};
		}, specs);
}

async function forbidFileAccess(page: Page) {
	await page.evaluate(() => {
		const forbidden = () => {
			throw new Error('FileInput attempted file access or transfer');
		};
		Object.defineProperty(window, 'FileReader', {
			value: class {
				constructor() {
					forbidden();
				}
			},
			configurable: true
		});
		for (const name of ['arrayBuffer', 'bytes', 'text', 'stream'] as const)
			if (name in Blob.prototype)
				Object.defineProperty(Blob.prototype, name, { value: forbidden, configurable: true });
		Object.defineProperty(URL, 'createObjectURL', { value: forbidden, configurable: true });
		Object.defineProperty(window, 'fetch', { value: forbidden, configurable: true });
		Object.defineProperty(XMLHttpRequest.prototype, 'send', {
			value: forbidden,
			configurable: true
		});
	});
	const requests: string[] = [];
	page.on('request', (r) => requests.push(r.url()));
	const errors = watchErrors(page);
	return { requests, errors };
}

test('native picker has label, owner requirement, hints, no native serialization', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'file-input');
	const input = picker(page);
	await expect(page.getByTestId('same-parts')).toHaveText('true');
	await expect(input).toHaveAccessibleName('Inspiration images');
	await expect(input).toHaveAccessibleDescription(
		/Keep the original image bytes.*No files selected.*At least one file is required.*PNG or JPEG/
	);
	await expect(input).toHaveAttribute('accept', 'image/png,image/jpeg');
	await expect(input).toHaveAttribute('multiple', '');
	await expect(input).not.toHaveAttribute('name', /./);
	expect(
		await input.evaluate((el: HTMLInputElement) => ({
			required: el.required,
			valid: el.validity.valid,
			formKeys: [...new FormData(el.form!).keys()]
		}))
	).toEqual({ required: false, valid: true, formKeys: [] });
	await input.focus();
	await expect(input).toBeFocused();
	await expect(input.locator('xpath=../..')).toHaveCSS('outline-style', 'solid');
	await page.getByRole('button', { name: 'Submit locally' }).click();
	await expect(page.getByTestId('submits')).toHaveText('1');
	await expect(input).toHaveAttribute('aria-invalid', 'true');
	await expect(input).toHaveAccessibleDescription(/Choose at least one reference/);
	expect(errors).toEqual([]);
});

test('actual chooser preserves repeated file occurrences, order, identity and role ownership', async ({
	page
}) => {
	await openPart(page, 'file-input');
	await nativePick(page, [image(), image()]);
	await expect(events(page)).toHaveText('1');
	await expect(rows(page)).toHaveCount(2);
	expect(await last(page)).toMatchObject({
		origin: 'picker',
		identity: true,
		files: [{ name: 'reference.png' }, { name: 'reference.png' }]
	});
	const items = await owner(page);
	expect(
		items.map((x: { id: string; role: string; original: boolean }) => [x.id, x.role, x.original])
	).toEqual([
		['ref-1', 'Composition', true],
		['ref-2', 'Inspiration', true]
	]);
	await expect(picker(page)).toHaveValue('');
	await page.getByRole('button', { name: 'Reverse owner order' }).click();
	await expect(rows(page).first()).toHaveAttribute('data-file-id', 'ref-2');
	await expect(rows(page).last()).toHaveAttribute('data-file-id', 'ref-1');
	await expect(page.getByTestId('role-ref-1')).toHaveText('Composition');
	await expect(page.getByTestId('role-ref-2')).toHaveText('Inspiration');
});

test('same file can be selected again; row reselect keeps occurrence and role', async ({
	page
}) => {
	await openPart(page, 'file-input');
	const { requests, errors } = await forbidFileAccess(page);
	await nativePick(page, image());
	await nativePick(page, image());
	await expect(events(page)).toHaveText('2');
	await expect(rows(page)).toHaveCount(2);
	const reselect = page.getByRole('button', {
		name: 'Reselect file 1: reference.png',
		exact: true
	});
	await reselect.focus();
	const pending = page.waitForEvent('filechooser');
	await page.keyboard.press('Enter');
	const chooser = await pending;
	expect(chooser.isMultiple()).toBe(false);
	await chooser.setFiles(image('replacement.png'));
	await expect(events(page)).toHaveText('3');
	await expect(rows(page)).toHaveCount(2);
	expect(await last(page)).toMatchObject({
		origin: 'picker',
		replaceId: 'ref-1',
		identity: true,
		files: [{ name: 'replacement.png' }]
	});
	expect((await owner(page))[0]).toMatchObject({
		id: 'ref-1',
		name: 'replacement.png',
		role: 'Composition',
		original: true
	});
	await expect(picker(page)).toHaveAttribute('multiple', '');
	expect(requests).toEqual([]);
	expect(errors).toEqual([]);
});

test('cancel leaves the queue intact and does not leak replacement target', async ({ page }) => {
	await openPart(page, 'file-input');
	await nativePick(page, image());
	const pending = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Reselect file 1: reference.png' }).click();
	await pending;
	// Browser automation cannot press the OS dialog Cancel button; inject its native event.
	await picker(page).dispatchEvent('cancel');
	await expect(events(page)).toHaveText('1');
	await expect(rows(page)).toHaveCount(1);
	await expect(picker(page)).toHaveAttribute('multiple', '');
	await nativePick(page, image('extra.png'));
	await expect(events(page)).toHaveText('2');
	expect(await last(page)).not.toHaveProperty('replaceId');
	await expect(rows(page)).toHaveCount(2);
});

test('remove is an intent; retained rows keep focus and removed rows restore picker focus', async ({
	page
}) => {
	await openPart(page, 'file-input');
	await nativePick(page, [image(), image()]);
	await page.getByRole('button', { name: 'Toggle retain on remove' }).click();
	const remove = page.getByRole('button', { name: 'Remove file 1: reference.png', exact: true });
	await remove.focus();
	await page.keyboard.press('Space');
	await expect(page.getByTestId('removals')).toHaveText('1');
	await expect(rows(page)).toHaveCount(2);
	await expect(remove).toBeFocused();
	await page.getByRole('button', { name: 'Toggle retain on remove' }).click();
	await remove.focus();
	await page.keyboard.press('Enter');
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toHaveAttribute('data-file-id', 'ref-2');
	await expect(page.getByTestId('last-removal')).toHaveText('"ref-1"');
	await expect(picker(page)).toBeFocused();
});

test('drop preserves a 24 MiB file and original objects without reads, encoding, URLs or network', async ({
	page
}) => {
	await openPart(page, 'file-input');
	const { requests, errors } = await forbidFileAccess(page);
	const result = await dropFiles(page, 'inspiration', [
		{ name: 'large-reference.png', type: 'image/png', size: 24 * 1024 * 1024 }
	]);
	expect(result.prevented).toBe(true);
	await expect(events(page)).toHaveText('1');
	expect(await last(page)).toMatchObject({
		origin: 'drop',
		identity: true,
		files: [{ name: 'large-reference.png', type: 'image/png', size: 25165824 }]
	});
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('24 MiB');
	await expect(rows(page).first().locator('.metadata')).toHaveAttribute('title', '25165824 bytes');
	expect((await owner(page))[0].original).toBe(true);
	expect(errors).toEqual([]);
	expect(requests).toEqual([]);
});

test('owner controls invalid type, size and single-file drop rejection', async ({ page }) => {
	await openPart(page, 'file-input');
	await nativePick(page, image());
	await picker(page).setInputFiles({
		name: 'wrong.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('fixture')
	});
	await expect(events(page)).toHaveText('2');
	await expect(rows(page)).toHaveCount(1);
	await expect(picker(page)).toHaveAttribute('aria-invalid', 'true');
	await expect(picker(page)).toHaveAccessibleDescription(/Select a PNG or JPEG image/);
	await dropFiles(page, 'inspiration', [
		{ name: 'oversized.png', type: 'image/png', size: 65 * 1024 * 1024 }
	]);
	await expect(events(page)).toHaveText('3');
	await expect(rows(page)).toHaveCount(1);
	await expect(picker(page)).toHaveAccessibleDescription(/64 MiB reference limit/);
	const source = page.locator('#source');
	await expect(source).not.toHaveAttribute('multiple', '');
	await dropFiles(page, 'source', [
		{ name: 'a.png', type: 'image/png', size: 4 },
		{ name: 'b.png', type: 'image/png', size: 4 }
	]);
	await expect(source).toHaveAccessibleDescription(/Choose exactly one source image/);
	await expect(
		page.getByRole('group', { name: 'Edit source selected files' }).locator('li')
	).toHaveCount(0);
	await dropFiles(page, 'source', [{ name: 'a.png', type: 'image/png', size: 4 }]);
	await expect(
		page.getByRole('group', { name: 'Edit source selected files' }).locator('li')
	).toHaveCount(1);
});

test('disabled, read-only and disabled drop preserve entries without selection intents', async ({
	page
}) => {
	await openPart(page, 'file-input');
	await nativePick(page, image());
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	await expect(picker(page)).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Remove file 1: reference.png' })).toBeDisabled();
	expect(
		(await dropFiles(page, 'inspiration', [{ name: 'x.png', type: 'image/png', size: 4 }]))
			.prevented
	).toBe(true);
	await expect(events(page)).toHaveText('1');
	await expect(rows(page)).toHaveCount(1);
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	await page.getByRole('button', { name: 'Toggle read-only' }).click();
	await expect(picker(page)).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Reselect file 1: reference.png' })).toBeDisabled();
	await dropFiles(page, 'inspiration', [{ name: 'x.png', type: 'image/png', size: 4 }]);
	await expect(events(page)).toHaveText('1');
	await page.getByRole('button', { name: 'Toggle read-only' }).click();
	await page.getByRole('button', { name: 'Toggle drop' }).click();
	await dropFiles(page, 'inspiration', [{ name: 'x.png', type: 'image/png', size: 4 }]);
	await expect(events(page)).toHaveText('1');
	await expect(rows(page)).toHaveCount(1);
	await nativePick(page, image('x.png'));
	await expect(events(page)).toHaveText('2');
	await expect(rows(page)).toHaveCount(2);
});

for (const mode of ['light', 'dark'] as const) {
	test(
		'long names and unknown MIME remain accessible at 390px and 200% ' + mode,
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await openPart(page, 'file-input', { host: 'claude-fullscreen', mode, motion: 'none' });
			await page.getByRole('button', { name: 'Show adverse metadata' }).click();
			await expect(rows(page)).toHaveCount(2);
			await expect(rows(page).last()).toContainText('Unknown type');
			await expectNoAxeViolations(page, 'file input ' + mode);
			await page.addStyleTag({ content: 'html {font-size:200% !important}' });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				391
			);
			await picker(page).focus();
			await expect(picker(page).locator('xpath=../..')).toHaveCSS('outline-style', 'solid');
			await expectNoAxeViolations(page, 'enlarged file input ' + mode);
		}
	);
}

test('forced colors retain native focus and error cue', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await page.goto('/consumer/file-input?host=chatgpt&mode=host');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Submit locally' }).click();
	await picker(page).focus();
	const well = picker(page).locator('xpath=../..');
	await expect(well).toHaveCSS('border-style', 'double');
	await expect(well).toHaveCSS('outline-style', 'solid');
	await expectNoAxeViolations(page, 'forced colors file input');
});
test('native chooser keyboard path and same on-disk file can be used twice', async ({
	page
}, testInfo) => {
	await openPart(page, 'file-input');
	const path = testInfo.outputPath('same-reference.png');
	await writeFile(path, Buffer.from('synthetic local reference'));
	const input = picker(page);
	for (let i = 0; i < 2; i += 1) {
		await input.focus();
		const pending = page.waitForEvent('filechooser');
		await page.keyboard.press('Space');
		await (await pending).setFiles(path);
		await expect(events(page)).toHaveText(String(i + 1));
		expect(await last(page)).toMatchObject({
			origin: 'picker',
			identity: true,
			files: [{ name: 'same-reference.png' }]
		});
		await expect(input).toHaveValue('');
	}
	await expect(rows(page)).toHaveCount(2);
});

test('rejected keyboard replacement announces owner error without changing selection', async ({
	page
}) => {
	await openPart(page, 'file-input');
	await nativePick(page, image());
	const reselect = page.getByRole('button', { name: 'Reselect file 1: reference.png' });
	await reselect.focus();
	const pending = page.waitForEvent('filechooser');
	await page.keyboard.press('Enter');
	await (
		await pending
	).setFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic') });
	await expect(events(page)).toHaveText('2');
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('reference.png');
	await expect(reselect).toBeFocused();
	const announcement = page
		.locator('.file-field')
		.filter({ has: picker(page) })
		.locator('[data-file-error-announcement]');
	await expect(announcement).toHaveAttribute('role', 'status');
	await expect(announcement).toHaveAttribute('aria-atomic', 'true');
	await expect(announcement).toHaveText('Select a PNG or JPEG image.');
});

test('the full visible well contains drops, including edges, without global listeners', async ({
	page
}) => {
	await openPart(page, 'file-input');
	const input = picker(page);
	const result = await input.evaluate((el) => {
		const well = el.parentElement!.parentElement!;
		const rect = well.getBoundingClientRect();
		const edge = document.elementFromPoint(rect.left + 0.5, rect.top + rect.height / 2)!;
		const transfer = new DataTransfer();
		transfer.items.add(new File([], 'edge.png', { type: 'image/png' }));
		const over = new DragEvent('dragover', {
			dataTransfer: transfer,
			bubbles: true,
			cancelable: true
		});
		const drop = new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true });
		edge.dispatchEvent(over);
		edge.dispatchEvent(drop);
		const outside = document.querySelector('#ref-help')!;
		const other = new DragEvent('drop', {
			bubbles: true,
			cancelable: true,
			dataTransfer: transfer
		});
		outside.dispatchEvent(other);
		return {
			edgeInside: well.contains(edge),
			over: over.defaultPrevented,
			drop: drop.defaultPrevented,
			outside: other.defaultPrevented
		};
	});
	expect(result).toEqual({ edgeInside: true, over: true, drop: true, outside: false });
	await expect(events(page)).toHaveText('1');
	await expect(rows(page)).toHaveCount(1);
	for (const toggle of ['Toggle disabled', 'Toggle read-only']) {
		await page.getByRole('button', { name: toggle }).click();
		const canceled = await input.evaluate((el) => {
			const transfer = new DataTransfer();
			transfer.items.add(new File([], 'disabled.png', { type: 'image/png' }));
			const event = new DragEvent('drop', {
				bubbles: true,
				cancelable: true,
				dataTransfer: transfer
			});
			el.dispatchEvent(event);
			return event.defaultPrevented;
		});
		expect(canceled).toBe(true);
		await expect(events(page)).toHaveText('1');
		await page.getByRole('button', { name: toggle }).click();
	}
});

test('coarse pointer targets remain at least 44px and read-only queue remains announced', async ({
	browser
}) => {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true
	});
	try {
		const page = await context.newPage();
		await openPart(page, 'file-input');
		await picker(page).setInputFiles(image());
		await expect(rows(page)).toHaveCount(1);
		for (const button of await rows(page).first().getByRole('button').all()) {
			const box = (await button.boundingBox())!;
			expect(box.width).toBeGreaterThanOrEqual(44);
			expect(box.height).toBeGreaterThanOrEqual(44);
		}
		const box = (await picker(page).boundingBox())!;
		expect(box.height).toBeGreaterThanOrEqual(44);
		await page.getByRole('button', { name: 'Toggle read-only' }).click();
		await expect(
			page.getByRole('group', { name: 'Inspiration images selected files' })
		).toHaveAccessibleDescription('1 file selected · Read-only');
		await expect(rows(page).first().locator('xpath=..')).toHaveAttribute('role', 'list');
	} finally {
		await context.close();
	}
});

test('review regression: disabled native fieldset blocks drops and reenables the same picker', async ({
	page
}) => {
	await openPart(page, 'file-input');
	const field = page.locator('#grouped-reference');
	const specs = [{ name: 'group.png', type: 'image/png', size: 128 }];
	await expect(field).toBeDisabled();
	const rejected = await dropFiles(page, 'grouped-reference', specs);
	expect(rejected.prevented).toBe(true);
	expect(rejected.highlighted).toBe('false');
	await expect(events(page)).toHaveText('0');
	await page.getByRole('button', { name: 'Toggle native group' }).click();
	await expect(field).toBeEnabled();
	const accepted = await dropFiles(page, 'grouped-reference', specs);
	expect(accepted.prevented).toBe(true);
	expect(accepted.highlighted).toBe('true');
	await expect(events(page)).toHaveText('1');
});
