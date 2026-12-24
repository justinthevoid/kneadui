// The recorded layouts must be exact witnesses from the accepted layout kernel, not a manually
// maintained collection of convenient rectangles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('board research render data matches the bounded layout oracle', () => {
	const root = resolve(import.meta.dirname, '../../../..');
	execFileSync(
		process.execPath,
		[
			'--import',
			pathToFileURL(resolve(root, 'packages/core/tests/resolve-ts.mjs')).href,
			resolve(
				root,
				'_bmad-output/initiative-knead-1-0/tickets/epic-the-parts/research/widget-board/render-fixtures.mjs'
			),
			'--check'
		],
		{ cwd: root, stdio: 'pipe', timeout: 10000 }
	);
});

// Keep the proposed edit invariants executable against the canonical reader
// and packing engine. This checks research evidence, not a public board API.
test('board edit research remains consistent with the canonical layout kernel', () => {
	const root = resolve(import.meta.dirname, '../../../..');
	// A nested Node test process needs its own runner, not the parent IPC channel.
	const env = { ...process.env };
	delete env.NODE_TEST_CONTEXT;
	const output = execFileSync(
		process.execPath,
		[
			'--import',
			pathToFileURL(resolve(root, 'packages/core/tests/resolve-ts.mjs')).href,
			'--test',
			'--test-reporter=tap',
			resolve(
				root,
				'_bmad-output/initiative-knead-1-0/tickets/epic-the-parts/research/widget-board/edit-transactions.test.mjs'
			),
			resolve(
				root,
				'_bmad-output/initiative-knead-1-0/tickets/epic-the-parts/research/widget-board/edit-interactions.test.mjs'
			)
		],
		{ cwd: root, env, stdio: 'pipe', timeout: 10000, encoding: 'utf8' }
	);
	assert.match(output, /^# pass [1-9]\d*$/m);
	assert.match(output, /^# fail 0$/m);
});
