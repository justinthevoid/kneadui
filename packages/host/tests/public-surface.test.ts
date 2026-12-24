import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missingNames, readSurface, recordFile } from '../scripts/public-surface.mjs';

const recorded = JSON.parse(readFileSync(recordFile, 'utf8'));

test('every recorded public name is still part of host (AD-15)', () => {
	const missing = missingNames(recorded, readSurface());
	assert.deepEqual(
		missing,
		[],
		`Public names disappeared: ${missing.join(', ')}. Keep a working alias until 1.0, ` +
			'or regenerate public-surface.json deliberately with `bun run surface`.'
	);
});

test('a dropped export or sub-path is named, and an added name is not', () => {
	const current = readSurface();
	const reduced = structuredClone(current);
	reduced.exports['.'] = reduced.exports['.'].filter((name) => name !== 'connectMcpAppsHost');
	reduced.subpaths = reduced.subpaths.filter((name) => name !== './stubs');
	delete reduced.exports['./stubs'];
	reduced.exports['.'].push('SomethingNew');
	reduced.subpaths.push('./something-new');

	assert.deepEqual(missingNames(current, reduced), [
		'subpaths ./stubs',
		'exports . connectMcpAppsHost',
		...current.exports['./stubs'].map((name) => `exports ./stubs ${name}`)
	]);
});
