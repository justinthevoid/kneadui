import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	ActivityPresentation,
	observeActivity,
	orderedActivities,
	activityState,
	type ActivityRecord,
	type ActivityClock,
	type ActivityPresentationSnapshot
} from '../src/lib/internal/activity.ts';

const record = (id: string, percent?: number, startedAt = 1): ActivityRecord => ({
	id,
	who: id,
	what: 'Rendering',
	startedAt,
	outcome: { status: 'pending' },
	progress: percent === undefined ? undefined : { percent }
});

function fixture() {
	let now = 0,
		next = 0;
	const jobs = new Map<number, { at: number; run: () => void }>();
	const updates: ActivityPresentationSnapshot[] = [];
	const clock: ActivityClock = {
		set(run, delay) {
			const id = ++next;
			jobs.set(id, { at: now + delay, run });
			return id;
		},
		clear(id) {
			jobs.delete(id as number);
		}
	};
	const presentation = new ActivityPresentation((snapshot) => updates.push(snapshot), clock);
	function advance(ms: number) {
		const target = now + ms;
		while (true) {
			const job = [...jobs]
				.filter(([, job]) => job.at <= target)
				.sort((a, b) => a[1].at - b[1].at)[0];
			if (!job) break;
			now = job[1].at;
			jobs.delete(job[0]);
			job[1].run();
		}
		now = target;
	}
	return { presentation, advance, jobs, updates };
}

test('observations keep unknown and zero distinct, normalize finite counts, and never round over the bound', () => {
	assert.equal(observeActivity(), undefined);
	assert.equal(observeActivity({ percent: NaN }), undefined);
	assert.equal(observeActivity({ done: 1, total: 0 }), undefined);
	assert.equal(observeActivity({ done: 1, total: Infinity }), undefined);
	assert.deepEqual(observeActivity({ done: 0, total: 40 }), {
		percent: 0,
		count: { done: 0, total: 40 }
	});
	assert.equal(observeActivity({ done: 41, total: 40 }), undefined);
	assert.equal(observeActivity({ done: -1, total: 40 }), undefined);
	assert.equal(observeActivity({ percent: -5 }), undefined);
	assert.equal(observeActivity({ percent: 105 }), undefined);
	assert.deepEqual(observeActivity({ percent: 100 }), { percent: 100 });
	assert.equal(observeActivity({ done: 39.999, total: 40 })!.percent < 100, true);
});
test('ordering uses stable app identity and newest start, never input order', () => {
	const items = [record('a', 0, 5), record('b', 0, 9), record('c', 0, 9), record('d', 0, NaN)];
	assert.deepEqual(
		orderedActivities(items).map((r) => r.id),
		['b', 'c', 'a', 'd']
	);
	assert.deepEqual(
		orderedActivities([...items].reverse()).map((r) => r.id),
		['b', 'c', 'a', 'd']
	);
});
test('announcements change only at start, crossed quarters, and terminal status', () => {
	const { presentation } = fixture();
	const snapshot = (percent: number) =>
		presentation.sync([record('a', percent)]).announcements[0]!.text;
	const start = snapshot(0);
	assert.match(start, /Started/);
	assert.equal(snapshot(24), start);
	assert.match(snapshot(25), /25%/);
	assert.equal(snapshot(26), snapshot(25));
	assert.match(snapshot(76), /75%/);
	assert.match(snapshot(50), /75%/);
	assert.match(snapshot(100), /100% · Awaiting confirmation/);
	assert.equal(activityState(record('a', 100)), 'Awaiting confirmation');
	const failed = {
		...record('a', 100),
		outcome: { status: 'failed' as const, reason: 'Adapter failed' }
	};
	assert.match(presentation.sync([failed]).announcements[0]!.text, /Failed: Adapter failed/);
	assert.equal(activityState(failed), 'Failed · Look into it');
});
test('pending at 100 percent never schedules confirmation; explicit confirmation hides after 4 seconds', () => {
	const { presentation, advance, jobs, updates } = fixture();
	const pending = record('a', 100);
	presentation.sync([pending]);
	assert.equal(jobs.size, 0);
	advance(100000);
	assert.equal(updates.length, 0);
	const confirmed = {
		...pending,
		outcome: { status: 'confirmed' as const, message: 'Album rendered' }
	};
	const snapshot = presentation.sync([confirmed]);
	assert.match(snapshot.announcements[0]!.text, /Done · Album rendered/);
	assert.equal(snapshot.hidden.size, 0);
	advance(3000);
	presentation.sync([{ ...confirmed }]);
	advance(999);
	assert.equal(updates.length, 0);
	advance(1);
	assert.deepEqual([...updates[0]!.hidden], ['a']);
	assert.deepEqual([...presentation.sync([confirmed]).hidden], ['a']);
	assert.equal(jobs.size, 0);
});
test('terminal lifetimes are independent and cancelled on removal or status change', () => {
	const { presentation, advance, jobs, updates } = fixture();
	const a = { ...record('a'), outcome: { status: 'confirmed' as const } };
	const b = { ...record('b'), outcome: { status: 'confirmed' as const } };
	presentation.sync([a]);
	advance(2000);
	presentation.sync([b, a]);
	advance(2000);
	assert.deepEqual([...updates[0]!.hidden], ['a']);
	presentation.sync([record('b', 20)]);
	assert.equal(jobs.size, 0);
	advance(10000);
	assert.equal(updates.length, 1);
	presentation.sync([a, b]);
	assert.equal(jobs.size, 2);
	presentation.dispose();
	assert.equal(jobs.size, 0);
});
test('late first observation does not invent historical quarter events or duplicate on reorder', () => {
	const { presentation } = fixture();
	const a = record('a', 78, 1),
		b = record('b', 26, 2);
	const initial = presentation.sync([b, a]).announcements;
	assert.match(initial[0]!.text, /Started · 78%/);
	assert.deepEqual(presentation.sync([a, b]).announcements, initial);
	assert.deepEqual(
		presentation.sync([record('a', 79, 1), record('b', 27, 2)]).announcements,
		initial
	);
});

test('invalid progress never creates a 100 percent announcement or a completion signal', () => {
	const { presentation, jobs } = fixture();
	const started = presentation.sync([record('a', 0)]).announcements[0]!.text;
	for (const progress of [{ percent: -1 }, { percent: 101 }, { done: 5, total: 4 }]) {
		const item = { ...record('a'), progress };
		assert.equal(observeActivity(progress), undefined);
		assert.equal(activityState(item), 'In progress');
		assert.equal(presentation.sync([item]).announcements[0]!.text, started);
		assert.equal(jobs.size, 0);
	}
});

test('a same-status failure reason correction replaces its one announcement without a timer', () => {
	const { presentation, jobs } = fixture();
	const failed = {
		...record('a', 50),
		outcome: { status: 'failed' as const, reason: 'Worker disconnected' }
	};
	const first = presentation.sync([failed]);
	const corrected = {
		...failed,
		outcome: { status: 'failed' as const, reason: 'Output checksum mismatch' }
	};
	const next = presentation.sync([corrected]);
	assert.match(first.announcements[0]!.text, /Worker disconnected/);
	assert.deepEqual(next.announcements, [
		{ id: 'a', text: 'a · Rendering. Failed: Output checksum mismatch' }
	]);
	assert.deepEqual(presentation.sync([{ ...corrected }]).announcements, next.announcements);
	assert.equal(jobs.size, 0);
	assert.equal(next.hidden.size, 0);
});
