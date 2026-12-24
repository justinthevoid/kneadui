// What the home page lets people try, and the Markdown it offers their agents.
import { expect, test, type Page } from '@playwright/test';

/** Opens a page and waits until its examples answer. */
const open = async (page: Page, path: string) => {
	await page.goto(path);
	await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
};

test('the opening example is the wide board, and its widgets open', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await open(page, '/');
	const desk = page.locator('.desk').first();
	const board = desk.locator('[data-form]').first();
	await expect(board).toHaveAttribute('data-form', 'wide');
	await desk.locator('[data-board-tile="weather"]').click();
	const dialog = page.getByRole('dialog', { name: 'Weather' });
	await expect(dialog).toContainText('rain from 1 PM');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Remind them' }).click();
	await expect(desk).toContainText('one thing needs you');
	await desk.getByRole('button', { name: 'Edit' }).click();
	await expect(desk.getByRole('button', { name: 'Done' })).toBeVisible();
});

test('the same card takes the way each host allows', async ({ page }) => {
	await open(page, '/');
	const ask = page.getByRole('button', { name: 'Ask the chat to plan it' });
	await expect(page.getByText('No chat to ask here')).toBeVisible();
	await expect(ask).toBeHidden();
	await page.getByRole('radio', { name: 'ChatGPT' }).check();
	await ask.click();
	await expect(page.getByText('Sent to the chat.')).toBeVisible();
});

test('long example code opens, and the page copies as Markdown', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await open(page, '/parts/button/');
	const more = page.getByRole('button', { name: 'Show all the code' });
	await more.click();
	await expect(more).toBeHidden();
	await page.getByRole('button', { name: 'Copy page' }).click();
	await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^# Button\r?\n/);
	const markdown = await page.request.get('/parts/button.md');
	expect(markdown.headers()['content-type']).toContain('text/markdown');
});
