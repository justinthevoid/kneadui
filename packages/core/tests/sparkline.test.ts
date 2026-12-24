import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sparkBox, sparkPaths } from '../src/lib/internal/sparkline.ts';

const coords = (line: string) =>
	line
		.slice(1)
		.split(' L')
		.map((pair) => pair.split(' ').map(Number) as [number, number]);

test('a run is spread across the width, highest at the top and lowest at the bottom', () => {
	const { line, area } = sparkPaths([10, 30, 20]);
	const points = coords(line);
	assert.deepEqual(
		points.map(([x]) => x),
		[0, 50, 100]
	);
	const [low, high, middle] = points.map(([, y]) => y);
	assert.ok(high! < middle! && middle! < low!, 'higher values sit higher');
	assert.ok(high! > 0 && low! < sparkBox.height, 'a round stroke at the edges is not clipped');
	assert.ok(
		area.startsWith(line) && area.endsWith(`L100 ${sparkBox.height} L0 ${sparkBox.height} Z`)
	);
});

test('one value or a flat run draws a flat line across the middle', () => {
	for (const values of [[5], [7, 7, 7]]) {
		const points = coords(sparkPaths(values).line);
		assert.equal(points[0]![0], 0);
		assert.equal(points.at(-1)![0], 100);
		assert.ok(points.every(([, y]) => y === sparkBox.height / 2));
	}
});

test('nothing to draw draws nothing, and values that are not numbers are skipped', () => {
	assert.deepEqual(sparkPaths([]), { line: '', area: '' });
	assert.deepEqual(sparkPaths([Number.NaN, Number.POSITIVE_INFINITY]), { line: '', area: '' });
	assert.equal(coords(sparkPaths([1, Number.NaN, 3]).line).length, 2);
});

test('negative values and large ranges stay inside the box', () => {
	for (const values of [
		[-50, 0, 50],
		[0, 41_800_000, 12],
		[0.1, 0.2, 0.15]
	]) {
		for (const [x, y] of coords(sparkPaths(values).line)) {
			assert.ok(x >= 0 && x <= sparkBox.width);
			assert.ok(y >= 0 && y <= sparkBox.height);
		}
	}
});
