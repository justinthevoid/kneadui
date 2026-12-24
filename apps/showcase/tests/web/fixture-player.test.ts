import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { createFixturePlayer, createFixtureState } from '../../web/demo/fixture-player.ts';

test('a play request remains pending until its simulated acknowledgment', async () => {
	const player = createFixturePlayer({ latencyMs: 5, autoAdvance: false });
	player.dispatch({ type: 'play' });
	assert.equal(player.getState().playback, 'paused');
	assert.equal(player.getState().pending?.intent.type, 'play');
	await wait(15);
	assert.equal(player.getState().playback, 'playing');
	assert.equal(player.getState().pending, null);
	player.dispose();
});

test('a late older selection cannot replace a newer acknowledged selection', async () => {
	const player = createFixturePlayer({ latencyMs: 30, autoAdvance: false });
	player.dispatch({ type: 'select', entryId: 'entry-window' });
	player.setLatency(0);
	player.dispatch({ type: 'select', entryId: 'entry-orbit' });
	await wait(10);
	assert.equal(player.getState().currentEntryId, 'entry-orbit');
	await wait(35);
	assert.equal(player.getState().currentEntryId, 'entry-orbit');
	assert.equal(player.getState().error, null);
	player.dispose();
});

test('duplicate recordings retain distinct queue occurrence identity', async () => {
	const player = createFixturePlayer({ latencyMs: 0, autoAdvance: false });
	const entries = player.getState().entries;
	assert.equal(entries[0].trackId, entries[4].trackId);
	assert.notEqual(entries[0].id, entries[4].id);
	player.dispatch({ type: 'select', entryId: entries[4].id });
	await wait(5);
	assert.equal(player.getState().currentEntryId, entries[4].id);
	player.dispose();
});

test('failed commands preserve confirmed state and retry only the matching failure', async () => {
	const player = createFixturePlayer({ latencyMs: 0, autoAdvance: false });
	player.failNextCommand();
	player.dispatch({ type: 'select', entryId: 'entry-window' });
	await wait(5);
	assert.equal(player.getState().currentEntryId, 'entry-dusk');
	const error = player.getState().error;
	assert.equal(error?.outcome, 'failed');
	assert.ok(error?.retryable);
	player.dispatch({ type: 'retry', errorId: 'an-old-error' });
	assert.equal(player.getState().pending, null);
	player.dispatch({ type: 'retry', errorId: error!.id });
	await wait(5);
	assert.equal(player.getState().currentEntryId, 'entry-window');
	assert.equal(player.getState().error, null);
	player.dispose();
});

test('seek is bounded and cannot target a different or obsolete occurrence', async () => {
	const player = createFixturePlayer({ latencyMs: 0, autoAdvance: false });
	player.dispatch({ type: 'seek', entryId: 'entry-dusk', positionSeconds: 10000 });
	await wait(5);
	assert.equal(player.getState().positionSeconds, 248);
	player.dispatch({ type: 'seek', entryId: 'entry-window', positionSeconds: 100 });
	assert.equal(player.getState().positionSeconds, 248);
	assert.ok(player.getState().error);
	player.dispatch({ type: 'seek', entryId: 'entry-dusk', positionSeconds: Number.NaN });
	assert.equal(player.getState().positionSeconds, 248);
	player.dispose();
});

test('reset and disposal prevent pending results from writing into a new or removed scene', async () => {
	let notifications = 0;
	const player = createFixturePlayer({
		latencyMs: 20,
		autoAdvance: false,
		onchange: () => notifications++
	});
	player.dispatch({ type: 'select', entryId: 'entry-window' });
	player.reset('empty');
	await wait(30);
	assert.equal(player.getState().currentEntryId, null);
	assert.equal(player.getState().entries.length, 0);
	player.reset('normal');
	player.dispatch({ type: 'play' });
	player.dispose();
	const afterDispose = notifications;
	await wait(30);
	assert.equal(notifications, afterDispose);
	assert.equal(player.getState().playback, 'paused');
});

test('adverse fixtures expose missing information without inventing it', () => {
	assert.equal(createFixtureState('empty').entries.length, 0);
	assert.equal(createFixtureState('missing-art').entries[0].artwork, undefined);
	assert.equal(createFixtureState('unknown-duration').entries[0].durationSeconds, 0);
	assert.ok(createFixtureState('long').entries[0].title.length > 60);
});

test('invalid incoming intents leave an earlier valid command pending and able to commit', async () => {
	const player = createFixturePlayer({ latencyMs: 20, autoAdvance: false });
	player.dispatch({ type: 'select', entryId: 'entry-window' });
	const pendingId = player.getState().pending?.id;
	player.dispatch({ type: 'select', entryId: 'missing-entry' });
	assert.equal(player.getState().pending?.id, pendingId);
	player.dispatch({ type: 'seek', entryId: 'entry-orbit', positionSeconds: 88 });
	assert.equal(player.getState().pending?.id, pendingId);
	assert.ok(player.getState().error);
	await wait(35);
	assert.equal(player.getState().currentEntryId, 'entry-window');
	assert.equal(player.getState().pending, null);
	assert.equal(player.getState().error, null);
	player.dispose();
});

test('a pending seek reconciles against the latest available duration', async () => {
	const player = createFixturePlayer({ latencyMs: 10, autoAdvance: false });
	player.dispatch({ type: 'seek', entryId: 'entry-dusk', positionSeconds: 88 });
	player.setCurrentDuration(60);
	await wait(25);
	assert.equal(player.getState().positionSeconds, 60);
	player.dispatch({ type: 'seek', entryId: 'entry-dusk', positionSeconds: 55 });
	player.setCurrentDuration(0);
	await wait(25);
	assert.equal(player.getState().positionSeconds, 60);
	assert.equal(player.getState().pending, null);
	assert.ok(player.getState().error);
	player.dispose();
});
