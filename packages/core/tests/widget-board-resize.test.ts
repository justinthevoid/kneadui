// WidgetBoard sizes, with no DOM: what a size, hiding and adding do to a layout, which sizes have
// room, and what a refusal suggests. The board's own fit is the judge of every "has room".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	addWidget,
	hasRoom,
	hideWidget,
	refusal,
	resizeWidget,
	sameLayout
} from '../src/lib/internal/widget-board-edit.ts';
import { boardAllocation, boardFit } from '../src/lib/internal/widget-board-host.ts';
import { planWidgetBoard } from '../src/lib/internal/widget-board-plan.ts';
import type {
	WidgetBoardLayout,
	WidgetBoardPreferredSize
} from '../src/lib/internal/widget-board-layout.ts';

const home = (
	formFactor: 'wide' | 'narrow',
	preferredSizes: Record<string, WidgetBoardPreferredSize>,
	hidden: string[] = []
): WidgetBoardLayout => ({
	version: 1,
	formFactor,
	order: Object.keys(preferredSizes),
	preferredSizes,
	hidden
});
const sizes = { weather: 'L', projects: 'L', today: 'L', machines: 'M', log: 'M' } as const;
const defaults = { wide: home('wide', sizes), narrow: home('narrow', sizes) };
const items = Object.keys(sizes).map((id) => ({ id, label: id }));
/** The fit of a layout in a container, with the board 140px down and 112px covered. */
function fitOf(layout: WidgetBoardLayout, [width, height]: [number, number], changed?: string) {
	const allocation = boardAllocation({
		width: width - 96,
		top: 140,
		hostWidth: width,
		hostHeight: height,
		bottomInset: 112,
		bottomSpace: 20,
		height: undefined,
		lead: true,
		columnGap: 24,
		rowGap: 20,
		stackGap: 14,
		textScale: 1
	});
	return boardFit({ allocation, items, defaults, saved: { [layout.formFactor]: layout }, changed });
}
const wide: [number, number] = [1748, 1014];
/** Three rows of two small widgets. */
const tight: [number, number] = [1088, 846];

test('hiding keeps the size and the place; adding goes to the end at that size', () => {
	const hidden = hideWidget(defaults.wide, 'weather');
	assert.deepEqual(hidden.hidden, ['weather']);
	assert.deepEqual(hidden.order, defaults.wide.order);
	assert.equal(hideWidget(hidden, 'weather'), hidden, 'hiding twice is one change');
	const back = addWidget(hidden, 'weather');
	assert.deepEqual(back.order, ['projects', 'today', 'machines', 'log', 'weather']);
	assert.deepEqual(back.hidden, []);
	assert.equal(back.preferredSizes.weather, 'L');
	assert.equal(addWidget(back, 'weather'), back, 'a widget that shows is not added');
	assert.deepEqual(defaults.wide.hidden, [], 'the layout it started from is untouched');
});

test('the same layout is one that shows the same board', () => {
	const both = (hidden: string[]) => ({ ...defaults.wide, hidden });
	assert.ok(sameLayout(both(['log', 'today']), both(['today', 'log'])));
	assert.ok(!sameLayout(both(['log']), both(['today'])));
	assert.ok(!sameLayout(both([]), both(['today'])));
	assert.ok(!sameLayout(defaults.wide, resizeWidget(defaults.wide, 'log', 'S')));
	assert.ok(!sameLayout(defaults.wide, addWidget(hideWidget(defaults.wide, 'today'), 'today')));
	assert.ok(!sameLayout(defaults.wide, defaults.narrow));
});

test('a size with room shows at that size, and one without would not', () => {
	for (const container of [wide, tight]) {
		for (const id of Object.keys(sizes)) {
			for (const size of ['S', 'M', 'L'] as const) {
				const room = hasRoom(fitOf(defaults.wide, container), id, size);
				const after = planWidgetBoard(
					fitOf(resizeWidget(defaults.wide, id, size), container, id)
				).tiles.find((tile) => tile.id === id);
				assert.equal(after?.size === size, room, `${id} ${size} at ${container.join('x')}`);
			}
		}
	}
	assert.ok(!hasRoom(fitOf(defaults.wide, tight), 'weather', 'L'));
});

test('the stacked board scrolls, so every size has room', () => {
	const fit = fitOf(defaults.narrow, [390, 844]);
	assert.equal(fit.form, 'narrow');
	assert.ok(hasRoom(fit, 'log', 'L'));
});

test('a refusal names the size, and another one only when it would help', () => {
	const fit = fitOf(defaults.wide, tight);
	assert.equal(
		refusal(fit, 'weather', 'L', 'S'),
		'No room for Large. Hide a widget or pick Medium.'
	);
	assert.equal(refusal(fit, 'weather', 'L', 'M'), 'No room for Large. Hide a widget.');
});
