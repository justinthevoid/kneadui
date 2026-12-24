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

export default defineConfig({
	testDir: './tests',
	testMatch: '**/*.e2e.ts',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: 'list',
	use: {
		baseURL: `http://127.0.0.1:${testPort}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: `node web/serve.ts --port ${testPort}`,
		url: `http://127.0.0.1:${testPort}`,
		reuseExistingServer: false,
		timeout: 60000
	}
});
