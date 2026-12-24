// The host's Back button (`onBack`), its swipes (`holdSwipes`) and view state held in memory, through the real port factory.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKneadHost } from '../src/lib/host/create.svelte.ts';

function backHost(offered = true) {
	const shown: boolean[] = [];
	const host = createKneadHost({
		report: () => undefined,
		capabilities: () => ({ back: offered }),
		backButton: (next) => void shown.push(next)
	});
	return { host, shown };
}

test('the Back button shows while someone holds it, and a press reaches only the latest holder', () => {
	const { host, shown } = backHost();
	const pressed: string[] = [];
	const releaseBoard = host.port.onBack(() => pressed.push('board'));
	const releasePanel = host.port.onBack(() => pressed.push('panel'));
	host.back();
	releasePanel();
	releasePanel();
	host.back();
	assert.deepEqual(pressed, ['panel', 'board']);
	assert.deepEqual(shown, [true]);
	releaseBoard();
	host.back();
	assert.deepEqual(pressed, ['panel', 'board']);
	assert.deepEqual(shown, [true, false]);
});

test('a holder that throws breaks nothing, and closing hides the button', (t) => {
	t.mock.method(console, 'error', () => {});
	const { host, shown } = backHost();
	host.port.onBack(() => {
		throw new Error('boom');
	});
	host.back();
	host.close();
	assert.deepEqual(shown, [true, false]);
	host.port.onBack(() => {});
	assert.deepEqual(shown, [true, false]);
});

test('where Back is not offered, holding it does nothing', () => {
	const { host, shown } = backHost(false);
	const release = host.port.onBack(() => assert.fail('nobody can press it'));
	host.back();
	release();
	assert.deepEqual(shown, []);
	// Declared but with no way to carry it out is not offered either.
	const bare = createKneadHost({ report: () => undefined, capabilities: () => ({ back: true }) });
	assert.equal(bare.port.can('back'), false);
});

test('view state held in memory works for the visit, and is still not offered', async () => {
	let state = {};
	let inMemory = false;
	const { port } = createKneadHost({
		report: () => ({ viewState: state }),
		capabilities: () => ({}),
		viewStateInMemory: () => inMemory,
		async saveViewState(next) {
			state = next;
		}
	});
	assert.equal(port.viewState, undefined);
	assert.deepEqual(await port.saveViewState({ a: 1 }), { ok: false, reason: 'unsupported' });
	inMemory = true;
	assert.deepEqual(await port.saveViewState({ a: 1 }), { ok: true, value: { a: 1 } });
	assert.deepEqual(await port.saveViewState({ b: 2 }), { ok: true, value: { a: 1, b: 2 } });
	assert.deepEqual(port.viewState, { a: 1, b: 2 });
	assert.equal(port.can('viewState'), false);
});

test('swipes go off with the first hold and back with the last release, once each', () => {
	const held: boolean[] = [];
	const swipes = (offered: boolean) =>
		createKneadHost({
			report: () => undefined,
			capabilities: () => ({ holdSwipes: offered }),
			holdSwipes: (next) => void held.push(next)
		});
	const host = swipes(true);
	const board = host.port.holdSwipes!();
	const map = host.port.holdSwipes!();
	board();
	board();
	assert.deepEqual(held, [true]);
	map();
	assert.deepEqual(held, [true, false]);

	// Closing releases what is still held, and a late release does nothing more.
	const late = host.port.holdSwipes!();
	host.close();
	late();
	host.port.holdSwipes!();
	assert.deepEqual(held, [true, false, true, false]);
	swipes(false).port.holdSwipes!()();
	assert.equal(held.length, 4);
});
