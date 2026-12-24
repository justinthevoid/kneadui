<script module lang="ts">
	import type { KneadTrendLayout, Outcome } from '../types.js';
	export interface TrendCardProps {
		/** What the number is, for example "Active subscriptions". Names the card for screen readers. */
		label: string;
		/** The number as people read it, already in words: "1,284", "41.8 million", "4.7 of 5". */
		value?: string;
		/** Numeric adapter snapshot; takes precedence over a legacy formatted value. */
		outcome?: Outcome<number>;
		/** Native host-locale formatting for numeric outcomes only. */
		format?: Intl.NumberFormatOptions;
		prefix?: string;
		suffix?: string;
		/** How it moved, in words: "Up 12 from last week". Never coloured. */
		change?: string;
		/** An optional quiet line, such as "18 new ratings" or "Last updated 7:30 AM". */
		extra?: string;
		/** Confirmed history for the sparkline, oldest first. Never include a proposal. */
		points?: readonly number[];
		/** What the sparkline covers, read by screen readers: "Last 7 days". */
		pointsLabel?: string;
		/** `row`: one slim line across; `tile`: a block with the sparkline along the bottom. */
		layout?: KneadTrendLayout;
		/** The number is the last good one from a feed that stopped: dimmed, dashed, and labelled. */
		stale?: boolean;
		/** The words that say it is out of date. */
		staleLabel?: string;
		/** Shown where the number would be when there is none yet (no change line, no sparkline). */
		empty?: string;
	}
</script>

<script lang="ts">
	import Sparkline from './Sparkline.svelte';
	import Number from './Number.svelte';

	let {
		label,
		value,
		outcome,
		format,
		prefix,
		suffix,
		change,
		extra,
		points = [],
		pointsLabel = 'Recent history',
		layout = 'row',
		stale = false,
		staleLabel = 'Out of date',
		empty = 'Nothing here yet.'
	}: TrendCardProps = $props();

	const uid = $props.id();
	let observation = $derived(outcome?.status === 'confirmed' ? outcome.value : outcome?.previous);
	let observed = $derived(
		outcome === undefined
			? value !== undefined
			: typeof observation === 'number' && globalThis.Number.isFinite(observation)
	);
	// Explicit pending/failed outcomes are informative even without a confirmed observation.
	let missing = $derived(outcome === undefined && value === undefined);
	let outOfDate = $derived(stale && observed);
	let look = $derived(missing ? 'empty' : outOfDate ? 'stale' : 'normal');

	// A temporary absence may unmount the SVG to preserve the empty-card contract.
	// Remember its first valid presentation at the card level, so restoring the
	// same history never replays arrival. The current entrance stays enabled until
	// the history disappears; Sparkline owns interruption while it is mounted.
	let presentingHistory = $derived(
		observed && points.some((point) => globalThis.Number.isFinite(point))
	);
	let presentedHistory = false;
	let historyConsumed = $state(false);
	$effect(() => {
		if (presentingHistory) presentedHistory = true;
		else if (presentedHistory) historyConsumed = true;
	});
</script>

<div
	class="knead-trend"
	data-knead="trend-card"
	data-layout={layout}
	data-state={look}
	data-outcome={outcome?.status}
	role="group"
	aria-labelledby={`${uid}-label`}
>
	<div class="grid">
		<div class="head" data-part="head">
			<span class="label" id={`${uid}-label`}>{label}</span>
			{#if outOfDate}<span class="stale-tag" data-part="stale">{staleLabel}</span>{/if}
		</div>
		{#if missing}
			<p class="empty" data-part="empty">{empty}</p>
		{:else}
			{#if outcome}
				<div class="value numeric">
					<Number {outcome} {label} {format} {prefix} {suffix} size="inherit" />
				</div>
			{:else}
				<p class="value" data-part="value">{value}</p>
			{/if}
			{#if observed && change}<p class="change" data-part="change">{change}</p>{/if}
			{#if extra}<p class="extra" data-part="extra">{extra}</p>{/if}
			{#if observed && points.length > 0}
				<div class="spark" data-part="spark">
					<Sparkline
						{points}
						label={pointsLabel}
						dashed={outOfDate}
						animated={!historyConsumed &&
							!outOfDate &&
							(!outcome || outcome.status === 'confirmed')}
					/>
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-trend {
			container-type: inline-size;
			box-sizing: border-box;
			min-inline-size: 0;
			/* Normal and empty have no rail: the start edge is the same 1px border as the other sides. */
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-md, 1rem);
			/* A resting surface, with the light falling across it. */
			background-color: var(--knead-elevation-flat-surface, var(--knead-surface, #fcfaf6));
			background-image: var(--knead-sheen-resting, none);
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
		}
		/* Out of date keeps its dashed rail, so staleness never rests on colour alone. */
		.knead-trend[data-state='stale'] {
			border-inline-start: var(--knead-trend-edge-width, 0.3125rem) dashed
				var(--knead-tone-stale-edge, #8f877d);
		}
		p {
			margin: 0;
		}
		.grid {
			box-sizing: border-box;
			display: grid;
			min-inline-size: 0;
		}

		/* Row: label (and its extra line), number, change and sparkline across one line. */
		[data-layout='row'] .grid {
			grid-template-columns: var(
				--knead-trend-row-columns,
				minmax(0, 3fr) minmax(0, 2fr) minmax(0, 3fr) minmax(0, 2fr)
			);
			grid-template-areas:
				'head value change spark'
				'extra value change spark';
			grid-template-rows: auto auto;
			align-content: center;
			align-items: center;
			column-gap: var(--knead-trend-row-gap, var(--knead-space-4, 1rem));
			min-block-size: var(--knead-trend-row-height, 3.25rem);
			padding: var(--knead-trend-row-padding, 0.375rem 1.5rem 0.375rem 1.25rem);
		}
		/* Without an extra line the label sits in the middle of the row, beside the number. */
		[data-layout='row'] .grid:not(:has(> .extra)) {
			grid-template-areas: 'head value change spark';
			grid-template-rows: auto;
		}
		[data-layout='row'] .grid:has(> .extra) .head {
			align-self: end;
		}
		[data-layout='row'] .extra {
			align-self: start;
		}
		[data-layout='row'] .empty {
			grid-column: 2 / -1;
			grid-row: 1 / -1;
		}
		/* A narrow row stacks its words on the left and keeps the sparkline on the right. */
		@container (max-width: 34rem) {
			[data-layout='row'] .grid {
				grid-template-columns: minmax(0, 1fr) var(--knead-trend-narrow-spark, 6rem);
				grid-template-areas:
					'head spark'
					'extra spark'
					'value spark'
					'change spark';
				grid-template-rows: auto;
				column-gap: var(--knead-space-3, 0.75rem);
				padding: var(--knead-trend-narrow-padding, 0.75rem 0.875rem);
			}
			[data-layout='row'] .grid:not(:has(> .extra)) {
				grid-template-areas:
					'head spark'
					'value spark'
					'change spark';
			}
			[data-layout='row'] .head {
				grid-area: head;
				align-self: auto;
			}
			[data-layout='row'] .extra {
				grid-area: extra;
			}
			[data-layout='row'] .value {
				grid-area: value;
			}
			[data-layout='row'] .change {
				grid-area: change;
			}
			[data-layout='row'] .spark {
				grid-area: spark;
				align-self: center;
			}
			[data-layout='row'] .empty {
				grid-area: value;
				grid-column: 1 / -1;
			}
		}

		/* Tile: label, number, change, extra line, then the sparkline along the bottom. */
		[data-layout='tile'] {
			display: flex;
		}
		[data-layout='tile'] .grid {
			flex: 1;
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto auto auto auto 1fr;
			grid-template-areas: 'head' 'value' 'change' 'extra' 'spark';
			padding: var(--knead-trend-tile-padding, 1rem 1.375rem 1.125rem 1.25rem);
		}
		[data-layout='tile'] .head {
			justify-content: space-between;
		}
		[data-layout='tile'] .spark {
			align-self: end;
			padding-block-start: var(--knead-space-2, 0.5rem);
		}

		.head {
			grid-area: head;
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--knead-space-1, 0.25rem) var(--knead-space-3, 0.75rem);
			min-inline-size: 0;
		}
		.label {
			min-inline-size: 0;
			color: var(
				--knead-trend-label,
				var(--knead-text-secondary, var(--knead-text-muted, #696158))
			);
			font-size: var(--knead-trend-label-size, 1rem);
			font-weight: 600;
			line-height: 1.35;
			overflow-wrap: anywhere;
		}
		.value {
			grid-area: value;
			min-inline-size: 0;
			color: var(--knead-text, #292620);
			font-family: var(--knead-trend-number-font, inherit);
			font-size: var(--knead-trend-value-size, 1.75rem);
			font-weight: 400;
			font-variant-numeric: tabular-nums;
			line-height: 1.2;
			white-space: nowrap;
		}
		.numeric {
			white-space: normal;
			overflow-wrap: anywhere;
		}
		.numeric :global([data-knead='number']) {
			color: inherit;
		}
		.change {
			grid-area: change;
			min-inline-size: 0;
			color: var(
				--knead-trend-label,
				var(--knead-text-secondary, var(--knead-text-muted, #696158))
			);
			font-size: var(--knead-trend-change-size, 1rem);
			line-height: 1.4;
		}
		.extra {
			grid-area: extra;
			min-inline-size: 0;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			font-size: var(--knead-trend-extra-size, 0.875rem);
			line-height: 1.35;
		}
		.spark {
			grid-area: spark;
			min-inline-size: 0;
		}
		.empty {
			grid-area: value;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			font-size: var(--knead-trend-change-size, 1rem);
			line-height: 1.4;
		}
		/* Out of date: the label, number and change step down to the stale ink, never by opacity. */
		[data-state='stale'] .label,
		[data-state='stale'] .value,
		[data-state='stale'] .change {
			color: var(--knead-tone-stale-text, #5c564e);
		}
		.stale-tag {
			flex: none;
			padding: 0.0625rem 0.625rem;
			border: 1px dashed var(--knead-trend-stale-tag-border, var(--knead-tone-stale-edge, #8f877d));
			border-radius: var(--knead-radius-pill, 999px);
			color: var(--knead-tone-stale-text, #5c564e);
			font-size: var(--knead-trend-tag-size, 0.8rem);
			font-weight: 650;
			line-height: 1.5;
			white-space: nowrap;
		}

		@media (forced-colors: active) {
			.knead-trend[data-state='stale'] {
				border-inline-start-color: CanvasText;
			}
		}
	}
</style>
