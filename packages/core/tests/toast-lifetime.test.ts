import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	ToastLifetimes,
	toastDuration,
	type ToastClock
} from '../src/lib/internal/toast-lifetime.ts';

function fixture() {
	let time = 0;
	let next = 0;
	const scheduled = new Map<number, { at: number; call: () => void }>();
	const expired: string[] = [];
	const clock: ToastClock = {
		now: () => time,
		set: (call, delay) => {
			const id = ++next;
			scheduled.set(id, { at: time + delay, call });
			return id;
		},
		clear: (id) => {
			scheduled.delete(id as number);
		}
	};
	const lifetimes = new ToastLifetimes((id) => expired.push(id), clock);
	const advance = (ms: number) => {
		const target = time + ms;
		while (true) {
			const entry = [...scheduled]
				.filter(([, job]) => job.at <= target)
				.sort((a, b) => a[1].at - b[1].at)[0];
			if (!entry) break;
			time = entry[1].at;
			scheduled.delete(entry[0]);
			entry[1].call();
		}
		time = target;
	};
	return { lifetimes, expired, advance, scheduled };
}

test('pending persists regardless of duration; confirmation starts its own lifetime', () => {
	const { lifetimes, advance, expired } = fixture();
	lifetimes.sync([{ id: 'a', status: 'pending', durationMs: 8000 }]);
	advance(60000);
	assert.deepEqual(expired, []);
	lifetimes.sync([{ id: 'a', status: 'confirmed', durationMs: 8000 }]);
	advance(7999);
	assert.deepEqual(expired, []);
	advance(1);
	assert.deepEqual(expired, ['a']);
	advance(8000);
	assert.deepEqual(expired, ['a']);
});

test('hover and focus independently pause the remaining terminal budget', () => {
	const { lifetimes, advance, expired } = fixture();
	lifetimes.sync([{ id: 'a', status: 'confirmed', durationMs: 8000 }]);
	advance(3000);
	lifetimes.pause('a', 'hover', true);
	advance(10000);
	lifetimes.pause('a', 'focus', true);
	lifetimes.pause('a', 'hover', false);
	advance(10000);
	assert.deepEqual(expired, []);
	lifetimes.pause('a', 'focus', false);
	advance(4999);
	assert.deepEqual(expired, []);
	advance(1);
	assert.deepEqual(expired, ['a']);
});

test('republication and reorder do not restart a timer; duration change keeps elapsed budget', () => {
	const { lifetimes, advance, expired } = fixture();
	const a = { id: 'a', status: 'confirmed' as const, durationMs: 8000 };
	const b = { id: 'b', status: 'failed' as const };
	lifetimes.sync([a, b]);
	advance(3000);
	lifetimes.sync([b, { ...a }]);
	advance(1000);
	lifetimes.sync([b, { ...a, durationMs: 6000 }]);
	advance(1999);
	assert.deepEqual(expired, []);
	advance(1);
	assert.deepEqual(expired, ['a']);
	assert.equal(lifetimes.request('a'), false);
});

test('dismissal never creates a new outcome and does not double fire; removal/disposal cancel timers', () => {
	const { lifetimes, advance, expired, scheduled } = fixture();
	lifetimes.sync([
		{ id: 'a', status: 'confirmed' },
		{ id: 'b', status: 'confirmed' }
	]);
	assert.equal(lifetimes.request('a'), true);
	assert.equal(lifetimes.request('a'), false);
	lifetimes.sync([{ id: 'a', status: 'confirmed' }]);
	advance(10000);
	assert.deepEqual(expired, []);
	lifetimes.sync([
		{ id: 'a', status: 'failed', durationMs: 200 },
		{ id: 'b', status: 'confirmed' }
	]);
	assert.equal(scheduled.size, 2);
	lifetimes.dispose();
	assert.equal(scheduled.size, 0);
	advance(10000);
	assert.deepEqual(expired, []);
});

test('invalid and sticky durations fail safe and failure is sticky by default', () => {
	assert.equal(toastDuration('pending', 10), null);
	assert.equal(toastDuration('confirmed'), 5000);
	assert.equal(toastDuration('failed'), null);
	for (const invalid of [null, -1, 0, NaN, Infinity])
		assert.equal(toastDuration('confirmed', invalid), null);
	assert.equal(toastDuration('failed', 8000), 8000);
});

test('long duration is chunked instead of overflowing timer limit', () => {
	const { lifetimes, advance, expired } = fixture();
	lifetimes.sync([{ id: 'long', status: 'confirmed', durationMs: 2147483648 }]);
	advance(2147483647);
	assert.deepEqual(expired, []);
	advance(1);
	assert.deepEqual(expired, ['long']);
});

test('shortening then extending a paused deadline never refunds elapsed time', () => {
	const { lifetimes, advance, expired } = fixture();
	lifetimes.sync([{ id: 'a', status: 'confirmed', durationMs: 8000 }]);
	advance(3000);
	lifetimes.pause('a', 'hover', true);
	lifetimes.sync([{ id: 'a', status: 'confirmed', durationMs: 2000 }]);
	advance(10000);
	lifetimes.sync([{ id: 'a', status: 'confirmed', durationMs: 8000 }]);
	lifetimes.pause('a', 'hover', false);
	advance(4999);
	assert.deepEqual(expired, []);
	advance(1);
	assert.deepEqual(expired, ['a']);
});
