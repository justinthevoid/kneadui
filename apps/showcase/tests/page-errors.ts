import type { Page } from '@playwright/test';

/**
 * Hands each uncaught page error to `add`. Safari and Firefox also report a ResizeObserver whose
 * answer waits for the next frame, which is normal and which Chrome keeps to its console.
 */
export function onPageError(page: Page, add: (message: string) => void) {
	page.on('pageerror', (error) => {
		if (!error.message.startsWith('ResizeObserver loop')) add(error.message);
	});
}
