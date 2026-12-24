import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { createFixturePlayer, type FixturePlayerOptions } from '../../web/demo/fixture-player.ts';
import type { QueueMoveDestination, QueueMoveIntent } from '$core/types.ts';

type FixturePlayer = ReturnType<typeof createFixturePlayer>;

function fixture(t: TestContext, options: FixturePlayerOptions = {}) {
	t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
	const player = createFixturePlayer({ latencyMs: 20, autoAdvance: false, ...options });
	t.after(() => player.dispose());
	return player;
}

function move(
	player: FixturePlayer,
	entryId: string,
	destination: QueueMoveDestination
): QueueMoveIntent {
	const context = player.getState().queueContext!;
	return {
		type: 'move',
		entryId,
		destination,
		sourceEpoch: context.sourceEpoch,
		queueRevision: context.revision
	};
}

function order(player: FixturePlayer) {
	return player.getState().entries.map((entry) => entry.id);
}

test('an acknowledged move targets one occurrence and preserves the playing identity and position', (t) => {
	const player = fixture(t);
	player.dispatch({ type: 'play' });
	t.mock.timers.tick(20);
	player.dispatch({ type: 'seek', entryId: 'entry-dusk', positionSeconds: 101 });
	t.mock.timers.tick(20);
	const before = player.getState();
	const originalEntries = new Map(before.entries.map((entry) => [entry.id, entry]));
	assert.equal(
		originalEntries.get('entry-dusk')?.trackId,
		originalEntries.get('entry-dusk-reprise')?.trackId
	);

	player.dispatch(move(player, 'entry-dusk-reprise', { type: 'before', entryId: 'entry-dusk' }));
	const pendingId = player.getState().pending!.id;
	assert.strictEqual(player.getState().entries, before.entries);
	assert.equal(player.getState().queueCommit, null);
	t.mock.timers.tick(19);
	assert.strictEqual(player.getState().entries, before.entries);
	t.mock.timers.tick(1);

	const after = player.getState();
	assert.deepEqual(order(player), [
		'entry-dusk-reprise',
		'entry-dusk',
		'entry-window',
		'entry-orbit',
		'entry-afterglow'
	]);
	for (const entry of after.entries) assert.strictEqual(entry, originalEntries.get(entry.id));
	assert.equal(after.currentEntryId, before.currentEntryId);
	assert.equal(after.selectedEntryId, before.selectedEntryId);
	assert.equal(after.playback, 'playing');
	assert.equal(after.positionSeconds, 101);
	assert.equal(after.pending, null);
	assert.equal(after.queueContext?.sourceEpoch, before.queueContext?.sourceEpoch);
	assert.notEqual(after.queueContext?.revision, before.queueContext?.revision);
	assert.equal(after.queueCommit?.requestId, pendingId);
	assert.equal(after.queueCommit?.entryId, 'entry-dusk-reprise');
	assert.equal(after.queueCommit?.sourceEpoch, after.queueContext?.sourceEpoch);
	assert.equal(after.queueCommit?.resultingRevision, after.queueContext?.revision);
});

const placements: Array<{
	name: string;
	entryId: string;
	destination: QueueMoveDestination;
	expected: string[];
}> = [
	{
		name: 'before a later neighbor',
		entryId: 'entry-window',
		destination: { type: 'before', entryId: 'entry-afterglow' },
		expected: ['entry-dusk', 'entry-orbit', 'entry-window', 'entry-afterglow', 'entry-dusk-reprise']
	},
	{
		name: 'after an earlier neighbor',
		entryId: 'entry-afterglow',
		destination: { type: 'after', entryId: 'entry-dusk' },
		expected: ['entry-dusk', 'entry-afterglow', 'entry-window', 'entry-orbit', 'entry-dusk-reprise']
	},
	{
		name: 'at the start',
		entryId: 'entry-orbit',
		destination: { type: 'start' },
		expected: ['entry-orbit', 'entry-dusk', 'entry-window', 'entry-afterglow', 'entry-dusk-reprise']
	},
	{
		name: 'at the end',
		entryId: 'entry-orbit',
		destination: { type: 'end' },
		expected: ['entry-dusk', 'entry-window', 'entry-afterglow', 'entry-dusk-reprise', 'entry-orbit']
	}
];

for (const placement of placements) {
	test(`a semantic move places its occurrence ${placement.name}`, (t) => {
		const player = fixture(t);
		player.dispatch(move(player, placement.entryId, placement.destination));
		t.mock.timers.tick(20);
		assert.deepEqual(order(player), placement.expected);
		assert.equal(player.getState().error, null);
	});
}

test('no-op moves leave a valid pending command and its desired target untouched', (t) => {
	const player = fixture(t);
	player.dispatch({ type: 'next' });
	const pending = player.getState();
	const noOps = [
		move(player, 'entry-dusk', { type: 'start' }),
		move(player, 'entry-dusk-reprise', { type: 'end' }),
		move(player, 'entry-orbit', { type: 'before', entryId: 'entry-orbit' }),
		move(player, 'entry-window', { type: 'before', entryId: 'entry-orbit' }),
		move(player, 'entry-window', { type: 'after', entryId: 'entry-dusk' })
	];
	for (const intent of noOps) {
		player.dispatch(intent);
		assert.strictEqual(player.getState(), pending);
	}
	player.dispatch({ type: 'next' });
	t.mock.timers.tick(20);
	assert.equal(player.getState().currentEntryId, 'entry-orbit');
	assert.equal(player.getState().queueCommit, null);
});

test('no-op and invalid moves do not consume the next simulated failure', (t) => {
	const player = fixture(t);
	const before = order(player);
	player.failNextCommand();
	player.dispatch(move(player, 'entry-dusk', { type: 'start' }));
	player.dispatch(move(player, 'missing-entry', { type: 'end' }));
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	t.mock.timers.tick(20);
	assert.deepEqual(order(player), before);
	assert.equal(player.getState().queueCommit, null);
	assert.equal(player.getState().error?.retryable, true);
});

test('invalid move context and neighbors cannot supersede valid playback work', (t) => {
	const player = fixture(t);
	player.dispatch({ type: 'next' });
	const pendingId = player.getState().pending?.id;
	const valid = move(player, 'entry-orbit', { type: 'start' });
	const invalid: QueueMoveIntent[] = [
		{ ...valid, sourceEpoch: 'different-source' },
		{ ...valid, queueRevision: 'obsolete-revision' },
		{ ...valid, entryId: 'missing-entry' },
		{ ...valid, destination: { type: 'before', entryId: 'missing-neighbor' } }
	];
	for (const intent of invalid) {
		player.dispatch(intent);
		assert.equal(player.getState().pending?.id, pendingId);
		assert.equal(player.getState().error?.retryable, false);
	}
	player.dispatch({ type: 'next' });
	t.mock.timers.tick(20);
	assert.equal(player.getState().currentEntryId, 'entry-orbit');
	assert.equal(player.getState().error, null);
	assert.equal(player.getState().queueCommit, null);
});

test('a newer move supersedes an older delayed result and its receipt', (t) => {
	const player = fixture(t, { latencyMs: 50 });
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	player.setLatency(10);
	player.dispatch(move(player, 'entry-dusk-reprise', { type: 'start' }));
	const latestRequestId = player.getState().pending!.id;
	t.mock.timers.tick(10);
	const applied = player.getState();
	assert.equal(applied.entries[0].id, 'entry-dusk-reprise');
	assert.equal(applied.queueCommit?.requestId, latestRequestId);
	t.mock.timers.tick(50);
	assert.strictEqual(player.getState(), applied);
});

test('the simulator single pending slot explicitly supersedes across playback and queue commands', (t) => {
	const player = fixture(t, { latencyMs: 50 });
	const initialOrder = order(player);
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	player.setLatency(10);
	player.dispatch({ type: 'select', entryId: 'entry-orbit' });
	t.mock.timers.tick(60);
	assert.deepEqual(order(player), initialOrder);
	assert.equal(player.getState().currentEntryId, 'entry-orbit');
	assert.equal(player.getState().queueCommit, null);

	player.reset();
	player.setLatency(50);
	player.dispatch({ type: 'select', entryId: 'entry-orbit' });
	player.setLatency(10);
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	t.mock.timers.tick(60);
	assert.equal(player.getState().entries.at(-1)?.id, 'entry-window');
	assert.equal(player.getState().currentEntryId, 'entry-dusk');
	assert.equal(player.getState().selectedEntryId, 'entry-dusk');
	assert.equal(player.getState().positionSeconds, 42);
});

test('a failed move preserves order and retries only the matching unchanged context', (t) => {
	const player = fixture(t);
	const before = player.getState();
	const intent = move(player, 'entry-window', { type: 'end' });
	player.failNextCommand();
	player.dispatch(intent);
	t.mock.timers.tick(20);
	assert.strictEqual(player.getState().entries, before.entries);
	assert.equal(player.getState().queueContext?.revision, before.queueContext?.revision);
	assert.equal(player.getState().queueCommit, null);
	const error = player.getState().error!;
	assert.equal(error.retryable, true);
	player.dispatch({ type: 'retry', errorId: 'obsolete-error' });
	assert.equal(player.getState().pending, null);
	player.dispatch({ type: 'retry', errorId: error.id });
	assert.deepEqual(player.getState().pending?.intent, intent);
	const retryId = player.getState().pending!.id;
	t.mock.timers.tick(20);
	assert.equal(player.getState().entries.at(-1)?.id, 'entry-window');
	assert.equal(player.getState().queueCommit?.requestId, retryId);
	assert.equal(player.getState().error, null);
});

test('retry does not silently rebase a failed move after an external queue revision', (t) => {
	const player = fixture(t);
	player.failNextCommand();
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	t.mock.timers.tick(20);
	const errorId = player.getState().error!.id;
	player.removeEntry('entry-afterglow');
	const afterRemoval = order(player);
	player.dispatch({ type: 'retry', errorId });
	assert.equal(player.getState().pending, null);
	assert.equal(player.getState().error?.retryable, false);
	t.mock.timers.tick(20);
	assert.deepEqual(order(player), afterRemoval);
	assert.equal(player.getState().queueCommit, null);
});

for (const removedEntry of ['entry-dusk-reprise', 'entry-window', 'entry-orbit']) {
	test(`removing ${removedEntry} while a move is pending invalidates its revision without resurrection`, (t) => {
		const player = fixture(t);
		player.dispatch(
			move(player, 'entry-dusk-reprise', { type: 'before', entryId: 'entry-window' })
		);
		const pending = player.getState();
		player.removeEntry(removedEntry);
		const afterRemoval = player.getState();
		assert.equal(afterRemoval.pending?.id, pending.pending?.id);
		assert.equal(afterRemoval.queueContext?.sourceEpoch, pending.queueContext?.sourceEpoch);
		assert.notEqual(afterRemoval.queueContext?.revision, pending.queueContext?.revision);
		t.mock.timers.tick(20);
		assert.strictEqual(player.getState().entries, afterRemoval.entries);
		assert.ok(!order(player).includes(removedEntry));
		assert.equal(player.getState().pending, null);
		assert.equal(player.getState().error?.retryable, false);
		assert.equal(player.getState().queueCommit, null);
	});
}

test('external current removal pauses at an adjacent occurrence and pending selection cannot resurrect a removed target', (t) => {
	const player = fixture(t);
	player.dispatch({ type: 'play' });
	t.mock.timers.tick(20);
	player.removeEntry('entry-dusk');
	assert.equal(player.getState().currentEntryId, 'entry-window');
	assert.equal(player.getState().selectedEntryId, 'entry-window');
	assert.equal(player.getState().playback, 'paused');
	assert.equal(player.getState().positionSeconds, 0);
	player.dispatch({ type: 'select', entryId: 'entry-dusk-reprise' });
	player.removeEntry('entry-dusk-reprise');
	t.mock.timers.tick(20);
	assert.equal(player.getState().currentEntryId, 'entry-window');
	assert.equal(player.getState().pending, null);
	assert.equal(player.getState().error?.retryable, false);
	for (const entryId of order(player)) player.removeEntry(entryId);
	assert.equal(player.getState().currentEntryId, null);
	assert.equal(player.getState().selectedEntryId, null);
	assert.equal(player.getState().playback, 'paused');
});

test('movement capability is checked again when a pending result arrives', (t) => {
	const player = fixture(t);
	const before = order(player);
	const revision = player.getState().queueContext?.revision;
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	player.setCanMove(false);
	assert.equal(player.getState().pending?.intent.type, 'move');
	assert.equal(player.getState().queueContext?.revision, revision);
	t.mock.timers.tick(20);
	assert.deepEqual(order(player), before);
	assert.equal(player.getState().error?.retryable, false);
	assert.equal(player.getState().queueCommit, null);
	player.setCanMove(true);
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	t.mock.timers.tick(20);
	assert.equal(player.getState().entries.at(-1)?.id, 'entry-window');
});

test('same-order refreshes and playback ticks retain the applied receipt identity and queue revision', (t) => {
	const player = fixture(t, { autoAdvance: true });
	player.dispatch({ type: 'play' });
	t.mock.timers.tick(20);
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	t.mock.timers.tick(20);
	const applied = player.getState();
	const receipt = applied.queueCommit;
	player.refreshQueue();
	assert.notStrictEqual(player.getState().entries, applied.entries);
	assert.deepEqual(player.getState().queueCommit, receipt);
	assert.notStrictEqual(player.getState().queueCommit, receipt);
	player.setCurrentDuration(500);
	const refreshedReceipt = player.getState().queueCommit;
	t.mock.timers.tick(1000);
	assert.equal(player.getState().positionSeconds, applied.positionSeconds + 1);
	assert.equal(player.getState().queueContext?.revision, applied.queueContext?.revision);
	assert.strictEqual(player.getState().queueCommit, refreshedReceipt);
	assert.equal(player.getState().queueCommit?.id, receipt?.id);
});

test('reset replaces the source epoch and disposal suppresses all later notifications', (t) => {
	let notifications = 0;
	const player = fixture(t, { onchange: () => notifications++ });
	const obsolete = move(player, 'entry-window', { type: 'end' });
	player.dispatch(obsolete);
	player.reset();
	assert.notEqual(player.getState().queueContext?.sourceEpoch, obsolete.sourceEpoch);
	const resetOrder = order(player);
	player.dispatch(obsolete);
	assert.equal(player.getState().pending, null);
	assert.equal(player.getState().error?.retryable, false);
	t.mock.timers.tick(20);
	assert.deepEqual(order(player), resetOrder);
	assert.equal(player.getState().queueCommit, null);
	player.dispatch(move(player, 'entry-window', { type: 'end' }));
	player.dispose();
	const afterDispose = notifications;
	t.mock.timers.tick(1000);
	player.refreshQueue();
	player.removeEntry('entry-dusk');
	player.setCanMove(false);
	assert.equal(notifications, afterDispose);
});

test("separate fixture sources reject each other's movement context", (t) => {
	const first = fixture(t);
	const second = createFixturePlayer({ latencyMs: 20, autoAdvance: false });
	t.after(() => second.dispose());
	assert.notEqual(
		first.getState().queueContext?.sourceEpoch,
		second.getState().queueContext?.sourceEpoch
	);
	const intent = move(first, 'entry-window', { type: 'end' });
	second.dispatch(intent);
	assert.equal(second.getState().pending, null);
	assert.equal(second.getState().error?.retryable, false);
	first.dispatch(intent);
	t.mock.timers.tick(20);
	assert.equal(first.getState().entries.at(-1)?.id, 'entry-window');
	assert.equal(second.getState().entries.at(-1)?.id, 'entry-dusk-reprise');
});

test('a pending move retains its committed intent when the caller changes its original object', (t) => {
	const player = fixture(t);
	const intent = move(player, 'entry-dusk-reprise', { type: 'before', entryId: 'entry-dusk' });
	player.dispatch(intent);
	intent.entryId = 'entry-orbit';
	if (intent.destination.type === 'before') intent.destination.entryId = 'entry-afterglow';
	t.mock.timers.tick(20);
	assert.equal(player.getState().entries[0].id, 'entry-dusk-reprise');
	assert.equal(player.getState().queueCommit?.entryId, 'entry-dusk-reprise');
});
