import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The showcase's root, where the plain-web site's server runs.
const app = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
	testDir: '.',
	testMatch: '**/*.e2e.ts',
	workers: 1,
	retries: 0,
	reporter: 'list',
	// In the showcase's own test-results (as in the lab), not beside this file where lint reads.
	outputDir: process.env.KNEAD_AGENT_PROOF_DIR ?? `${app}test-results/agents`,
	use: { baseURL: 'http://127.0.0.1:5216', trace: 'retain-on-failure' },
	webServer: {
		cwd: app,
		// Builds the site first, so it never tests a stale build; core and host must be packaged.
		command: 'node web/build.ts && node web/serve.ts --port 5216',
		url: 'http://127.0.0.1:5216',
		reuseExistingServer: false,
		timeout: 180000
	}
});
