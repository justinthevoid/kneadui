// The name lookup the show_part tool and the part card share (R3): loose names find a part, and
// anything else finds none.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPart, partNames } from '../server/parts.ts';

test('each part by its own name', () => {
	for (const name of partNames) assert.equal(findPart(name), name);
});

test('loose names: spaces, case, "the", "Knead", "component", "part" and plurals', () => {
	for (const [asked, expected] of [
		[' The Buttons ', 'button'],
		['Knead card component', 'card'],
		['POPOVER', 'popover'],
		['the knead popover part', 'popover'],
		["Knead's cards", 'card'],
		['buttons component', 'button']
	] as const)
		assert.equal(findPart(asked), expected, asked);
});

test('anything else is no part', () => {
	for (const asked of ['slider', '', '   ', 'the', 'buttonz', 'card game', 'popovers please'])
		assert.equal(findPart(asked), undefined, asked);
});
