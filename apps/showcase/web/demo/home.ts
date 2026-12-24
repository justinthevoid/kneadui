// What a synthetic home needs beyond its widgets (widget-board-home.ts): the cards that need
// someone, a running job and the notes behind an event. Everything here is invented.
import type { ActivityRecord } from '@kneadui/core/live-activity';

export interface Need {
	readonly id: string;
	readonly source: string;
	readonly level: 'now' | 'call' | 'watch' | 'know';
	readonly title: string;
	readonly body: string;
	readonly actions: readonly string[];
}

export const needs: readonly Need[] = [
	{
		id: 'payout',
		source: 'Harbor',
		level: 'now',
		title: 'A payout was returned',
		body: 'The bank account on file has closed. Add another before Friday.',
		actions: ['Add an account', 'Later']
	},
	{
		id: 'cover',
		source: 'Lantern',
		level: 'call',
		title: 'Pick a cover for issue 12',
		body: 'Two drafts are ready.',
		actions: ['Compare them']
	},
	{
		id: 'slow',
		source: 'Orchard',
		level: 'watch',
		title: 'Search is slower than usual',
		body: 'Up from 0.3 to 0.9 seconds since 7 AM.',
		actions: []
	},
	{
		id: 'backup',
		source: 'Studio',
		level: 'know',
		title: 'Last night’s backup finished',
		body: '214 new photos.',
		actions: []
	}
];

/** Enough to fold on every wide home. */
export const manyNeeds: readonly Need[] = [
	...needs,
	...['Pier', 'Mill', 'Attic', 'Depot'].map((source): Need => ({
		id: source.toLowerCase(),
		source,
		level: 'know',
		title: `${source} published a build`,
		body: 'Nothing to do.',
		actions: []
	}))
];

export const activity: readonly ActivityRecord[] = [
	{
		id: 'covers',
		who: 'Lantern',
		what: 'Drawing covers',
		startedAt: 1,
		outcome: { status: 'pending' },
		progress: { done: 14, total: 40 }
	}
];

export const notes = [
	'Ask about the chipped tooth on the left.',
	'Bring the insurance card.',
	'Parking is behind the building.'
] as const;
