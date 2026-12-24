import { expect, test, type Page } from '@playwright/test';
import {
	expectAxeInModes,
	expectClearOfInset,
	openPart,
	portalOf,
	settled,
	viewport,
	watchErrors
} from './part-harness';

const description = 'Copies the fixture address to the clipboard.';
const action = (page: Page) => page.getByRole('button', { name: 'Copy address', exact: true });
const popup = (page: Page) => page.getByRole('tooltip');
const root = (page: Page) => page.locator('[data-knead="tooltip"]').filter({ has: action(page) });

test.beforeEach(async ({ page }) => {
	await page.setViewportSize(viewport);
});

for (const host of ['none', 'chatgpt', 'telegram']) {
	test(`focus, name, description, Escape, blur and action in ${host}`, async ({ page }) => {
		const errors = watchErrors(page);
		await openPart(page, 'tooltip', { host, motion: 'none' });
		await expect(page.getByTestId('same-tooltip')).toContainText('true');
		await expect(action(page)).toHaveAccessibleName('Copy address');
		await expect(action(page)).toHaveAccessibleDescription(description);
		await expect(popup(page)).toHaveCount(0);
		await page.getByRole('button', { name: 'Before the action' }).focus();
		await page.keyboard.press('Tab');
		await expect(action(page)).toBeFocused();
		await expect(popup(page)).toHaveText(description);
		await expect(portalOf(page).getByRole('tooltip')).toBeVisible();
		await expect(action(page)).toHaveAccessibleDescription(description);
		await page.keyboard.press('Escape');
		await expect(popup(page)).toHaveCount(0);
		await expect(action(page)).toBeFocused();
		await expect(action(page)).toHaveAccessibleDescription(description);
		await expect(page.getByTestId('copies')).toHaveText('0');
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		await expect(popup(page)).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'After the action' })).toBeFocused();
		await expect(popup(page)).toHaveCount(0);
		await action(page).click();
		await expect(page.getByTestId('copies')).toHaveText('1');
		await expect(popup(page)).toHaveCount(0);
		expect(errors).toEqual([]);
	});
}

test('hover is delayed, cancelled on early departure, and content can be hovered', async ({
	page
}) => {
	await openPart(page, 'tooltip', { host: 'chatgpt', motion: 'none' });
	await action(page).hover();
	await expect(popup(page)).toHaveCount(0);
	await page.getByRole('heading', { level: 1 }).hover();
	await page.waitForTimeout(400);
	await expect(popup(page)).toHaveCount(0);
	await action(page).hover();
	await expect(popup(page)).toBeVisible();
	await popup(page).hover();
	await page.waitForTimeout(250);
	await expect(popup(page)).toBeVisible();
	await page.getByRole('heading', { level: 1 }).hover();
	await expect(popup(page)).toHaveCount(0);
});

for (const query of [
	{ host: 'claude-fullscreen' },
	{ host: 'chatgpt', floating: 'off' as const }
]) {
	test(`inline fallback ${query.host} ${query.floating ?? ''}`, async ({ page }) => {
		await openPart(page, 'tooltip', query);
		await expect(root(page)).toHaveAttribute('data-placement', 'inline');
		await expect(root(page).locator('[data-part="hint"]')).toBeVisible();
		await expect(action(page)).toHaveAccessibleDescription(description);
		await action(page).focus();
		await expect(popup(page)).toHaveCount(0);
		await action(page).click();
		await expect(page.getByTestId('copies')).toHaveText('1');
		await expect(portalOf(page).getByRole('tooltip')).toHaveCount(0);
	});
}

test('disabled reasons remain visible; capability loss closes a popup and keeps the button', async ({
	page
}) => {
	await openPart(page, 'tooltip', { host: 'chatgpt', motion: 'none' });
	const disabled = page.getByRole('button', { name: 'Unavailable' });
	await expect(disabled).toBeDisabled();
	await expect(disabled).toHaveAccessibleDescription(
		'This action is unavailable until the fixture is ready.'
	);
	await expect(
		page.getByText('This action is unavailable until the fixture is ready.')
	).toBeVisible();
	await action(page).focus();
	await expect(popup(page)).toBeVisible();
	await page
		.getByRole('button', { name: 'Toggle floating capability' })
		.evaluate((el) => (el as HTMLButtonElement).click());
	await expect(popup(page)).toHaveCount(0);
	await expect(root(page).locator('[data-part="hint"]')).toBeVisible();
	await expect(action(page)).toBeFocused();
	await action(page).click();
	await expect(page.getByTestId('copies')).toHaveText('1');
	await page.getByRole('heading', { level: 1 }).hover();
	await page
		.getByRole('button', { name: 'Toggle floating capability' })
		.evaluate((el) => (el as HTMLButtonElement).click());
	await expect(root(page)).toHaveAttribute('data-placement', 'floating');
	await expect(action(page)).toBeFocused();
	await expect(action(page)).toHaveAccessibleDescription(description);
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'After the action' })).toBeFocused();
	await expect(popup(page)).toHaveCount(0);
});

test('portal has the existing layer and dark scope, clears the bottom inset and stays inside a modal', async ({
	page
}) => {
	await openPart(page, 'tooltip', { host: 'chatgpt', motion: 'none', mode: 'light' });
	await page.getByRole('button', { name: 'Dark action' }).focus();
	await expect(popup(page)).toHaveAttribute('data-mode', 'dark');
	await expect(portalOf(page).getByRole('tooltip')).toBeVisible();
	await expect(popup(page)).toHaveCSS('z-index', '120');
	await page.getByRole('button', { name: 'Low action' }).focus();
	await expect(popup(page)).toHaveText('A short explanation near the host composer.');
	await expectClearOfInset(page, popup(page));
	await page.getByRole('button', { name: 'Open native modal' }).click();
	const modal = page.getByRole('dialog', { name: 'Fixture modal' });
	await modal.getByRole('button', { name: 'Modal action' }).focus();
	await expect(modal.getByRole('tooltip')).toBeVisible();
	await expect(portalOf(page).getByRole('tooltip')).toHaveCount(0);
	await modal.getByRole('button', { name: 'Close native modal' }).click();
	await expect(modal).toBeHidden();
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`tooltip motion follows ${motion}`, async ({ page }) => {
		await openPart(page, 'tooltip', { motion });
		const observed = await action(page).evaluate(async (el) => {
			el.focus();
			let count = 0;
			let duration = 0;
			const properties = new Set<string>();
			for (let i = 0; i < 9; i++) {
				// First before any frame: a slow browser can take longer over one than the fade lasts.
				await new Promise<unknown>((next) => (i ? requestAnimationFrame(next) : setTimeout(next)));
				for (const animation of document.querySelector('[role="tooltip"]')?.getAnimations() ?? []) {
					if (animation.playState !== 'running') continue;
					count++;
					const effect = animation.effect as KeyframeEffect;
					duration = Math.max(duration, Number(effect.getComputedTiming().duration));
					for (const frame of effect.getKeyframes())
						for (const key of Object.keys(frame))
							if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key))
								properties.add(key);
				}
			}
			return { count, duration, properties: [...properties] };
		});
		if (motion === 'none') expect(observed.count).toBe(0);
		else {
			expect(observed.count).toBeGreaterThan(0);
			expect(observed.properties).toEqual(['opacity']);
			if (motion === 'reduced') expect(observed.duration).toBeLessThanOrEqual(120);
		}
		await expect(popup(page)).toBeVisible();
		await settled(popup(page));
		await expect(popup(page)).toHaveCSS('opacity', '1');
	});
}

test('floating and inline hints pass axe in light and dark', async ({ page }) => {
	await expectAxeInModes(page, 'tooltip', { host: 'chatgpt', motion: 'none' }, async (page) => {
		await action(page).focus();
		return popup(page);
	});
	await expectAxeInModes(
		page,
		'tooltip',
		{ host: 'claude-fullscreen', motion: 'none' },
		async (page) => root(page).locator('[data-part="hint"]')
	);
});

test('capability revocation cancels a delayed hover before it can replay', async ({ page }) => {
	await openPart(page, 'tooltip', { host: 'chatgpt', motion: 'none' });
	const toggle = page.getByRole('button', { name: 'Toggle floating capability' });
	await action(page).hover();
	await expect(popup(page)).toHaveCount(0);
	await toggle.evaluate((el) => (el as HTMLButtonElement).click());
	await expect(root(page)).toHaveAttribute('data-placement', 'inline');
	await page.getByRole('heading', { level: 1 }).hover();
	await toggle.evaluate((el) => (el as HTMLButtonElement).click());
	await expect(root(page)).toHaveAttribute('data-placement', 'floating');
	await page.waitForTimeout(400);
	await expect(popup(page)).toHaveCount(0);
	await action(page).hover();
	await expect(popup(page)).toBeVisible();
});

test('raw DOM motion restriction survives tooltip portaling and tightening', async ({ page }) => {
	await openPart(page, 'tooltip', { host: 'chatgpt', motion: 'system' });
	const trigger = page.getByRole('button', { name: 'Restricted action' });
	await trigger.focus();
	const tip = page.getByRole('tooltip');
	await expect(tip).toBeVisible();
	await expect(tip).toHaveAttribute('data-motion', 'none');
	expect(
		await tip.evaluate(
			(element) => element.getAnimations().filter((a) => a.playState === 'running').length
		)
	).toBe(0);
	await trigger.blur();
	await expect(tip).toHaveCount(0);
	await page
		.getByTestId('raw-motion')
		.evaluate((element) => element.setAttribute('data-motion', 'full'));
	await trigger.focus();
	await expect(tip).toBeVisible();
	await page
		.getByTestId('raw-motion')
		.evaluate((element) => element.setAttribute('data-motion', 'none'));
	await expect(tip).toHaveAttribute('data-motion', 'none');
	await expect
		.poll(() =>
			tip.evaluate(
				(element) => element.getAnimations().filter((a) => a.playState === 'running').length
			)
		)
		.toBe(0);
});

test('native fieldset disabled state exposes the inline explanation and follows changes', async ({
	page
}) => {
	await openPart(page, 'tooltip', { host: 'chatgpt' });
	const action = page.getByRole('button', { name: 'Fieldset action' });
	const hint = page.getByText('Enable the group to continue.', { exact: true });
	await expect(action).toBeDisabled();
	await expect(hint).toBeVisible();
	await page.getByRole('button', { name: 'Toggle fieldset' }).click();
	await expect(action).toBeEnabled();
	await expect(hint).toBeHidden();
	await action.focus();
	await expect(page.getByRole('tooltip')).toHaveText('Enable the group to continue.');
	await page
		.getByRole('button', { name: 'Toggle fieldset' })
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect(action).toBeDisabled();
	await expect(page.getByRole('tooltip')).toHaveCount(0);
	await expect(hint).toBeVisible();
});
