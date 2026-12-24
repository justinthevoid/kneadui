// Exercise the real port factory, not a duplicated cache merger or a host stub.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKneadHost } from '../src/lib/host/create.svelte.ts';
import type { KneadViewState } from '../src/lib/host/port.ts';

function deferred() {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function fixture(initial: KneadViewState = { base: true }) {
	let state = initial,
		offered = true,
		readFailure = false,
		failFirst = false;
	const writes: KneadViewState[] = [];
	const gate = deferred();
	const entered = deferred();
	let blockFirst = true;
	const { port, close } = createKneadHost({
		report() {
			if (readFailure) throw new Error('View-state read failed');
			return { viewState: state };
		},
		capabilities: () => ({ viewState: offered }),
		async saveViewState(next) {
			writes.push(next);
			if (writes.length === 1) {
				entered.resolve();
				if (blockFirst) await gate.promise;
				if (failFirst) throw new Error('First write failed');
			}
			state = next;
		}
	});
	return {
		port,
		close,
		writes,
		entered: entered.promise,
		release: gate.resolve,
		state: () => state,
		offer: (next: boolean) => {
			offered = next;
		},
		fail: () => {
			failFirst = true;
		},
		unblocked: () => {
			blockFirst = false;
		},
		readFailure: (next: boolean) => {
			readFailure = next;
		},
		report: (next: KneadViewState) => {
			state = next;
		}
	};
}

test('overlapping independent top-level patches are merged in invocation order', async () => {
	const f = fixture({ base: true, remove: 1 });
	const a = f.port.saveViewState({ a: 1 });
	await f.entered;
	const b = f.port.saveViewState({ b: 2, remove: undefined });
	const inFlight = f.writes.slice();
	f.release();
	const receipts = await Promise.all([a, b]);
	assert.deepEqual(inFlight, [{ base: true, remove: 1, a: 1 }]);
	assert.deepEqual(f.writes, [
		{ base: true, remove: 1, a: 1 },
		{ base: true, a: 1, b: 2 }
	]);
	assert.deepEqual(receipts, [
		{ ok: true, value: { base: true, remove: 1, a: 1 } },
		{ ok: true, value: { base: true, a: 1, b: 2 } }
	]);
	assert.deepEqual(f.port.viewState, { base: true, a: 1, b: 2 });
	f.close();
});

test('same-key last queued patch wins even when the first adapter write is slow', async () => {
	const f = fixture();
	const a = f.port.saveViewState({ value: 1 });
	await f.entered;
	const b = f.port.saveViewState({ value: 2 });
	f.release();
	await Promise.all([a, b]);
	assert.deepEqual(f.state(), { base: true, value: 2 });
	assert.equal(f.writes.length, 2);
	f.close();
});

test('failed earlier write does not become the baseline for a later patch', async () => {
	const f = fixture();
	f.fail();
	const a = f.port.saveViewState({ bad: 1 });
	await f.entered;
	const b = f.port.saveViewState({ good: 2 });
	f.release();
	assert.deepEqual(await a, { ok: false, reason: 'failed', message: 'First write failed' });
	assert.deepEqual(await b, { ok: true, value: { base: true, good: 2 } });
	assert.deepEqual(f.state(), { base: true, good: 2 });
	f.close();
});

test('queued write rechecks capability before reaching adapter; later offers recover normally', async () => {
	const f = fixture();
	const a = f.port.saveViewState({ a: 1 });
	await f.entered;
	const b = f.port.saveViewState({ b: 2 });
	f.offer(false);
	f.release();
	assert.deepEqual(await a, { ok: true, value: { base: true, a: 1 } });
	assert.deepEqual(await b, { ok: false, reason: 'unsupported' });
	assert.equal(f.writes.length, 1);
	f.offer(true);
	assert.deepEqual(await f.port.saveViewState({ c: 3 }), {
		ok: true,
		value: { base: true, a: 1, c: 3 }
	});
	f.close();
});

test('queued patches snapshot their top-level keys at submission and reread the adapter report at dispatch', async () => {
	const f = fixture();
	f.fail();
	const a = f.port.saveViewState({ discard: true });
	await f.entered;
	const patch: Record<string, unknown> = { keep: 'original', remove: undefined };
	const b = f.port.saveViewState(patch);
	patch.keep = 'mutated';
	patch.extra = true;
	// A fresh host report arrives while the earlier write is still pending.
	f.report({ base: true, hostUpdate: 'new', remove: 4 });
	f.release();
	await a;
	assert.deepEqual(await b, {
		ok: true,
		value: { base: true, hostUpdate: 'new', keep: 'original' }
	});
	assert.deepEqual(f.state(), { base: true, hostUpdate: 'new', keep: 'original' });
	f.close();
});

test('one port does not block another independent port', async () => {
	const a = fixture(),
		b = fixture();
	const first = a.port.saveViewState({ a: 1 });
	await a.entered;
	b.unblocked();
	const other = await b.port.saveViewState({ b: 2 });
	assert.deepEqual(other, { ok: true, value: { base: true, b: 2 } });
	a.release();
	await first;
	assert.deepEqual(a.state(), { base: true, a: 1 });
	assert.deepEqual(b.state(), { base: true, b: 2 });
	a.close();
	b.close();
});

test('a malformed patch or unreadable current report cannot throw or poison the next write', async () => {
	const f = fixture();
	f.unblocked();
	const broken = Object.defineProperty({}, 'a', {
		enumerable: true,
		get() {
			throw new Error('Patch read failed');
		}
	});
	assert.deepEqual(await f.port.saveViewState(broken), {
		ok: false,
		reason: 'failed',
		message: 'Patch read failed'
	});
	f.readFailure(true);
	assert.deepEqual(await f.port.saveViewState({ a: 1 }), {
		ok: false,
		reason: 'failed',
		message: 'View-state read failed'
	});
	assert.equal(f.writes.length, 0);
	f.readFailure(false);
	assert.deepEqual(await f.port.saveViewState({ safe: 1 }), {
		ok: true,
		value: { base: true, safe: 1 }
	});
	f.close();
});

test('a literal __proto__ patch is an own JSON field, not a change to the returned object prototype', async () => {
	const f = fixture();
	f.unblocked();
	const patch = JSON.parse('{"__proto__":{"marker":"data"}}');
	const result = await f.port.saveViewState(patch);
	assert.equal(result.ok, true);
	assert.equal(Object.getPrototypeOf(f.state()), Object.prototype);
	assert.equal(Object.hasOwn(f.state(), '__proto__'), true);
	assert.deepEqual(Object.getOwnPropertyDescriptor(f.state(), '__proto__')?.value, {
		marker: 'data'
	});
	assert.equal(Object.hasOwn(f.state(), 'marker'), false);
	const next = await f.port.saveViewState({ ['__proto__']: undefined });
	assert.deepEqual(next, { ok: true, value: { base: true } });
	assert.deepEqual(f.state(), { base: true });
	f.close();
});
