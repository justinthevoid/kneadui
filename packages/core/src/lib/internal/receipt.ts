import type { Outcome } from '../types.js';

export type ReceiptOutcome =
	'pending' | 'accepted' | 'verified' | 'unknown' | 'needs_review' | 'rejected';

/** Presentation-only states, preserving the original evidence vocabulary and shared Outcome. */
export type ReceiptState = ReceiptOutcome | 'held' | 'failed' | 'cancelled';
export type ReceiptReport = Exclude<ReceiptState, ReceiptOutcome> | Outcome<void> | Outcome<string>;
export type ReceiptInput = ReceiptState | Outcome<void> | Outcome<string>;

export function resolveReceipt(outcome: ReceiptInput, verification?: string | null) {
	const source = typeof outcome === 'string' ? outcome : outcome.status;
	const candidate: ReceiptState = source === 'confirmed' ? 'verified' : source;
	// Legacy strings retain their evidence prop; typed confirmation carries evidence in the
	// same immutable snapshot. An old legacy evidence string cannot verify a new report.
	const evidence =
		typeof outcome === 'string'
			? verification
			: outcome.status === 'confirmed' && typeof outcome.value === 'string'
				? outcome.value
				: undefined;
	const verified = candidate === 'verified' && Boolean(evidence?.trim());
	const display: ReceiptState = candidate === 'verified' && !verified ? 'unknown' : candidate;
	const message =
		typeof outcome !== 'string'
			? outcome.status === 'failed'
				? outcome.reason
				: outcome.message
			: undefined;
	return {
		source,
		display,
		verified,
		evidence: verified ? evidence : undefined,
		missingEvidence: candidate === 'verified' && !verified,
		message
	};
}
