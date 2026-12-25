// The widget's browser tests serve their own built files (dist/widget, dist/harness) through
// page routes on a fake origin (tests/serve.ts). The plain-web site's tests (tests/web) open
// pages on baseURL, served by web/serve.ts from the development build in dist/web. Every run,
// a widget-only one included, starts that server, so it needs `bun run build:web` first
// (test:e2e does it) and a free local port (KNEAD_TEST_PORT, default 5197).
import { defineConfig, devices } from '@playwright/test';

// Keep existing previews untouched when a consumer needs an isolated test port.
const testPort = Number(process.env.KNEAD_TEST_PORT ?? '5197');
if (!Number.isInteger(testPort) || testPort < 1024 || testPort > 65535) {
	throw new Error('KNEAD_TEST_PORT must be a valid unprivileged local port.');
}

// One browser a run: chromium unless KNEAD_BROWSER says webkit (Safari's engine) or firefox.
const browsers = {
	chromium: devices['Desktop Chrome'],
	webkit: devices['Desktop Safari'],
	firefox: devices['Desktop Firefox']
};
const browser = (process.env.KNEAD_BROWSER ?? 'chromium') as keyof typeof browsers;
if (!(browser in browsers)) throw new Error('KNEAD_BROWSER must be chromium, webkit or firefox.');

export default defineConfig({
	testDir: './tests',
	testMatch: '**/*.e2e.ts',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	// The others are slower than Chrome: WebKit can take seconds over one redraw on Linux.
	timeout: browser === 'chromium' ? 30_000 : 90_000,
	expect: { timeout: browser === 'webkit' ? 15_000 : 5000 },
	reporter: 'list',
	use: {
		baseURL: `http://127.0.0.1:${testPort}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: browser, use: { ...browsers[browser] } }],
	webServer: {
		command: `node web/serve.ts --port ${testPort}`,
		url: `http://127.0.0.1:${testPort}`,
		reuseExistingServer: false,
		timeout: 60000
	}
});
