import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextTableSort, tableColumns, tableRows } from '../src/lib/internal/table.ts';

test('sort intents depend only on confirmed sort and never mutate rows', () => {
	const previous = Object.freeze({ column: 'name', direction: 'ascending' as const });
	assert.deepEqual(nextTableSort('name', previous), { column: 'name', direction: 'descending' });
	assert.deepEqual(nextTableSort('name', previous), { column: 'name', direction: 'descending' });
	assert.deepEqual(nextTableSort('size', previous), { column: 'size', direction: 'ascending' });
	assert.deepEqual(nextTableSort('name', null), { column: 'name', direction: 'ascending' });
	assert.equal(previous.direction, 'ascending');
	const rows = Object.freeze([{ id: 2 }, { id: 1 }]);
	assert.deepEqual(
		tableRows(rows, (row) => row.id).map((item) => item.key),
		[2, 1]
	);
	assert.deepEqual(
		rows.map((row) => row.id),
		[2, 1]
	);
});
test('duplicate or empty column identities are rejected before rendering', () => {
	assert.throws(() => tableColumns([]), /at least one/);
	assert.throws(
		() =>
			tableColumns([
				{ id: 'x', label: 'X' },
				{ id: 'x', label: 'Y' }
			]),
		/unique/
	);
	assert.throws(() => tableColumns([{ id: '', label: 'X' }]), /nonempty/);
	assert.throws(() => tableColumns([{ id: 'x', label: ' ' }]), /nonempty/);
});
test('duplicate, non-finite and empty row keys are rejected', () => {
	for (const rows of [[1, 1], [NaN], [Infinity], [' ']] as (string | number)[][]) {
		assert.throws(() => tableRows(rows, (x) => x), /unique/);
	}
	assert.deepEqual(
		tableRows(['a', 'b'], (x) => x),
		[
			{ key: 'a', row: 'a' },
			{ key: 'b', row: 'b' }
		]
	);
});
