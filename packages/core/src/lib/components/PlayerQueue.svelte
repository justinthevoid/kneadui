<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Disclosure from './Disclosure.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Maximize from '@lucide/svelte/icons/maximize';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import SkipBack from '@lucide/svelte/icons/skip-back';
	import SkipForward from '@lucide/svelte/icons/skip-forward';
	import TextAlignStart from '@lucide/svelte/icons/text-align-start';
	import X from '@lucide/svelte/icons/x';
	import Icon from './Icon.svelte';
	import SeekControl from './SeekControl.svelte';
	import { useMotion } from '../motion/motion.svelte.js';
	import { queueContinuity, queueReceipt } from '../internal/queue-continuity.svelte.js';
	import type { PlayerIntent, PlayerQueueState, SeekPreview } from '../types.js';

	interface Props {
		state: PlayerQueueState;
		onintent: (intent: PlayerIntent) => void;
		onpreview?: (preview: SeekPreview | null) => void;
		label?: string;
		queueOpen?: boolean;
		/** Optional application controls before the queue contents, inside its disclosure. */
		queueHeader?: Snippet;
		class?: string;
	}
	let {
		state: snapshot,
		onintent,
		onpreview,
		label = 'Player',
		queueOpen = $bindable(true),
		queueHeader,
		class: className = ''
	}: Props = $props();
	const uid = $props.id();
	const motion = useMotion();
	let canMove = $derived(!!snapshot.queueContext?.canMove);
	let queueRows = $derived.by(() => {
		const totals = new Map<string, number>();
		const occurrences = new Map<string, number>();
		for (const entry of snapshot.entries) {
			totals.set(entry.trackId, (totals.get(entry.trackId) ?? 0) + 1);
		}
		return snapshot.entries.map((entry, index) => {
			const occurrence = (occurrences.get(entry.trackId) ?? 0) + 1;
			occurrences.set(entry.trackId, occurrence);
			const totalOccurrences = totals.get(entry.trackId) ?? 1;
			const occurrenceLabel =
				totalOccurrences > 1 ? `, occurrence ${occurrence} of ${totalOccurrences}` : '';
			return {
				entry,
				index,
				occurrence,
				totalOccurrences,
				label: `${entry.title}, ${entry.artist}${occurrenceLabel}, queue position ${index + 1} of ${snapshot.entries.length}`
			};
		});
	});
	const maintainQueue = queueContinuity(motion, () => ({
		ids: snapshot.entries.map((entry) => entry.id),
		sourceEpoch: snapshot.queueContext?.sourceEpoch,
		open: queueOpen,
		canMove,
		motionAllowed: motion.allowed
	}));
	const announceQueue = queueReceipt(() => snapshot);
	let artworkExpanded = $state(false);
	let seekDraft = $state<(SeekPreview & { sourceEpoch?: string; errorId?: string }) | null>(null);
	let currentIndex = $derived(
		snapshot.entries.findIndex((entry) => entry.id === snapshot.currentEntryId)
	);
	let current = $derived(currentIndex >= 0 ? snapshot.entries[currentIndex] : undefined);
	let selectedId = $derived(snapshot.selectedEntryId ?? snapshot.currentEntryId);
	let duration = $derived(
		current && Number.isFinite(current.durationSeconds) ? Math.max(0, current.durationSeconds) : 0
	);
	let elapsed = $derived(
		current && Number.isFinite(snapshot.positionSeconds) ? Math.max(0, snapshot.positionSeconds) : 0
	);
	let confirmedPosition = $derived(duration > 0 ? Math.min(duration, elapsed) : elapsed);
	let seekResetKey = $derived(
		JSON.stringify([
			snapshot.queueContext?.sourceEpoch ?? null,
			current?.id ?? null,
			snapshot.error?.id ?? null
		])
	);
	let pendingSeek = $derived(
		snapshot.pending?.intent.type === 'seek' && snapshot.pending.intent.entryId === current?.id
			? snapshot.pending.intent.positionSeconds
			: null
	);
	let pendingEntryId = $derived(
		snapshot.pending?.intent.type === 'select' ||
			snapshot.pending?.intent.type === 'seek' ||
			snapshot.pending?.intent.type === 'move'
			? snapshot.pending.intent.entryId
			: null
	);
	let pendingText = $derived(snapshot.pending?.label ?? intentLabel(snapshot.pending?.intent));
	let playbackAction: 'play' | 'pause' = $derived(
		snapshot.pending?.intent.type === 'play'
			? 'pause'
			: snapshot.pending?.intent.type === 'pause'
				? 'play'
				: snapshot.playback === 'playing'
					? 'pause'
					: 'play'
	);
	let recoveryLabel = $derived(
		snapshot.error?.retryLabel ??
			(snapshot.error?.outcome === 'uncertain' ? 'Check again' : 'Try again')
	);

	function time(seconds: number) {
		const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
		const minutes = Math.floor(total / 60);
		return minutes + ':' + String(total % 60).padStart(2, '0');
	}
	function intentLabel(intent: PlayerIntent | undefined) {
		if (!intent) return '';
		switch (intent.type) {
			case 'play':
				return 'Starting playback';
			case 'pause':
				return 'Pausing playback';
			case 'previous':
				return 'Requesting previous track';
			case 'next':
				return 'Requesting next track';
			case 'select':
				return 'Requesting track';
			case 'seek':
				return 'Requesting ' + time(intent.positionSeconds);
			case 'move':
				return (
					'Moving ' +
					(snapshot.entries.find((entry) => entry.id === intent.entryId)?.title ?? 'queue entry')
				);
			case 'retry':
				return 'Checking playback';
		}
	}
	function isPending(type: PlayerIntent['type']) {
		return snapshot.pending?.intent.type === type;
	}
	function move(entryId: string, direction: 'up' | 'down') {
		const context = snapshot.queueContext;
		if (!context?.canMove) return;
		const index = snapshot.entries.findIndex((entry) => entry.id === entryId);
		if (index < 0) return;
		const neighbor = snapshot.entries[index + (direction === 'up' ? -1 : 1)];
		if (!neighbor) return;
		// The adapter validates this occurrence-based placement against the observed revision.
		// Pending requests leave the confirmed order intact and may be superseded by another intent.
		onintent({
			type: 'move',
			entryId,
			destination: { type: direction === 'up' ? 'before' : 'after', entryId: neighbor.id },
			sourceEpoch: context.sourceEpoch,
			queueRevision: context.revision
		});
	}
	function cancelSeek() {
		seekDraft = null;
		onpreview?.(null);
	}
	function seek(positionSeconds: number) {
		const draft = seekDraft;
		cancelSeek();
		// A presentation draft can only commit to the entry and outcome it began with.
		if (
			draft &&
			draft.entryId === snapshot.currentEntryId &&
			draft.sourceEpoch === snapshot.queueContext?.sourceEpoch &&
			draft.errorId === snapshot.error?.id &&
			duration > 0
		) {
			onintent({ type: 'seek', entryId: draft.entryId, positionSeconds });
		}
	}
</script>

<section
	{@attach maintainQueue}
	class={['knead-player', className]}
	aria-label={label}
	data-knead="player-queue"
	data-playback={snapshot.playback}
	data-current-entry-id={snapshot.currentEntryId ?? ''}
	data-queue-revision={snapshot.queueContext?.revision ?? ''}
>
	<header class="identity" data-expanded={artworkExpanded && !!current}>
		<button
			type="button"
			class="artwork-toggle"
			disabled={!current}
			aria-label={artworkExpanded ? 'Collapse artwork details' : 'Expand artwork details'}
			aria-expanded={artworkExpanded && !!current}
			aria-controls={'knead-artwork-details-' + uid}
			data-action="toggle-artwork"
			onclick={() => {
				artworkExpanded = !artworkExpanded;
			}}
		>
			<span
				class="cover"
				data-knead="artwork"
				style:--art-from={current?.artwork?.from ?? 'var(--knead-surface-muted, #ded6cb)'}
				style:--art-to={current?.artwork?.to ?? 'var(--knead-accent, #8f7767)'}
				style:--art-accent={current?.artwork?.accent ?? '#ffffff88'}
				aria-hidden="true"><span class="cover-orbit"></span></span
			>
			<span class="artwork-affordance"
				><Icon icon={artworkExpanded ? X : Maximize} size={14} /></span
			>
		</button>
		<div class="metadata">
			<p class="eyebrow">
				{current
					? snapshot.playback === 'playing'
						? 'Now playing'
						: 'Current track'
					: 'Your player'}
			</p>
			<h2>{current?.title ?? 'Nothing queued yet'}</h2>
			<p class="artist">{current?.artist ?? 'Your next listening session starts here.'}</p>
		</div>
	</header>

	<div
		class="artwork-details"
		class:expanded={artworkExpanded && !!current}
		id={'knead-artwork-details-' + uid}
		aria-hidden={!artworkExpanded || !current}
		inert={!artworkExpanded || !current}
	>
		<div class="details-clip">
			<dl>
				<div>
					<dt>Album</dt>
					<dd>{current?.album ?? 'Not provided'}</dd>
				</div>
				<div>
					<dt>Duration</dt>
					<dd>{duration > 0 ? time(duration) : 'Unknown'}</dd>
				</div>
			</dl>
		</div>
	</div>

	<div class="transport" role="group" aria-label="Playback controls">
		<Button
			iconOnly
			variant="ghost"
			aria-label="Previous track"
			data-action="previous"
			disabled={!current || currentIndex === 0}
			busy={isPending('previous')}
			onclick={() => onintent({ type: 'previous' })}
		>
			<Icon icon={SkipBack} />
		</Button>
		<Button
			iconOnly
			size="lg"
			variant="primary"
			aria-label={playbackAction === 'pause' ? 'Pause' : 'Play'}
			data-action={playbackAction}
			disabled={!current}
			busy={isPending('play') || isPending('pause')}
			onclick={() => onintent({ type: playbackAction })}
		>
			<Icon icon={playbackAction === 'pause' ? Pause : Play} size={24} />
		</Button>
		<Button
			iconOnly
			variant="ghost"
			aria-label="Next track"
			data-action="next"
			disabled={!current || currentIndex === snapshot.entries.length - 1}
			busy={isPending('next')}
			onclick={() => onintent({ type: 'next' })}
		>
			<Icon icon={SkipForward} />
		</Button>
	</div>

	<div class="scrubber">
		<SeekControl
			label="Seek"
			observedPosition={confirmedPosition}
			duration={duration > 0 ? duration : undefined}
			requestedPosition={pendingSeek ?? undefined}
			requestedThumb
			disabled={!current || duration === 0}
			busy={pendingSeek !== null}
			resetKey={seekResetKey}
			unavailableLabel="Duration unavailable"
			explanation={current && duration === 0
				? 'Seeking is unavailable until the duration is known.'
				: undefined}
			formatValue={(value) =>
				duration > 0 ? time(value) + ' of ' + time(duration) : 'Duration unavailable'}
			onpreview={(value) => {
				if (current && duration > 0) {
					seekDraft = {
						entryId: current.id,
						sourceEpoch: snapshot.queueContext?.sourceEpoch,
						errorId: snapshot.error?.id,
						positionSeconds: value
					};
					onpreview?.({ entryId: current.id, positionSeconds: value });
				}
			}}
			oncommit={seek}
			oncancel={cancelSeek}
		/>
	</div>

	<div
		class="status"
		role="status"
		aria-live="polite"
		aria-atomic="false"
		data-knead="player-status"
		data-pending={!!snapshot.pending}
		data-operation-id={snapshot.pending?.id ?? ''}
	>
		<div class="status-summary" aria-atomic="true">
			{#if snapshot.pending}
				<span class="pending-mark" aria-hidden="true"></span>
				<span>{pendingText}<span class="status-detail"> · awaiting confirmation</span></span>
			{:else if !snapshot.error}
				<span class="status-dot" aria-hidden="true"></span>
				<span
					>{current
						? snapshot.playback === 'playing'
							? 'Playing'
							: 'Paused'
						: 'Queue is empty'}</span
				>
			{/if}
		</div>
		<span class="queue-status" data-knead="queue-status" aria-atomic="true" {@attach announceQueue}
		></span>
	</div>

	{#if snapshot.error}
		<div
			class="error"
			role="alert"
			data-knead="player-error"
			data-outcome={snapshot.error.outcome ?? 'failed'}
		>
			<div>
				<p class="error-title">
					{snapshot.error.outcome === 'uncertain'
						? 'Outcome not confirmed'
						: 'Player needs attention'}
				</p>
				<p>{snapshot.error.message}</p>
			</div>
			{#if snapshot.error.retryable}
				<Button
					size="sm"
					data-action="retry"
					onclick={() => {
						if (snapshot.error) onintent({ type: 'retry', errorId: snapshot.error.id });
					}}
				>
					<Icon icon={RotateCcw} size={16} />{recoveryLabel}
				</Button>
			{/if}
		</div>
	{/if}

	<Disclosure label="Queue" bind:open={queueOpen}>
		{#snippet summary()}
			<Icon icon={TextAlignStart} size={18} /><span>Queue</span>
			<span class="queue-count"
				>{snapshot.entries.length} {snapshot.entries.length === 1 ? 'track' : 'tracks'}</span
			>
		{/snippet}
		{@render queueHeader?.()}
		{#if snapshot.entries.length}
			<ol class="queue" aria-label="Play queue">
				{#each queueRows as { entry, index, label: entryLabel, occurrence, totalOccurrences } (JSON.stringify( [snapshot.queueContext?.sourceEpoch, entry.id] ))}
					<li class="queue-row" data-queue-entry-id={entry.id}>
						<button
							type="button"
							class="queue-entry"
							data-entry-id={entry.id}
							data-track-id={entry.trackId}
							data-current={snapshot.currentEntryId === entry.id}
							data-selected={selectedId === entry.id}
							data-pending={pendingEntryId === entry.id}
							aria-pressed={selectedId === entry.id}
							aria-current={snapshot.currentEntryId === entry.id ? 'true' : undefined}
							aria-describedby={'knead-queue-position-' + uid + '-' + index}
							onclick={() => onintent({ type: 'select', entryId: entry.id })}
						>
							<span class="queue-number" aria-hidden="true"
								>{String(index + 1).padStart(2, '0')}</span
							>
							<span
								class="queue-cover"
								style:--art-from={entry.artwork?.from ?? '#cbbdb0'}
								style:--art-to={entry.artwork?.to ?? '#887a70'}
								aria-hidden="true"
							></span>
							<span class="queue-copy"
								><span class="queue-title">{entry.title}</span><span class="queue-artist"
									>{entry.artist}{#if totalOccurrences > 1}<span class="queue-occurrence">
											· occurrence {occurrence} of {totalOccurrences}</span
										>{/if}</span
								></span
							>
							<span class="queue-end">
								<span class="queue-duration" aria-hidden="true"
									>{Number.isFinite(entry.durationSeconds) && entry.durationSeconds > 0
										? time(entry.durationSeconds)
										: '—'}</span
								>
								{#if pendingEntryId === entry.id}<span class="row-indicator"
										>{isPending('move') ? 'Move pending' : 'Pending'}</span
									>
								{:else if snapshot.currentEntryId === entry.id}<span class="row-indicator"
										>Current</span
									>
								{:else if selectedId === entry.id}<span class="row-indicator">Selected</span>{/if}
							</span>
						</button>
						<span class="queue-position" id={'knead-queue-position-' + uid + '-' + index}
							>Queue position {index + 1} of {snapshot.entries.length}.</span
						>
						{#if canMove}
							<div class="queue-actions" role="group" aria-label={'Reorder ' + entryLabel}>
								<button
									type="button"
									class="queue-move"
									data-action="move-up"
									aria-label={'Move up: ' + entryLabel}
									aria-disabled={index === 0}
									onclick={() => move(entry.id, 'up')}
								>
									<span class="move-up-icon"><Icon icon={ChevronDown} size={16} /></span>
									<span class="move-label">Move up</span>
								</button>
								<button
									type="button"
									class="queue-move"
									data-action="move-down"
									aria-label={'Move down: ' + entryLabel}
									aria-disabled={index === snapshot.entries.length - 1}
									onclick={() => move(entry.id, 'down')}
								>
									<Icon icon={ChevronDown} size={16} />
									<span class="move-label">Move down</span>
								</button>
							</div>
						{/if}
					</li>
				{/each}
			</ol>
		{:else}
			<p class="empty">Tracks will appear here when they are added to your queue.</p>
		{/if}
	</Disclosure>
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-player {
			container: knead-player / inline-size;
			box-sizing: border-box;
			inline-size: 100%;
			min-inline-size: 0;
			/* Let available width bound spacing before it squeezes enlarged text. */
			padding: min(var(--knead-player-padding, 1.25rem), 5%);
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-lg, 1.5rem);
			background: var(--knead-surface, #f9f7f2);
			box-shadow: var(--knead-shadow-md, 0 8px 28px #3325140b);
			color: var(--knead-text, #292825);
		}
		.identity {
			display: grid;
			grid-template-columns: min(5rem, 96px) minmax(0, 1fr);
			align-items: center;
			gap: var(--knead-space-4, 1rem);
			transition: grid-template-columns var(--knead-duration-normal, 200ms) var(--knead-ease, ease);
		}
		.identity[data-expanded='true'] {
			grid-template-columns: min(7rem, 128px) minmax(0, 1fr);
		}
		.artwork-toggle {
			position: relative;
			display: block;
			inline-size: 100%;
			aspect-ratio: 1;
			padding: 0;
			border: 0;
			border-radius: var(--knead-radius-md, 0.85rem);
			background: transparent;
			cursor: pointer;
			touch-action: manipulation;
		}
		.artwork-toggle:disabled {
			cursor: default;
		}
		.artwork-toggle:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 4px;
		}
		.cover {
			position: absolute;
			inset: 0;
			display: block;
			overflow: hidden;
			border-radius: inherit;
			background: linear-gradient(145deg, var(--art-from), var(--art-to));
			box-shadow: inset 0 0 0 1px #ffffff24;
		}
		.cover::before {
			content: '';
			position: absolute;
			inset: -20% 24% 5% -20%;
			border-radius: 45%;
			background: var(--art-accent);
			opacity: 0.55;
			transform: rotate(-30deg);
		}
		.cover::after {
			content: '';
			position: absolute;
			inset: 30% -15% -25% 24%;
			border: 1px solid #ffffffa3;
			border-radius: 50%;
			box-shadow:
				0 0 0 9px #ffffff14,
				0 0 0 18px #ffffff0c;
		}
		.cover-orbit {
			position: absolute;
			inline-size: 17%;
			block-size: 17%;
			inset-block-start: 25%;
			inset-inline-start: 60%;
			border-radius: 50%;
			background: #ffffffba;
		}
		.artwork-affordance {
			position: absolute;
			inset-inline-end: 0.35rem;
			inset-block-end: 0.35rem;
			display: grid;
			place-items: center;
			inline-size: 1.4rem;
			block-size: 1.4rem;
			border-radius: 50%;
			color: white;
			background: #24201c70;
		}
		.metadata {
			min-inline-size: 0;
		}
		.eyebrow {
			margin: 0 0 0.4rem;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.68rem;
			font-weight: 650;
			text-transform: uppercase;
			letter-spacing: 0.11em;
		}
		h2 {
			margin: 0;
			font-size: clamp(1.1rem, 4cqi, 1.4rem);
			font-weight: 680;
			line-height: 1.25;
			letter-spacing: -0.035em;
			overflow-wrap: anywhere;
		}
		.artist {
			margin: 0.4rem 0 0;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.85rem;
			line-height: 1.45;
			overflow-wrap: anywhere;
		}
		.artwork-details {
			display: grid;
			grid-template-rows: 0fr;
			opacity: 0;
			transition:
				grid-template-rows var(--knead-duration-normal, 200ms) var(--knead-ease, ease),
				opacity var(--knead-duration-normal, 200ms) ease;
		}
		.artwork-details.expanded {
			grid-template-rows: 1fr;
			opacity: 1;
		}
		.details-clip {
			min-block-size: 0;
			overflow: hidden;
		}
		dl {
			display: flex;
			justify-content: space-between;
			flex-wrap: wrap;
			gap: 1rem;
			margin: 1rem 0 0;
			padding: 0.8rem 1rem;
			border-radius: var(--knead-radius-md, 0.85rem);
			background: var(--knead-surface-muted, #eeebe4);
			font-size: 0.8rem;
		}
		dl div {
			min-inline-size: 0;
		}
		dt {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
		}
		dd {
			margin: 0.25rem 0 0;
			overflow-wrap: anywhere;
		}
		.transport {
			display: flex;
			align-items: center;
			justify-content: center;
			flex-wrap: wrap;
			gap: min(var(--knead-space-4, 1rem), 16px);
			padding-block: var(--knead-space-5, 1.25rem) 0.5rem;
		}
		.scrubber {
			margin-block: 0.15rem 0.75rem;
		}
		.status {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: 0.25rem;
			/* Keep the ordinary pending/result lines from shifting a queue that is still settling. */
			min-block-size: 2.5rem;
			padding-block-end: 0.75rem;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
			line-height: 1.5;
			overflow-wrap: anywhere;
		}
		.status-summary {
			display: flex;
			align-items: center;
			gap: 0.45rem;
		}
		.queue-status {
			color: var(--knead-accent, #745845);
		}
		.queue-status:empty {
			display: none;
		}
		.status-dot {
			flex: 0 0 auto;
			inline-size: 0.35rem;
			block-size: 0.35rem;
			border-radius: 50%;
			background: currentColor;
		}
		.pending-mark {
			flex: 0 0 auto;
			inline-size: 0.6rem;
			block-size: 0.6rem;
			border: 1.5px solid currentColor;
			border-radius: 50%;
			border-inline-end-color: transparent;
		}
		.error {
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: 0.75rem;
			margin-block-end: 1rem;
			padding: 0.85rem;
			border: 1px solid var(--knead-danger, #a54438);
			border-radius: var(--knead-radius-md, 0.85rem);
			background: var(--knead-danger-surface, #fbefeb);
			font-size: 0.8rem;
			line-height: 1.45;
		}
		.error > div {
			flex: 1 1 12rem;
			min-inline-size: 0;
		}
		.error p {
			margin: 0;
			overflow-wrap: anywhere;
		}
		.error .error-title {
			margin-block-end: 0.25rem;
			font-weight: 650;
			color: var(--knead-danger, #a54438);
		}
		.queue-count {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.75rem;
			font-weight: 450;
		}
		.queue {
			display: grid;
			gap: 0.3rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.queue-row {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: 0.3rem;
			min-inline-size: 0;
			/* This keyed wrapper is the only owner of the reorder transform. */
			animation-duration: var(--knead-duration-normal, 200ms);
			animation-timing-function: var(--knead-ease, ease);
		}
		.queue-entry {
			box-sizing: border-box;
			display: grid;
			grid-template-columns: 1.3rem 2.5rem minmax(0, 1fr) auto;
			align-items: center;
			gap: 0.7rem;
			inline-size: 100%;
			min-inline-size: 0;
			min-block-size: max(var(--knead-control-size, 2.75rem), 3.7rem);
			padding: 0.6rem;
			border: 1px solid transparent;
			border-radius: var(--knead-radius-md, 0.85rem);
			background: transparent;
			color: inherit;
			font: inherit;
			text-align: start;
			cursor: pointer;
			touch-action: manipulation;
			/* Theme colors switch together so readable contrast survives a mode change. */
		}
		.queue-entry[data-selected='true'] {
			border-color: var(--knead-border, #d9d4cb);
			background: var(--knead-surface-raised, #fffefa);
		}
		.queue-entry[data-current='true'] {
			box-shadow: inset 3px 0 0 var(--knead-accent, #745845);
		}
		.queue-entry[data-pending='true'] {
			border-style: dashed;
			border-color: var(--knead-accent, #745845);
		}
		.queue-entry:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 2px;
		}
		.queue-actions {
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: 0.2rem;
		}
		.queue-move {
			box-sizing: border-box;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			gap: 0.35rem;
			min-inline-size: var(--knead-control-size, 2.75rem);
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: 0.4rem;
			border: 1px solid var(--knead-border, #d9d4cb);
			border-radius: var(--knead-radius-sm, 0.5rem);
			background: var(--knead-surface-raised, #fffefa);
			color: var(--knead-text, #292825);
			font: inherit;
			font-size: 0.72rem;
			line-height: 1.4;
			cursor: pointer;
			touch-action: manipulation;
		}
		.queue-move[aria-disabled='true'] {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			background: transparent;
			border-style: dashed;
			cursor: default;
		}
		.queue-move:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 2px;
		}
		.move-up-icon {
			display: flex;
			transform: rotate(180deg);
		}
		.move-label {
			display: none;
		}
		.queue-position {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.queue-number {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.68rem;
			font-variant-numeric: tabular-nums;
		}
		.queue-cover {
			inline-size: 2.5rem;
			block-size: 2.5rem;
			border-radius: var(--knead-radius-sm, 0.5rem);
			background:
				radial-gradient(ellipse at 15% 25%, #ffffff7a, transparent 60%),
				linear-gradient(145deg, var(--art-from), var(--art-to));
		}
		.queue-copy {
			display: flex;
			flex-direction: column;
			gap: 0.2rem;
			min-inline-size: 0;
		}
		.queue-title {
			font-size: 0.82rem;
			line-height: 1.35;
			font-weight: 600;
			overflow-wrap: anywhere;
		}
		.queue-artist {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
			line-height: 1.35;
			overflow-wrap: anywhere;
		}
		.queue-end {
			display: flex;
			flex-direction: column;
			align-items: flex-end;
			gap: 0.25rem;
			padding-inline-start: 0.2rem;
		}
		.queue-duration {
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.72rem;
			font-variant-numeric: tabular-nums;
		}
		.row-indicator {
			color: var(--knead-accent, #745845);
			font-size: 0.6rem;
			line-height: 1.2;
			font-weight: 650;
		}
		.empty {
			margin: 0;
			padding: 0.5rem 0 1rem;
			color: var(--knead-text-secondary, var(--knead-text-muted, #6f6a61));
			font-size: 0.85rem;
			line-height: 1.6;
		}
		@media (hover: hover) {
			.queue-entry:hover {
				background: var(--knead-surface-muted, #eeebe4);
			}
			.queue-move:hover:not([aria-disabled='true']) {
				background: var(--knead-surface-muted, #eeebe4);
			}
		}
		@container knead-player (max-width: 30rem) {
			.identity {
				grid-template-columns: min(4rem, 64px) minmax(0, 1fr);
				gap: min(0.75rem, 12px);
			}
			.identity[data-expanded='true'] {
				grid-template-columns: min(5.25rem, 84px) minmax(0, 1fr);
			}
			.queue-row {
				grid-template-columns: minmax(0, 1fr);
				gap: 0;
			}
			.queue-actions {
				justify-content: flex-end;
				padding: 0 min(0.5rem, 8px) 0.45rem;
				gap: 0.4rem;
			}
			.queue-move {
				padding-inline: 0.6rem;
			}
			.move-label {
				display: inline;
			}
			.queue-entry {
				grid-template-columns: min(2rem, 36px) minmax(0, 1fr);
				column-gap: min(0.5rem, 8px);
				row-gap: 0.25rem;
				padding: min(0.5rem, 8px);
			}
			.queue-number {
				display: none;
			}
			.queue-cover {
				grid-column: 1;
				grid-row: 1 / span 2;
				align-self: start;
				inline-size: min(2rem, 36px);
				block-size: min(2rem, 36px);
			}
			.queue-copy,
			.queue-end {
				grid-column: 2;
			}
			.queue-end {
				flex-direction: row;
				align-items: center;
				flex-wrap: wrap;
				gap: 0.5rem;
				padding-inline-start: 0;
			}
		}
		@container knead-player (max-width: 18rem) {
			.identity,
			.identity[data-expanded='true'] {
				grid-template-columns: minmax(0, 1fr);
			}
			.artwork-toggle {
				inline-size: min(4rem, 64px);
			}
			.identity[data-expanded='true'] .artwork-toggle {
				inline-size: min(5.25rem, 84px);
			}
			.queue-entry {
				grid-template-columns: minmax(0, 1fr);
			}
			/* The decorative thumbnail yields its column to track identity. */
			.queue-cover {
				display: none;
			}
			.queue-copy,
			.queue-end {
				grid-column: 1;
			}
		}
		@media (prefers-reduced-motion: reduce) {
			.identity,
			.artwork-details,
			.queue-entry {
				transition: none;
			}
		}
		@media (forced-colors: active) {
			.queue-move[aria-disabled='true'] {
				color: GrayText;
				border-color: GrayText;
			}
			.queue-entry[data-selected='true'] {
				border-color: Highlight;
			}
			.queue-entry[data-current='true'] {
				border-inline-start: 3px solid Highlight;
			}
			.row-indicator {
				color: LinkText;
			}
			.error {
				border-color: CanvasText;
			}
		}
	}
</style>
