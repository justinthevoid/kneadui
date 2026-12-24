import type { PlayerIntent, PlayerQueueState, QueueEntry, QueueMoveIntent } from '$core/types.ts';

export type FixtureScenario = 'normal' | 'long' | 'missing-art' | 'empty' | 'unknown-duration';

/** Fictional metadata and artwork colors. No audio or provider requests are made. */
export function createFixtureState(scenario: FixtureScenario = 'normal'): PlayerQueueState {
	let entries: QueueEntry[] = [
		{
			id: 'entry-dusk',
			trackId: 'track-dusk',
			title: 'As the city slows',
			artist: 'June & the Satellites',
			album: 'Small hours',
			durationSeconds: 248,
			artwork: { from: '#e5ad76', to: '#7a7183', accent: '#f5d4a8' }
		},
		{
			id: 'entry-window',
			trackId: 'track-window',
			title: 'Open window',
			artist: 'Soft Current',
			album: 'A room of our own',
			durationSeconds: 216,
			artwork: { from: '#89aaa0', to: '#355d66', accent: '#e7d9b6' }
		},
		{
			id: 'entry-orbit',
			trackId: 'track-orbit',
			title: 'In a quiet orbit',
			artist: 'Mira Sol',
			album: 'Between places',
			durationSeconds: 192,
			artwork: { from: '#b0afd1', to: '#635986', accent: '#f2c4ae' }
		},
		{
			id: 'entry-afterglow',
			trackId: 'track-afterglow',
			title: 'Afterglow, again',
			artist: 'The Paper Hours',
			album: 'Almost home',
			durationSeconds: 274,
			artwork: { from: '#dc9c84', to: '#835b56', accent: '#f5dab6' }
		},
		{
			id: 'entry-dusk-reprise',
			trackId: 'track-dusk',
			title: 'As the city slows',
			artist: 'June & the Satellites',
			album: 'Small hours',
			durationSeconds: 248,
			artwork: { from: '#e5ad76', to: '#7a7183', accent: '#f5d4a8' }
		}
	];
	if (scenario === 'long') {
		entries = entries.map((entry, index) =>
			index === 0
				? {
						...entry,
						title: 'Somewhere between the last train home and the first light of morning',
						artist: 'June & the Satellites with the North Window Ensemble'
					}
				: entry
		);
	}
	if (scenario === 'missing-art') entries = entries.map(({ artwork: _artwork, ...entry }) => entry);
	if (scenario === 'unknown-duration')
		entries = entries.map((entry, index) =>
			index === 0 ? { ...entry, durationSeconds: 0 } : entry
		);
	if (scenario === 'empty') entries = [];
	return {
		entries,
		currentEntryId: entries[0]?.id ?? null,
		selectedEntryId: entries[0]?.id ?? null,
		playback: 'paused',
		positionSeconds: entries.length ? 42 : 0,
		pending: null,
		error: null
	};
}

export interface FixturePlayerOptions {
	onchange?: (state: PlayerQueueState) => void;
	scenario?: FixtureScenario;
	latencyMs?: number;
	/** Advance the fictional playhead only after an acknowledged play command. */
	autoAdvance?: boolean;
}

/**
 * Example-only adapter with one pending slot: the latest valid playback or queue command wins.
 * This is a simulator policy, not a live provider's concurrency contract. Old timers deliberately
 * resolve so supersession is exercised; invalid commands and no-op moves never supersede work.
 */
export function createFixturePlayer(options: FixturePlayerOptions = {}) {
	let scenario = options.scenario ?? 'normal';
	let queueRevision = 0;
	let state: PlayerQueueState = {
		...createFixtureState(scenario),
		queueContext: {
			sourceEpoch: `fixture-source-${crypto.randomUUID()}`,
			revision: 'queue-0',
			canMove: true
		},
		queueCommit: null
	};
	let generation = 0;
	let commandSequence = 0;
	let latencyMs = options.latencyMs ?? 280;
	let disposed = false;
	let failNext = false;
	let desiredEntryId: string | null = null;
	let lastFailure: { id: string; intent: PlayerIntent } | null = null;
	const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
	let playbackTimer: ReturnType<typeof setInterval> | undefined;

	function publish(next: PlayerQueueState) {
		if (disposed) return;
		state = next;
		options.onchange?.(next);
	}

	function stopClock() {
		if (playbackTimer !== undefined) clearInterval(playbackTimer);
		playbackTimer = undefined;
	}

	function reconcileClock() {
		if (options.autoAdvance === false || state.playback !== 'playing') {
			stopClock();
			return;
		}
		if (playbackTimer !== undefined) return;
		playbackTimer = setInterval(() => {
			const current = state.entries.find((entry) => entry.id === state.currentEntryId);
			if (!current || current.durationSeconds <= 0) return;
			const positionSeconds = Math.min(state.positionSeconds + 1, current.durationSeconds);
			const playback = positionSeconds === current.durationSeconds ? 'paused' : state.playback;
			publish({ ...state, positionSeconds, playback });
			if (playback === 'paused') stopClock();
		}, 1000);
	}

	function reject(id: string, message: string, intent?: PlayerIntent) {
		desiredEntryId = state.currentEntryId;
		lastFailure = intent ? { id, intent } : null;
		publish({
			...state,
			pending: null,
			error: { id, message, retryable: Boolean(intent), retryLabel: 'Try again', outcome: 'failed' }
		});
	}

	function rejectInvalid(id: string, message: string) {
		// Validation errors do not supersede an already valid command or its target.
		lastFailure = null;
		publish({ ...state, error: { id, message, retryable: false, outcome: 'failed' } });
	}

	function resolveMove(
		intent: QueueMoveIntent
	):
		| { status: 'invalid'; message: string }
		| { status: 'unchanged' }
		| { status: 'changed'; entries: readonly QueueEntry[] } {
		const context = state.queueContext;
		if (!context?.canMove) {
			return { status: 'invalid', message: 'Queue movement is unavailable in this demo.' };
		}
		if (intent.sourceEpoch !== context.sourceEpoch || intent.queueRevision !== context.revision) {
			return {
				status: 'invalid',
				message:
					'The queue changed before this move could be applied. Choose its destination again.'
			};
		}
		const entry = state.entries.find((entry) => entry.id === intent.entryId);
		if (!entry) {
			return { status: 'invalid', message: 'The queue entry to move is no longer available.' };
		}
		const remaining = state.entries.filter((entry) => entry.id !== intent.entryId);
		let destinationIndex: number;
		if (intent.destination.type === 'start') {
			destinationIndex = 0;
		} else if (intent.destination.type === 'end') {
			destinationIndex = remaining.length;
		} else {
			const neighborId = intent.destination.entryId;
			if (neighborId === intent.entryId) return { status: 'unchanged' };
			const neighborIndex = remaining.findIndex((entry) => entry.id === neighborId);
			if (neighborIndex < 0) {
				return {
					status: 'invalid',
					message: 'The destination queue entry is no longer available.'
				};
			}
			destinationIndex = neighborIndex + (intent.destination.type === 'after' ? 1 : 0);
		}
		const entries = [
			...remaining.slice(0, destinationIndex),
			entry,
			...remaining.slice(destinationIndex)
		];
		return entries.every((entry, index) => entry.id === state.entries[index].id)
			? { status: 'unchanged' }
			: { status: 'changed', entries };
	}

	function dispatch(incoming: PlayerIntent) {
		if (disposed) return;
		let intent = incoming;
		if (incoming.type === 'retry') {
			if (
				!lastFailure ||
				incoming.errorId !== lastFailure.id ||
				incoming.errorId !== state.error?.id
			)
				return;
			intent = lastFailure.intent;
		}
		// The pending command owns a snapshot of its context and semantic destination.
		if (intent.type === 'move') intent = { ...intent, destination: { ...intent.destination } };
		const id = `fixture-command-${++commandSequence}`;
		const current = state.entries.find((entry) => entry.id === state.currentEntryId);
		let targetEntryId: string | null = state.currentEntryId;

		if (intent.type === 'move') {
			const move = resolveMove(intent);
			if (move.status === 'invalid') {
				rejectInvalid(id, move.message);
				return;
			}
			if (move.status === 'unchanged') return;
		} else if (!current) {
			rejectInvalid(id, 'The demo queue is empty. Choose another scene to try playback.');
			return;
		} else if (intent.type === 'select') {
			const entryId = intent.entryId;
			if (!state.entries.some((entry) => entry.id === entryId)) {
				rejectInvalid(id, 'That queue entry is no longer available.');
				return;
			}
			targetEntryId = intent.entryId;
		} else if (intent.type === 'previous' || intent.type === 'next') {
			const index = state.entries.findIndex((entry) => entry.id === (desiredEntryId ?? current.id));
			const target = index + (intent.type === 'next' ? 1 : -1);
			targetEntryId = state.entries[Math.max(0, Math.min(state.entries.length - 1, target))].id;
		} else if (intent.type === 'seek') {
			if (
				intent.entryId !== current.id ||
				!Number.isFinite(intent.positionSeconds) ||
				current.durationSeconds <= 0
			) {
				rejectInvalid(id, 'That seek is no longer valid for the current track.');
				return;
			}
			intent = {
				...intent,
				positionSeconds: Math.max(0, Math.min(current.durationSeconds, intent.positionSeconds))
			};
		}
		const request = ++generation;
		desiredEntryId = targetEntryId;
		const shouldFail = failNext;
		failNext = false;
		lastFailure = null;
		const label =
			intent.type === 'play'
				? 'Starting playback…'
				: intent.type === 'pause'
					? 'Pausing playback…'
					: intent.type === 'seek'
						? 'Saving position…'
						: intent.type === 'move'
							? 'Moving queue entry…'
							: 'Cueing track…';
		publish({ ...state, pending: { id, intent, label }, error: null });
		const committedIntent = intent;
		const timer = setTimeout(() => {
			pendingTimers.delete(timer);
			if (disposed || request !== generation) return;
			const move = committedIntent.type === 'move' ? resolveMove(committedIntent) : null;
			if (move?.status === 'invalid') {
				reject(id, move.message);
				return;
			}
			if (move?.status === 'unchanged') {
				publish({ ...state, pending: null, error: null });
				return;
			}
			if (shouldFail) {
				reject(
					id,
					'The demo command failed. Your last confirmed state is unchanged.',
					committedIntent
				);
				return;
			}
			let next: PlayerQueueState = { ...state, pending: null, error: null };
			if (committedIntent.type === 'play' || committedIntent.type === 'pause') {
				if (
					targetEntryId !== state.currentEntryId ||
					!state.entries.some((entry) => entry.id === targetEntryId)
				) {
					reject(id, 'The current track changed before playback could be updated.');
					return;
				}
				next.playback = committedIntent.type === 'play' ? 'playing' : 'paused';
			} else if (committedIntent.type === 'seek') {
				const latestEntry = state.entries.find((entry) => entry.id === state.currentEntryId);
				if (
					committedIntent.entryId !== state.currentEntryId ||
					!latestEntry ||
					latestEntry.durationSeconds <= 0
				) {
					reject(id, 'The track or available duration changed before the seek could be applied.');
					return;
				}
				next.positionSeconds = Math.min(
					latestEntry.durationSeconds,
					committedIntent.positionSeconds
				);
			} else if (committedIntent.type === 'move' && move?.status === 'changed') {
				const context = state.queueContext!;
				const revision = `queue-${++queueRevision}`;
				next.entries = move.entries;
				next.queueContext = { ...context, revision };
				next.queueCommit = {
					id: `${context.sourceEpoch}:${id}:applied`,
					requestId: id,
					entryId: committedIntent.entryId,
					sourceEpoch: context.sourceEpoch,
					resultingRevision: revision
				};
			} else if (
				committedIntent.type === 'select' ||
				committedIntent.type === 'previous' ||
				committedIntent.type === 'next'
			) {
				if (!state.entries.some((entry) => entry.id === targetEntryId)) {
					reject(id, 'The requested track was removed before it could be selected.');
					return;
				}
				next.currentEntryId = targetEntryId;
				next.selectedEntryId = targetEntryId;
				next.positionSeconds = 0;
			}
			publish(next);
			reconcileClock();
		}, latencyMs);
		pendingTimers.add(timer);
	}

	function clearPending() {
		for (const timer of pendingTimers) clearTimeout(timer);
		pendingTimers.clear();
		stopClock();
	}

	return {
		getState: () => state,
		dispatch,
		setLatency(value: number) {
			latencyMs = Number.isFinite(value) ? Math.max(0, Math.min(2000, value)) : 280;
		},
		setCurrentDuration(seconds: number) {
			if (disposed || !Number.isFinite(seconds) || seconds < 0) return;
			publish({
				...state,
				entries: state.entries.map((entry) =>
					entry.id === state.currentEntryId ? { ...entry, durationSeconds: seconds } : entry
				)
			});
		},
		/** Simulate another client removing one occurrence; this is not a user move receipt. */
		removeEntry(entryId: string) {
			if (disposed) return;
			const index = state.entries.findIndex((entry) => entry.id === entryId);
			if (index < 0) return;
			const entries = state.entries.filter((entry) => entry.id !== entryId);
			const neighborId = entries[Math.min(index, entries.length - 1)]?.id ?? null;
			const removedCurrent = state.currentEntryId === entryId;
			const currentEntryId = removedCurrent ? neighborId : state.currentEntryId;
			if (desiredEntryId === entryId) desiredEntryId = currentEntryId;
			publish({
				...state,
				entries,
				queueContext: { ...state.queueContext!, revision: `queue-${++queueRevision}` },
				queueCommit: null,
				currentEntryId,
				selectedEntryId: state.selectedEntryId === entryId ? neighborId : state.selectedEntryId,
				playback: removedCurrent ? 'paused' : state.playback,
				positionSeconds: removedCurrent ? 0 : state.positionSeconds
			});
			// Pending commands reconcile against this new snapshot when their result arrives.
			reconcileClock();
		},
		/** Republish equivalent data and the same outcome identity, as a refresh might do. */
		refreshQueue() {
			if (disposed) return;
			publish({
				...state,
				entries: state.entries.map((entry) => ({ ...entry })),
				queueContext: { ...state.queueContext! },
				queueCommit: state.queueCommit ? { ...state.queueCommit } : null
			});
		},
		setCanMove(canMove: boolean) {
			if (disposed || state.queueContext?.canMove === canMove) return;
			publish({ ...state, queueContext: { ...state.queueContext!, canMove } });
		},
		failNextCommand() {
			failNext = true;
		},
		reset(nextScenario: FixtureScenario = scenario) {
			if (disposed) return;
			generation += 1;
			clearPending();
			scenario = nextScenario;
			desiredEntryId = null;
			lastFailure = null;
			failNext = false;
			queueRevision = 0;
			publish({
				...createFixtureState(scenario),
				queueContext: {
					sourceEpoch: `fixture-source-${crypto.randomUUID()}`,
					revision: 'queue-0',
					canMove: true
				},
				queueCommit: null
			});
		},
		dispose() {
			disposed = true;
			generation += 1;
			clearPending();
		}
	};
}
