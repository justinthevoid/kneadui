// web/serve.ts refuses to start without a build: it exits non-zero, says how to build, and
// nothing listens on its port.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const serve = fileURLToPath(new URL('../../web/serve.ts', import.meta.url));

/** Whether anything accepts a connection on 127.0.0.1:port. */
function listening(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = connect(port, '127.0.0.1');
		socket.once('connect', () => {
			socket.destroy();
			resolve(true);
		});
		socket.once('error', () => resolve(false));
	});
}

test('serve.ts exits non-zero with no build, saying to run build:web', async (t) => {
	const empty = mkdtempSync(path.join(tmpdir(), 'knead-web-'));
	t.after(() => rmSync(empty, { recursive: true, force: true }));
	const port = 5298;

	const child = spawn(process.execPath, [serve, '--dist', empty, '--port', String(port)], {
		stdio: ['ignore', 'pipe', 'pipe']
	});
	let output = '';
	child.stdout.on('data', (chunk) => (output += chunk));
	child.stderr.on('data', (chunk) => (output += chunk));
	const code = await new Promise<number | null>((resolve) => child.once('exit', resolve));

	assert.notEqual(code, 0);
	assert.match(output, /bun run build:web/);
	assert.equal(await listening(port), false);
});
