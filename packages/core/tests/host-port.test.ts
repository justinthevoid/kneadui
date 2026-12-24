// The host port's rules (AD-5): unusable sizes, modes and insets fall back, a capability outside
// the closed list is never offered, a view-state patch merges, and a change names only the keys
// that changed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKneadHost } from '../src/lib/host/create.svelte.ts';
import {
	bottomInsetOf,
	changedKeys,
	colorsOf,
	displayModeOf,
	displayModesOf,
	hostColorDeclarations,
	hostColorForMode,
	hostColorOf,
	isKneadHostCapability,
	kneadHostCapabilities,
	kneadHostColors,
	localeOf,
	mergeViewState,
	offeredCapabilities,
	sizeOf,
	viewStateOf
} from '../src/lib/host/normalise.ts';

test('a size the host reports is kept as reported', () => {
	assert.deepEqual(sizeOf({ kind: 'exact', px: 1200 }, 800), { kind: 'exact', px: 1200 });
	assert.deepEqual(sizeOf({ kind: 'max', px: 600 }, 800), { kind: 'max', px: 600 });
});

test('no size, or an unusable one, falls back to the measured size, undefined on the server', () => {
	for (const bad of [
		undefined,
		{ kind: 'exact', px: -1 },
		{ kind: 'max', px: Number.NaN },
		{ kind: 'exact', px: Number.POSITIVE_INFINITY },
		{ kind: 'measured', px: 10 },
		{ kind: 'guess', px: 10 },
		{ kind: 'exact', px: '10' },
		42
	])
		assert.deepEqual(sizeOf(bad, 640), { kind: 'measured', px: 640 }, JSON.stringify(bad));
	assert.equal(sizeOf(undefined, undefined), undefined);
	assert.equal(sizeOf({ kind: 'exact', px: -1 }, undefined), undefined);
});

test('an unknown display mode is inline; modes are known, once each, and list the current one', () => {
	assert.equal(displayModeOf('fullscreen'), 'fullscreen');
	assert.equal(displayModeOf('sidebar'), 'inline');
	assert.equal(displayModeOf(undefined), 'inline');
	assert.deepEqual(displayModesOf(['inline', 'fullscreen', 'inline'], 'inline'), [
		'inline',
		'fullscreen'
	]);
	assert.deepEqual(displayModesOf([], 'fullscreen'), ['fullscreen']);
	assert.deepEqual(displayModesOf(undefined, 'inline'), ['inline']);
	assert.deepEqual(displayModesOf(['tab', 'pip'], 'inline'), ['inline', 'pip']);
	assert.deepEqual(displayModesOf('inline', 'pip'), ['pip']);
});

test('an unusable inset is 0', () => {
	assert.equal(bottomInsetOf(96), 96);
	for (const bad of [-1, Number.NaN, '96', undefined, null]) assert.equal(bottomInsetOf(bad), 0);
});

test('a locale the platform accepts is canonical; anything else is the fallback', () => {
	assert.equal(localeOf('en-us', 'en'), 'en-US');
	assert.equal(localeOf(' fr-FR ', 'en'), 'fr-FR');
	for (const bad of ['', 'not a locale!', 42, undefined]) assert.equal(localeOf(bad, 'de'), 'de');
});

test('the capability list is closed: an unknown name, or one not offered, is never offered', () => {
	assert.deepEqual(kneadHostCapabilities, [
		'callTool',
		'sendMessage',
		'draftMessage',
		'openLink',
		'requestDisplayMode',
		'updateModelContext',
		'downloadFile',
		'reportSize',
		'viewState',
		'floatingPanels',
		'haptics',
		'back',
		'holdSwipes'
	]);
	assert.ok(Object.isFrozen(kneadHostCapabilities));
	assert.equal(isKneadHostCapability('teleport'), false);
	assert.equal(isKneadHostCapability('toString'), false);
	assert.equal(isKneadHostCapability('openLink'), true);

	const declared = {
		teleport: true,
		openLink: true,
		callTool: false,
		haptics: 'yes',
		toString: true
	};
	assert.deepEqual(offeredCapabilities(declared), ['openLink']);
	assert.deepEqual(offeredCapabilities(undefined), []);
	// An action the adapter can't carry out isn't offered even when declared.
	assert.deepEqual(
		offeredCapabilities({ openLink: true, floatingPanels: true }, (name) => name !== 'openLink'),
		['floatingPanels']
	);
});

test('a view-state patch merges over the current state; undefined removes a key', () => {
	const current = Object.freeze({ a: 1, b: 2 });
	const merged = mergeViewState(current, { b: undefined, c: 3 });
	assert.deepEqual(merged, { a: 1, c: 3 });
	assert.deepEqual(current, { a: 1, b: 2 }, 'the current state is left alone');
	assert.deepEqual(mergeViewState(undefined, { a: 1 }), { a: 1 });
	assert.deepEqual(viewStateOf(null), {});
	assert.deepEqual(viewStateOf([1]), {});
	assert.deepEqual(viewStateOf({ a: 1 }), { a: 1 });
});

test('a change names exactly the keys whose values differ, structurally', () => {
	const before = {
		theme: 'light',
		displayModes: ['inline', 'fullscreen'],
		width: { kind: 'measured', px: 800 },
		bottomInset: 0,
		viewState: { a: 1 }
	};
	const after = {
		theme: 'dark',
		displayModes: ['inline', 'fullscreen'],
		width: { kind: 'measured', px: 800 },
		bottomInset: 96,
		viewState: { a: 1 }
	};
	assert.deepEqual(changedKeys(before, after), ['theme', 'bottomInset']);
	assert.deepEqual(changedKeys(before, { ...before }), []);
	assert.deepEqual(changedKeys(before, { ...before, width: { kind: 'exact', px: 800 } }), [
		'width'
	]);
	assert.deepEqual(changedKeys(before, { ...before, viewState: undefined }), ['viewState']);
});

test('host colours: plain colours and light-dark() of two are kept, anything else dropped', () => {
	assert.equal(hostColorOf('#ffffff'), '#ffffff');
	assert.equal(hostColorOf('  rgb(1, 2, 3)  '), 'rgb(1, 2, 3)');
	assert.equal(hostColorOf('oklch(60% 0.1 200)'), 'oklch(60% 0.1 200)');
	assert.equal(hostColorOf('light-dark(#faf9f5, #262624)'), 'light-dark(#faf9f5, #262624)');
	assert.equal(
		hostColorOf('light-dark( rgb(1, 2, 3) ,hsl(10deg 50% 40%))'),
		'light-dark(rgb(1, 2, 3), hsl(10deg 50% 40%))'
	);
	for (const bad of [
		'url(x)',
		'red; color: blue',
		'var(--x)',
		`rgb(${'1 '.repeat(150)})`,
		`light-dark(rgb(${'1 '.repeat(100)}), #000)`,
		'currentcolor',
		'CurrentColor',
		'inherit',
		'initial',
		'unset',
		'revert',
		'revert-layer',
		'light-dark(#fff, currentColor)',
		'light-dark(inherit, #000)',
		'light-dark(#fff)',
		'light-dark(#fff, var(--x))',
		'light-dark(#fff, light-dark(#000, #111))',
		'light-dark(#fff, #000) red',
		'',
		42,
		null,
		undefined,
		{ light: '#fff' }
	])
		assert.equal(hostColorOf(bad), undefined, JSON.stringify(bad));
	assert.equal(hostColorOf(`  ${'#ffffff'}${' '.repeat(300)}`), '#ffffff', 'trimmed first');
});

test('the colours keep known roles with usable values, in the list order, frozen', () => {
	const colors = colorsOf({
		text: '#111111',
		bg: '#ffffff',
		accent: 'url(x)',
		danger: '#ff0000',
		'--some-host-variable': '#000000',
		border: 42
	});
	assert.deepEqual(colors, { bg: '#ffffff', text: '#111111' });
	assert.deepEqual(Object.keys(colors), ['bg', 'text']);
	assert.ok(Object.isFrozen(colors));
	assert.deepEqual(colorsOf(undefined), {});
	assert.deepEqual(colorsOf('#fff'), {});
	assert.deepEqual(colorsOf(['#fff']), {});
	assert.equal(kneadHostColors.length, 11);
	assert.ok(Object.isFrozen(kneadHostColors));
});

test('the declarations resolve light-dark() for the mode and skip what is dropped', () => {
	const colors = {
		bg: 'light-dark(#faf9f5, #262624)',
		text: '#141413',
		border: 'var(--x)',
		'on-accent': 'light-dark(rgb(1, 2, 3), white)'
	};
	assert.equal(
		hostColorDeclarations(colors, 'light'),
		'--knead-host-bg: #faf9f5; --knead-host-text: #141413; --knead-host-on-accent: rgb(1, 2, 3);'
	);
	assert.equal(
		hostColorDeclarations(colors, 'dark'),
		'--knead-host-bg: #262624; --knead-host-text: #141413; --knead-host-on-accent: white;'
	);
	assert.equal(hostColorForMode('light-dark(#000, #fff)', 'dark'), '#fff');
	assert.equal(hostColorDeclarations({}, 'light'), '');
	assert.equal(hostColorDeclarations(undefined, 'dark'), '');
});

test('a change in colours alone names only colors', () => {
	const before = { theme: 'light', colors: { bg: '#ffffff' } };
	assert.deepEqual(changedKeys(before, { theme: 'light', colors: { bg: '#000000' } }), ['colors']);
	assert.deepEqual(changedKeys(before, { theme: 'light', colors: { bg: '#ffffff' } }), []);
});

test('where the engine can say, a value it does not take as a colour is dropped', () => {
	const real = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
	const asked: string[] = [];
	Object.defineProperty(globalThis, 'CSS', {
		configurable: true,
		value: {
			supports(property: string, value: string) {
				asked.push(`${property}: ${value}`);
				return value !== 'banana' && !value.includes('oklch(abc)');
			}
		}
	});
	try {
		assert.equal(hostColorOf('banana'), undefined);
		assert.equal(hostColorOf('light-dark(#fff, oklch(abc))'), undefined);
		assert.equal(hostColorOf('#ffffff'), '#ffffff');
		assert.deepEqual(asked, [
			'color: banana',
			'color: light-dark(#fff, oklch(abc))',
			'color: #ffffff'
		]);
	} finally {
		if (real) Object.defineProperty(globalThis, 'CSS', real);
		else Reflect.deleteProperty(globalThis, 'CSS');
	}
	assert.equal(hostColorOf('banana'), 'banana', 'with no engine, the shape check alone decides');
});

test('a title goes to the adapter with a draft only, trimmed and never empty', async () => {
	const sent: unknown[] = [];
	const { port } = createKneadHost({
		report: () => undefined,
		capabilities: () => ({ sendMessage: true, draftMessage: true }),
		sendMessage: async (text, options) => void sent.push([text, options])
	});
	await port.sendMessage('a', { draft: true, title: ' Rain ' });
	await port.sendMessage('b', { draft: true, title: ' ' });
	await port.sendMessage('c', { title: 'Rain' });
	assert.deepEqual(sent, [
		['a', { draft: true, title: 'Rain' }],
		['b', { draft: true }],
		['c', { draft: false }]
	]);
});

test('an inline card floats nothing and has no height of its own, until it goes full screen', () => {
	const panels = { floatingPanels: true };
	const port = (report: object) =>
		createKneadHost({ report: () => report, capabilities: () => panels }).port;
	const card = port({ displayMode: 'inline' });
	assert.equal(card.can('floatingPanels'), false);
	assert.deepEqual(card.capabilities, []);
	assert.equal(card.height, undefined);
	// What the host does say stands, and still holds no floating panel.
	for (const kind of ['max', 'exact'] as const) {
		const given = port({ displayMode: 'inline', height: { kind, px: 600 } });
		assert.deepEqual(given.height, { kind, px: 600 });
		assert.equal(given.can('floatingPanels'), false);
	}
	for (const displayMode of ['fullscreen', 'pip'] as const) {
		assert.equal(port({ displayMode }).can('floatingPanels'), true);
	}
	// A page with no host names no mode: it is inline too, and not a card.
	const page = port({});
	assert.equal(page.displayMode, 'inline');
	assert.equal(page.can('floatingPanels'), true);
});
