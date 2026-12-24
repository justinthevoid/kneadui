// How the board fits its tiles, on the board sizes the stub hosts give (the frame less the page's
// padding, header, tabs and bottom inset), and at the exact edges.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compactTile, fitBoard, fullTile, narrowWidth, scrollTile } from '../widget/board.ts';

import { catalog } from '../widget/catalog.ts';
import { fullPreviewFrame } from './full-preview-frame.ts';

const count = catalog.length;
const gap = 12;

/** The tile size a fit gives a board. */
function tileOf(space: { width: number; height: number }, fit: { columns: number; rows: number }) {
	return {
		width: (space.width - gap * (fit.columns - 1)) / fit.columns,
		height: (space.height - gap * (fit.rows - 1)) / fit.rows
	};
}

test('ChatGPT desktop sidebar (1992 x 996, inset 112): 36 full tiles, then compact without scrolling', () => {
	const space = { width: 1960, height: 716, gap, frameWidth: 1992 };
	const boundary = fitBoard({ ...space, count: 36 });
	assert.deepEqual(boundary, { mode: 'full', columns: 9, rows: 4 });
	const tile = tileOf(space, boundary);
	assert.ok(tile.width >= fullTile.width && tile.height >= fullTile.height);
	assert.equal(fitBoard({ ...space, count: 37 }).mode, 'compact');
	const fit = fitBoard({ ...space, count });
	assert.equal(fit.mode, count > 36 ? 'compact' : 'full');
	assert.ok(fit.columns * fit.rows >= count);
	const currentTile = tileOf(space, fit);
	assert.ok(currentTile.width >= compactTile.width && currentTile.height >= compactTile.height);
});

test('a synthetic wider desktop still fits the current catalog with full previews', () => {
	const space = { width: fullPreviewFrame.width - 32, height: 716 };
	const fit = fitBoard({ ...space, count, gap, frameWidth: fullPreviewFrame.width });
	assert.equal(fit.mode, 'full');
	assert.ok(fit.columns * fit.rows >= count);
	const tile = tileOf(space, fit);
	assert.ok(tile.width >= fullTile.width && tile.height >= fullTile.height);
});

test("the Mac's ChatGPT sidebar (1654 x 940, inset 112): 32 full tiles, then compact without scrolling", () => {
	const space = { width: 1622, height: 660 };
	const full = fitBoard({ ...space, count: 32, gap, frameWidth: 1654 });
	assert.deepEqual(full, { mode: 'full', columns: 8, rows: 4 });
	const fullSize = tileOf(space, full);
	assert.ok(fullSize.width >= fullTile.width && fullSize.height >= fullTile.height);
	const fit = fitBoard({ ...space, count, gap, frameWidth: 1654 });
	assert.equal(fit.mode, 'compact');
	assert.ok(fit.columns * fit.rows >= count);
	const tile = tileOf(space, fit);
	assert.ok(tile.width >= compactTile.width && tile.height >= compactTile.height);
});

test('a shorter wide frame (1280 x 700, inset 112): compact capacity is 49, then it scrolls', () => {
	const space = { width: 1248, height: 420 };
	const fit = fitBoard({ ...space, count: 49, gap, frameWidth: 1280 });
	assert.equal(fit.mode, 'compact');
	assert.equal(fitBoard({ ...space, count: 50, gap, frameWidth: 1280 }).mode, 'scroll');
	const tile = tileOf(space, fit);
	assert.ok(tile.width >= compactTile.width && tile.height >= compactTile.height);
});

test('Claude fullscreen (640 x 900, inset 112): compact capacity is 33, then gallery overflow', () => {
	// Stub geometry, not a new real-host measurement. No reduction of minimum tile dimensions.
	const space = { width: 608, height: 660, gap, frameWidth: 640 };
	const lastFit = fitBoard({ ...space, count: 33 });
	assert.deepEqual(lastFit, { mode: 'compact', columns: 3, rows: 11 });
	const tile = tileOf(space, lastFit);
	assert.ok(tile.width >= compactTile.width && tile.height >= compactTile.height);
	assert.equal(fitBoard({ ...space, count: 34 }).mode, 'scroll');
	const current = fitBoard({ ...space, count });
	assert.ok(current.columns * current.rows >= count);
	assert.equal(current.mode, count > 33 ? 'scroll' : 'compact');
});

test('the phone (440 wide): scroll, with columns of tiles at least the scroll tile wide', () => {
	const fit = fitBoard({ width: 408, height: 600, count, gap, frameWidth: 440 });
	assert.equal(fit.mode, 'scroll');
	assert.equal(fit.columns, 2);
	assert.equal(fit.rows, Math.ceil(count / 2));
	assert.ok((408 - gap) / 2 >= scrollTile.width);
	// Without a frame width the board's own width decides.
	assert.equal(fitBoard({ width: narrowWidth - 1, height: 2000, count, gap }).mode, 'scroll');
});

test('inline Claude (720 wide, max 600): too short for compact, so it scrolls', () => {
	// The current catalog needs more compact rows than the available height permits.
	const fit = fitBoard({ width: 688, height: 432, count, gap, frameWidth: 720 });
	assert.equal(fit.mode, 'scroll');
	assert.equal(fit.columns, Math.floor((688 + gap) / (scrollTile.width + gap)));
});

test('a wide board too short for compact tiles scrolls', () => {
	const fit = fitBoard({ width: 688, height: 400, count, gap, frameWidth: 720 });
	assert.equal(fit.mode, 'scroll');
	assert.equal(fit.columns, Math.floor((688 + gap) / (scrollTile.width + gap)));
});

test('the exact edges: a board that just fits full tiles is full; a pixel less is not', () => {
	// Enough columns for three rows, of exactly the smallest full tile.
	const columns = Math.ceil(count / 3);
	const width = columns * fullTile.width + (columns - 1) * gap;
	const height = 3 * fullTile.height + 2 * gap;
	const exact = fitBoard({ width, height, count, gap });
	assert.deepEqual(exact, { mode: 'full', columns, rows: 3 });
	assert.equal(fitBoard({ width, height: height - 1, count, gap }).mode, 'compact');
	// Exactly the narrow edge is wide.
	assert.notEqual(fitBoard({ width: narrowWidth, height: 2000, count, gap }).mode, 'scroll');
});

test('among fitting column counts, the one with the largest tiles wins', () => {
	// A tall board: one column cannot fit, a few columns can; it picks the largest tiles.
	const fit = fitBoard({ width: 1400, height: 1400, count, gap });
	assert.equal(fit.mode, 'full');
	const score = (columns: number) => {
		const rows = Math.ceil(count / columns);
		const tile = tileOf({ width: 1400, height: 1400 }, { columns, rows });
		if (tile.width < fullTile.width || tile.height < fullTile.height) return -1;
		return Math.min(tile.width * 0.75, tile.height);
	};
	for (let columns = 1; columns <= count; columns += 1)
		assert.ok(score(fit.columns) >= score(columns), `${fit.columns} beats ${columns}`);
});
