// The layout cache through the real port factory: one merged patch under `knead.home` for each edit,
// per form factor, last write wins, and nothing written until an edit.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { createKneadHost } from '../src/lib/host/create.svelte.ts';
import { plainWebHost } from '../src/lib/host/context.svelte.ts';
import type { KneadViewState } from '../src/lib/host/port.ts';
import { createWidgetBoardCache } from '../src/lib/internal/widget-board-cache.ts';
import type { WidgetBoardLayout } from '../src/lib/internal/widget-board-layout.ts';

const layout = (
	formFactor: 'wide' | 'narrow',
	order: string[] = ['weather', 'today']
): WidgetBoardLayout => ({
	version: 1,
	formFactor,
	order,
	preferredSizes: Object.fromEntries(order.map((id) => [id, 'M' as const])),
	hidden: []
});

function fixture(initial: KneadViewState = {}) {
	let state = initial;
	const writes: KneadViewState[] = [];
	const held: { offered: boolean; fail?: string; wait?: Promise<void> } = { offered: true };
	const { port } = createKneadHost({
		report: () => ({ viewState: state }),
		capabilities: () => ({ viewState: held.offered }),
		async saveViewState(next) {
			await held.wait;
			if (held.fail) throw new Error(held.fail);
			writes.push(next);
			state = next;
		}
	});
	return { cache: createWidgetBoardCache(port), writes, held };
}
const home = (state: KneadViewState | undefined) =>
	state?.['knead.home'] as Record<string, { layout: unknown; editedAt: string }>;

test('reading writes nothing, and gives each layout back exactly as it was stored', () => {
	const newer = { version: 2 };
	const { cache, writes } = fixture({
		'knead.home': { wide: { layout: newer, editedAt: 7 }, narrow: 'nonsense' }
	});
	assert.deepEqual(cache.read(), { wide: newer });
	assert.equal(cache.editedAt('wide'), undefined, 'only a string is a time');
	assert.equal(cache.editedAt('narrow'), undefined);
	assert.equal(cache.resetAt('wide'), undefined);
	assert.deepEqual(writes, []);
	assert.deepEqual(fixture({ 'knead.home': [1] }).cache.read(), {});
	assert.deepEqual(fixture().cache.read(), {});
});

test('an edit writes one patch and leaves everything else as it was', async () => {
	const { cache, writes } = fixture({
		tab: 'home',
		'knead.home': { narrow: { layout: { version: 9 } }, later: 'a field from a newer Knead' }
	});
	const before = Date.now();
	assert.deepEqual(await cache.save({ kind: 'move', layout: layout('wide') }), {
		ok: true,
		value: undefined
	});
	assert.equal(writes.length, 1);
	assert.equal(writes[0].tab, 'home');
	const { wide, ...others } = home(writes[0]);
	assert.deepEqual(others, {
		narrow: { layout: { version: 9 } },
		later: 'a field from a newer Knead'
	});
	assert.deepEqual(wide.layout, layout('wide'));
	assert.equal(new Date(wide.editedAt).toISOString(), wide.editedAt);
	assert.ok(Date.parse(wide.editedAt) >= before);
	assert.equal(cache.editedAt('wide'), wide.editedAt);
	assert.deepEqual(cache.read().wide, layout('wide'));
});

test('a reset keeps its time in place of its own layout, and the undo writes the layout back', async () => {
	const { cache, writes } = fixture();
	const before = Date.now();
	await cache.save({ kind: 'resize', layout: layout('wide') });
	await cache.save({ kind: 'resize', layout: layout('narrow') });
	await cache.save({ kind: 'reset', layout: layout('wide', ['today', 'weather']) });
	const { resetAt } = home(writes[2]).wide as unknown as { resetAt: string };
	assert.deepEqual(home(writes[2]).wide, { resetAt }, 'no layout is kept');
	assert.equal(new Date(resetAt).toISOString(), resetAt);
	assert.ok(Date.parse(resetAt) >= before);
	assert.equal(cache.resetAt('wide'), resetAt);
	assert.equal(cache.editedAt('wide'), undefined);
	assert.equal(cache.resetAt('narrow'), undefined);
	assert.deepEqual(cache.read(), { narrow: layout('narrow') });
	await cache.save({ kind: 'undo', layout: layout('wide') });
	assert.deepEqual(cache.read(), { wide: layout('wide'), narrow: layout('narrow') });
	assert.equal(cache.resetAt('wide'), undefined);
	assert.equal(typeof cache.editedAt('wide'), 'string');
});

test('edits made while the host is still writing are all kept, the last one winning', async () => {
	const { cache, writes, held } = fixture();
	let release!: () => void;
	held.wait = new Promise((resolve) => (release = resolve));
	const saved = [
		cache.save({ kind: 'move', layout: layout('wide') }),
		cache.save({ kind: 'move', layout: layout('narrow') }),
		cache.save({ kind: 'move', layout: layout('wide', ['today', 'weather']) })
	];
	release();
	assert.ok((await Promise.all(saved)).every((answer) => answer.ok));
	assert.equal(writes.length, 3);
	assert.deepEqual(cache.read(), {
		wide: layout('wide', ['today', 'weather']),
		narrow: layout('narrow')
	});
});

test('a failed write says so, and the next one still goes through', async () => {
	const { cache, held } = fixture();
	held.fail = 'Out of space';
	const failed = await cache.save({ kind: 'move', layout: layout('wide') });
	assert.deepEqual(failed, { ok: false, reason: 'failed', message: 'Out of space' });
	held.fail = undefined;
	assert.ok((await cache.save({ kind: 'move', layout: layout('narrow') })).ok);
	assert.deepEqual(cache.read(), { narrow: layout('narrow') });
	held.offered = false;
	const refused = await cache.save({ kind: 'move', layout: layout('wide') });
	assert.equal(refused.ok || refused.reason, 'unsupported');
	assert.deepEqual(cache.read(), {});
});

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
afterEach(() => {
	if (original) Object.defineProperty(globalThis, 'localStorage', original);
	else Reflect.deleteProperty(globalThis, 'localStorage');
});
const storage = (value: unknown) =>
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });

test('on the plain web the copy is in the browser, and a browser that blocks it says so', async () => {
	const items = new Map<string, string>([['knead.home', '{not json']]);
	storage({
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	});
	const cache = createWidgetBoardCache(plainWebHost);
	assert.deepEqual(cache.read(), {});
	assert.equal(items.get('knead.home'), '{not json', 'reading leaves what it cannot read');
	assert.ok((await cache.save({ kind: 'hide', layout: layout('wide') })).ok);
	assert.deepEqual(cache.read(), { wide: layout('wide') });

	storage({
		getItem: () => null,
		setItem() {
			throw new Error('Blocked');
		}
	});
	assert.deepEqual(await cache.save({ kind: 'hide', layout: layout('wide') }), {
		ok: false,
		reason: 'failed',
		message: 'Blocked'
	});
	storage(undefined);
	assert.deepEqual(cache.read(), {});
	const none = await cache.save({ kind: 'hide', layout: layout('wide') });
	assert.equal(none.ok || none.reason, 'unsupported');
});
