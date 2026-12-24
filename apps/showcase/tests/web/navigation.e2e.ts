import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

// Playwright's ARIA snapshot flattens native summary to text. Chromium's accessibility tree
// exposes the actual disclosure role and expanded state; inspect it without overriding semantics.
async function expectNativeExpanded(page: Page, expanded: boolean) {
	if (page.context().browser()?.browserType().name() !== 'chromium') return;
	const session = await page.context().newCDPSession(page);
	try {
		const { root } = await session.send('DOM.getDocument');
		const { nodeId } = await session.send('DOM.querySelector', {
			nodeId: root.nodeId,
			selector: 'details summary'
		});
		const { nodes } = await session.send('Accessibility.getPartialAXTree', {
			nodeId,
			fetchRelatives: false
		});
		const node = nodes[0];
		expect(node.ignored).toBe(false);
		expect(node.name?.value).toBe('Native details');
		expect(node.role?.value).toBe('DisclosureTriangle');
		expect(node.properties?.find((property) => property.name === 'expanded')?.value.value).toBe(
			expanded
		);
	} finally {
		await session.detach();
	}
}
for (const host of ['none', 'chatgpt', 'claude-fullscreen', 'codex']) {
	test(`inline navigation works in ${host}`, async ({ page }) => {
		const errors = watchErrors(page);
		await openPart(page, 'navigation', { host });
		await expect(page.getByTestId('same-exports')).toContainText('true');
		const list = page.getByRole('tablist', { name: 'Automatic' });
		const first = list.getByRole('tab', { name: 'First' });
		const last = list.getByRole('tab', { name: 'Last with a longer label' });
		await expect(first).toHaveAttribute('aria-selected', 'true');
		await expect(first).toHaveAttribute('tabindex', '0');
		await first.focus();
		await page.keyboard.press('ArrowRight');
		await expect(last).toBeFocused();
		await expect(last).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByTestId('changes')).toHaveText('last');
		await page.keyboard.press('Home');
		await expect(first).toBeFocused();
		await expect(page.getByTestId('changes')).toHaveText('last,first');
		await page.keyboard.press('End');
		await expect(last).toBeFocused();
		await expect(
			page.getByRole('region', { name: 'Automatic example' }).getByRole('tabpanel')
		).toHaveAccessibleName('Last with a longer label');
		await page.getByRole('button', { name: 'Select first externally' }).click();
		await expect(first).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByTestId('changes')).toHaveText('last,first,last');
		await page.getByRole('button', { name: 'Toggle all disabled' }).click();
		await expect(list.locator('[tabindex="0"]')).toHaveCount(0);
		await expect(
			page.getByRole('region', { name: 'Automatic example' }).getByRole('tabpanel')
		).toHaveCount(0);
		const details = page.locator('details');
		await details.locator('summary').focus();
		await page.keyboard.press('Enter');
		await expect(details).toHaveJSProperty('open', true);
		await page.keyboard.press('Space');
		await expect(details).toHaveJSProperty('open', false);
		expect(errors).toEqual([]);
	});
}

test('manual focus and selection stay independent', async ({ page }) => {
	await openPart(page, 'navigation');
	const list = page.getByRole('tablist', { name: 'Manual' });
	const first = list.getByRole('tab', { name: 'First' });
	const last = list.getByRole('tab', { name: 'Last with a longer label' });
	await first.focus();
	await page.keyboard.press('End');
	await expect(last).toBeFocused();
	await expect(last).toHaveAttribute('tabindex', '0');
	await expect(first).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Enter');
	await expect(last).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Home');
	await expect(first).toBeFocused();
	await page.keyboard.press('Space');
	await expect(first).toHaveAttribute('aria-selected', 'true');
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`disclosure native state and focus under ${motion}`, async ({ page }) => {
		await openPart(page, 'navigation', { motion });
		const details = page.locator('details');
		const summary = details.locator('summary');
		await summary.focus();
		await page.keyboard.press('Enter');
		await expect(details).toHaveJSProperty('open', true);
		await expect(page.getByTestId('open')).toHaveText('open');
		await expectNativeExpanded(page, true);
		if (motion === 'none') {
			expect(await details.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
		}
		await details.getByRole('button', { name: 'Close details' }).click();
		await expect(summary).toBeFocused();
		await expect(details).toHaveJSProperty('open', false);
	});
}

test('native disclosure works with scripts entirely disabled', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto(`${baseURL}/consumer/navigation`);
		const details = page.locator('details');
		const summary = details.locator('summary');
		await expect(details).not.toHaveAttribute('open');
		await summary.focus();
		await page.keyboard.press('Enter');
		await expect(details).toHaveAttribute('open', '');
		await expect(details.getByText('Details available without JavaScript.')).toBeVisible();
		await page.keyboard.press('Space');
		await expect(details).not.toHaveAttribute('open');
	} finally {
		await context.close();
	}
});

for (const mode of ['light', 'dark'] as const) {
	test(`navigation axe and narrow width in ${mode}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 844 });
		await openPart(page, 'navigation', { mode, host: 'claude-fullscreen', motion: 'none' });
		await page.locator('summary').click();
		await expectNoAxeViolations(page, mode);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});
}
for (const initiallyOpen of [false, true]) {
	test(
		'native interaction survives deferred hydration: initially ' + initiallyOpen,
		async ({ page }) => {
			let release!: () => void;
			const gate = new Promise<void>((resolve) => (release = resolve));
			await page.route('**/*.js', async (route) => {
				await gate;
				await route.continue();
			});
			try {
				await page.goto('/consumer/navigation?initial=' + (initiallyOpen ? 'open' : 'closed'), {
					waitUntil: 'commit'
				});
				const details = page.locator('details');
				await expect(details).toBeVisible();
				await expect(page.locator('main')).toHaveAttribute('data-ready', 'false');
				await expect(details).toHaveJSProperty('open', initiallyOpen);
				await details.locator('summary').click();
				await expect(details).toHaveJSProperty('open', !initiallyOpen);
				release();
				await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
				await expect(details).toHaveJSProperty('open', !initiallyOpen);
				await expect(page.getByTestId('open')).toHaveText(initiallyOpen ? 'closed' : 'open');
				await expectNativeExpanded(page, !initiallyOpen);
			} finally {
				release();
			}
		}
	);
}

test('programmatic focus changes the roving stop without activating automatic tabs', async ({
	page
}) => {
	await openPart(page, 'navigation');
	const list = page.getByRole('tablist', { name: 'Automatic' });
	const first = list.getByRole('tab', { name: 'First' });
	const last = list.getByRole('tab', { name: 'Last with a longer label' });
	await last.focus();
	await expect(last).toBeFocused();
	await expect(last).toHaveAttribute('tabindex', '0');
	await expect(first).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('changes')).toHaveText('');
	await page.keyboard.press('Enter');
	await expect(last).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('changes')).toHaveText('last');
	await list.evaluate((node) => node.setAttribute('dir', 'rtl'));
	await page.keyboard.press('ArrowLeft');
	await expect(first).toBeFocused();
	await expect(first).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('changes')).toHaveText('last,first');
});

test("the selected tab keeps its whole shadow, and the list scrolls only while its tabs don't fit", async ({
	page
}) => {
	await page.setViewportSize({ width: 1000, height: 844 });
	await openPart(page, 'navigation', { mode: 'dark', motion: 'none' });
	const list = page.getByRole('tablist', { name: 'Automatic' });
	const selected = list.getByRole('tab', { selected: true });
	const scrolls = () =>
		list.evaluate((node) => ({
			overflow: getComputedStyle(node).overflowX,
			more: node.scrollWidth > node.clientWidth
		}));
	await expect.poll(scrolls).toEqual({ overflow: 'visible', more: false });
	const place = async () => {
		const [tab, box, panel] = [
			(await selected.boundingBox())!,
			(await list.boundingBox())!,
			(await list.locator('..').getByRole('tabpanel').boundingBox())!
		];
		return { tab: tab.height, gap: Math.round(panel.y - (tab.y + tab.height)), top: box.y - tab.y };
	};
	const roomy = await place();
	// Four pixels under the pill, which a scroll box would leave the colour of the page.
	const drawn = async () => {
		const tab = (await selected.boundingBox())!;
		const clip = { x: tab.x + tab.width / 2, y: tab.y + tab.height + 1, width: 1, height: 3 };
		const shadow = await page.screenshot({ clip });
		const none = await page.addStyleTag({
			content: '.visual { box-shadow: none !important; }'
		});
		const bare = await page.screenshot({ clip });
		await none.evaluate((node) => (node as Element).remove());
		return !shadow.equals(bare);
	};
	expect(await drawn()).toBe(true);

	await page.setViewportSize({ width: 320, height: 844 });
	await expect.poll(scrolls).toEqual({ overflow: 'auto', more: true });
	expect(await drawn()).toBe(true);
	const narrow = await place();
	expect(narrow.tab).toBe(roomy.tab);
	expect(narrow.top).toBe(roomy.top);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

	await page.setViewportSize({ width: 1000, height: 844 });
	await expect.poll(scrolls).toEqual({ overflow: 'visible', more: false });
	expect(await place()).toEqual(roomy);
});
