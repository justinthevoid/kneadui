import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveReceipt, type ReceiptOutcome } from '../src/lib/internal/receipt.ts';

test('all legacy receipt states retain their semantics and only verified uses evidence', () => {
	const states: ReceiptOutcome[] = ['pending', 'accepted', 'unknown', 'needs_review', 'rejected'];
	for (const state of states)
		assert.deepEqual(resolveReceipt(state, 'Previous evidence'), {
			source: state,
			display: state,
			verified: false,
			evidence: undefined,
			missingEvidence: false,
			message: undefined
		});
	assert.equal(resolveReceipt('verified', 'Receipt hash').verified, true);
	assert.equal(resolveReceipt('verified', '  ').display, 'unknown');
});
test('shared outcome never turns a proposal or failure into verification', () => {
	assert.equal(
		resolveReceipt({ status: 'pending', message: 'Waiting' }, 'Old evidence').display,
		'pending'
	);
	assert.equal(
		resolveReceipt({ status: 'confirmed', message: 'Adapter confirmed' }).display,
		'unknown'
	);
	assert.equal(
		resolveReceipt({
			status: 'confirmed',
			value: 'Verified artifact',
			message: 'Adapter confirmed'
		}).display,
		'verified'
	);
	const failed = resolveReceipt(
		{ status: 'failed', reason: 'Worker disconnected' },
		'Old evidence'
	);
	assert.equal(failed.display, 'failed');
	assert.equal(failed.verified, false);
	assert.equal(failed.message, 'Worker disconnected');
});
test('explicit held and cancelled remain distinct even if a stale verification string exists', () => {
	for (const state of ['held', 'failed', 'cancelled'] as const) {
		assert.equal(resolveReceipt(state, 'Old evidence').display, state);
		assert.equal(resolveReceipt(state, 'Old evidence').verified, false);
	}
});

test('typed confirmation never borrows a stale legacy verification string', () => {
	const stale = resolveReceipt(
		{ status: 'confirmed', message: 'Worker reported complete' },
		'Old operation digest'
	);
	assert.equal(stale.display, 'unknown');
	assert.equal(stale.evidence, undefined);
	const observed = resolveReceipt(
		{ status: 'confirmed', value: 'New operation digest' },
		'Old operation digest'
	);
	assert.equal(observed.verified, true);
	assert.equal(observed.evidence, 'New operation digest');
});
