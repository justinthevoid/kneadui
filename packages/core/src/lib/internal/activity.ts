import type { Outcome } from '../types.js';

/** Measured progress, not an operation outcome. Percent is in the range 0–100. */
export type ActivityProgress =
	{ readonly done: number; readonly total: number } | { readonly percent: number };

export interface ActivityRecord {
	/** Unique, stable identity of one operation; do not reuse for another run. */
	readonly id: string;
	readonly who: string;
	readonly what: string;
	/** Adapter-supplied start time/order. Greater values are newer. */
	readonly startedAt: number;
	readonly outcome: Outcome<void>;
	readonly progress?: ActivityProgress;
	/** Adapter-provided display words, not an estimated deadline calculated here. */
	readonly estimate?: string;
	readonly link?: { readonly url: string; readonly label?: string };
}

export interface ActivityObservation {
	readonly percent: number;
	readonly count?: { readonly done: number; readonly total: number };
}

const finite = (n: number) => typeof n === 'number' && Number.isFinite(n);

/** Unknown stays unknown; 0 is an actual observation. Invalid ranges are not measurements. */
export function observeActivity(progress?: ActivityProgress): ActivityObservation | undefined {
	if (!progress) return undefined;
	if ('percent' in progress)
		return finite(progress.percent) && progress.percent >= 0 && progress.percent <= 100
			? { percent: progress.percent }
			: undefined;
	if (
		!finite(progress.done) ||
		!finite(progress.total) ||
		progress.total <= 0 ||
		progress.done < 0 ||
		progress.done > progress.total
	)
		return undefined;
	const { done, total } = progress;
	return { percent: (done / total) * 100, count: { done, total } };
}

export function orderedActivities(records: readonly ActivityRecord[]): ActivityRecord[] {
	const unique = [...new Map(records.map((record) => [record.id, record])).values()];
	const start = (record: ActivityRecord) =>
		finite(record.startedAt) ? record.startedAt : -Infinity;
	return unique.sort((a, b) => {
		const x = start(a),
			y = start(b);
		return x === y ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : x > y ? -1 : 1;
	});
}

export function activityState(record: ActivityRecord): string {
	if (record.outcome.status === 'confirmed')
		return 'Done' + (record.outcome.message ? ' · ' + record.outcome.message : '');
	if (record.outcome.status === 'failed') return 'Failed · Look into it';
	return observeActivity(record.progress)?.percent === 100
		? 'Awaiting confirmation'
		: 'In progress';
}

export interface ActivityAnnouncement {
	readonly id: string;
	readonly text: string;
}

export interface ActivityClock {
	set(callback: () => void, delay: number): unknown;
	clear(handle: unknown): void;
}

const clock: ActivityClock = {
	set: (callback, delay) => setTimeout(callback, delay),
	clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
};

interface Entry {
	status: Outcome<void>['status'];
	quarter: number;
	announcement: ActivityAnnouncement;
	timer?: { handle: unknown };
	hidden: boolean;
}

export interface ActivityPresentationSnapshot {
	readonly hidden: ReadonlySet<string>;
	readonly announcements: readonly ActivityAnnouncement[];
}

export const confirmedActivityMs = 4000;

/**
 * Presentation memory for a single mounted component. Neither timers nor progress
 * manufacture an outcome. A retained confirmed ID can expire only once until its
 * adapter changes status or removes it. Live copy changes only at real boundaries.
 */
export class ActivityPresentation {
	readonly #entries = new Map<string, Entry>();
	readonly #changed: (snapshot: ActivityPresentationSnapshot) => void;
	readonly #clock: ActivityClock;

	constructor(changed: (snapshot: ActivityPresentationSnapshot) => void, scheduler = clock) {
		this.#changed = changed;
		this.#clock = scheduler;
	}

	#cancel(entry: Entry) {
		if (entry.timer) this.#clock.clear(entry.timer.handle);
		entry.timer = undefined;
	}

	#snapshot(): ActivityPresentationSnapshot {
		return {
			hidden: new Set([...this.#entries].filter(([, entry]) => entry.hidden).map(([id]) => id)),
			announcements: [...this.#entries.values()]
				.map((entry) => entry.announcement)
				.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
		};
	}

	sync(records: readonly ActivityRecord[]): ActivityPresentationSnapshot {
		const items = orderedActivities(records);
		const ids = new Set(items.map((record) => record.id));
		for (const [id, entry] of this.#entries) {
			if (!ids.has(id)) {
				this.#cancel(entry);
				this.#entries.delete(id);
			}
		}
		for (const record of items) {
			const status = record.outcome.status;
			const observed = observeActivity(record.progress);
			const quarter = Math.floor((observed?.percent ?? 0) / 25);
			const name = record.who + ' · ' + record.what;
			let entry = this.#entries.get(record.id);
			if (!entry || entry.status !== status) {
				if (entry) this.#cancel(entry);
				const text =
					status === 'confirmed'
						? name + '. ' + activityState(record)
						: status === 'failed'
							? name + '. Failed: ' + record.outcome.reason
							: name +
								'. Started' +
								(observed ? ' · ' + Math.floor(observed.percent) + '%' : '') +
								(observed?.percent === 100 ? ' · Awaiting confirmation' : '');
				entry = { status, quarter, announcement: { id: record.id, text }, hidden: false };
				this.#entries.set(record.id, entry);
				if (status === 'confirmed') {
					const current = entry;
					current.timer = {
						handle: this.#clock.set(() => {
							if (this.#entries.get(record.id) !== current) return;
							current.timer = undefined;
							current.hidden = true;
							this.#changed(this.#snapshot());
						}, confirmedActivityMs)
					};
				}
			} else if (record.outcome.status === 'failed') {
				// An adapter can correct its reason without changing the outcome.
				// Update the one existing live-region entry, not the lifetime.
				const text = name + '. Failed: ' + record.outcome.reason;
				if (entry.announcement.text !== text) entry.announcement = { id: record.id, text };
			} else if (status === 'pending' && observed && quarter > entry.quarter) {
				// A jump may cross multiple quarters; announce only the latest crossed boundary,
				// never a fabricated historical update. Do not re-announce after a regression.
				entry.quarter = quarter;
				entry.announcement = {
					id: record.id,
					text:
						name +
						'. ' +
						quarter * 25 +
						'%' +
						(quarter === 4 ? ' · Awaiting confirmation' : ' · In progress')
				};
			}
		}
		return this.#snapshot();
	}

	dispose() {
		for (const entry of this.#entries.values()) this.#cancel(entry);
		this.#entries.clear();
	}
}
