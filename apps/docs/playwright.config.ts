// Opens every page of the built site (dist/site) in a browser. Run `bun run build` first.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.KNEAD_DOCS_TEST_PORT ?? '5297');
if (!Number.isInteger(port) || port < 1024 || port > 65535)
	throw new Error('KNEAD_DOCS_TEST_PORT must be a valid unprivileged local port.');

export default defineConfig({
	testDir: './tests',
	testMatch: '**/*.e2e.ts',
	outputDir: './dist/test-results',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	timeout: 60000,
	reporter: 'list',
	use: { baseURL: `http://127.0.0.1:${port}` },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		// Cloudflare's local runtime, so the tests get the headers and addresses a visitor would.
		command: `node node_modules/wrangler/bin/wrangler.js dev --port ${port}`,
		env: { WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
		url: `http://127.0.0.1:${port}`,
		reuseExistingServer: false,
		timeout: 60000
	}
});
