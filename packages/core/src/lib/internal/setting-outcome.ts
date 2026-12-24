import type { Outcome } from '../types.js';

/** The last observed value, never the proposed one. */
export function observed<T>(outcome: Outcome<T>): T | undefined {
	return outcome.status === 'confirmed' ? outcome.value : outcome.previous;
}

export function outcomeCaption<T>(outcome: Outcome<T>, format: (value: T) => string): string {
	const previous = observed(outcome);
	if (outcome.status === 'pending') {
		return [
			outcome.proposed === undefined ? 'Pending' : 'Pending: requested ' + format(outcome.proposed),
			previous === undefined ? 'No confirmed value' : 'Last confirmed: ' + format(previous),
			outcome.message
		]
			.filter(Boolean)
			.join(' · ');
	}
	if (outcome.status === 'failed') {
		return [
			'Failed: ' + outcome.reason,
			previous === undefined ? 'No confirmed value' : 'Last confirmed: ' + format(previous)
		].join(' · ');
	}
	return outcome.message ?? '';
}
