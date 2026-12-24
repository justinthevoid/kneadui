<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface HomeLeadItem {
		/** Stable and unique, so a card keeps its element and focus through a refresh. */
		readonly id: string;
	}
</script>

<script lang="ts" generics="Item extends HomeLeadItem">
	import { tick, untrack } from 'svelte';
	import { leadColumn, leadFit } from '../internal/home-lead.js';
	import Button from './Button.svelte';
	import Skeleton from './Skeleton.svelte';

	interface Props {
		/** The column's heading, such as "Needs you". Its count follows it. */
		title: string;
		/** The cards, most pressing first. The last ones fold when the column is too short. */
		items: readonly Item[];
		/** One card. It draws its own surface, and may hold buttons. */
		item: Snippet<[item: Item]>;
		/** What an empty lead says. */
		empty?: string;
		/** The one line that stands for the cards while the phone's board is edited: "1 needs you now". */
		summary?: string;
		/** Pass the state `Home` gives its `lead`. */
		folded?: boolean;
		/** The app's data isn't here yet: the heading over still placeholders. */
		loading?: boolean;
		/** Opens every item, from "+ N more". Without it, nothing folds. */
		onmore?: () => void;
		/**
		 * Beside the heading: one quiet action, such as a `Button` that opens a second list. It takes
		 * no height from the cards, and is hidden while the lead is `folded` or `loading`.
		 */
		action?: Snippet;
		/**
		 * In one column, where the page scrolls: whether this card always shows. The rest fold into
		 * "+ N more". Without `pinned` or `atLeast`, one column shows every card.
		 */
		pinned?: (item: Item) => boolean;
		/** In one column: the fewest cards to show, filled up most pressing first. */
		atLeast?: number;
		/** Heading level. Default 2, under the home's title. */
		headingLevel?: 2 | 3 | 4;
	}

	let {
		title,
		items,
		item,
		empty = 'All clear',
		summary,
		folded = false,
		loading = false,
		onmore,
		action,
		pinned,
		atLeast,
		headingLevel = 2
	}: Props = $props();

	const uid = $props.id();
	const line = $derived(items.length ? summary : empty);
	let root = $state<HTMLElement>();
	let head = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	let moreButton = $state<HTMLElement | null>(null);
	let fits = $state(Infinity);
	/** No height to fit into: the home is one column, and the page scrolls. */
	let scrolls = $state(false);
	const column = $derived(
		onmore && scrolls && (pinned || atLeast !== undefined)
			? leadColumn(
					items.map((entry) => pinned?.(entry) ?? false),
					atLeast
				)
			: undefined
	);
	const shows = (index: number) => (column ? column.has(index) : !onmore || index < fits);
	const more = $derived(items.filter((_, index) => !shows(index)).length);

	/** The height the board gave the lead, or no limit where the page scrolls. */
	function room() {
		const region = root?.closest<HTMLElement>('[data-board-lead]');
		return region?.style.blockSize ? region.clientHeight : Infinity;
	}
	/** How tall "+ N more" will be, before it is there to measure. */
	function buttonHeight() {
		const page = document.documentElement;
		const size = getComputedStyle(root!).getPropertyValue('--knead-control-size').trim();
		const rem = size.endsWith('rem') ? parseFloat(getComputedStyle(page).fontSize) || 16 : 1;
		return parseFloat(size) * rem || 44;
	}
	function measure() {
		if (!root || !head || !list) return;
		const cards = [...list.children] as HTMLElement[];
		const gap = parseFloat(getComputedStyle(root).rowGap) || 0;
		const height = room();
		const next = leadFit(
			cards.map((card) => card.offsetHeight),
			height - head.offsetHeight - gap,
			gap,
			moreButton?.offsetHeight ?? buttonHeight()
		);
		scrolls = height === Infinity;
		if (next !== Math.min(fits, cards.length)) fits = next;
		// A card that folds with the keyboard in it hands over to the button it folded into.
		const held = cards.find((card) => card.contains(document.activeElement));
		if (held)
			void tick().then(() => {
				if (held.classList.contains('hidden')) moreButton?.focus({ preventScroll: true });
			});
	}

	// The column, its heading and every card, folded ones too: they keep their size while hidden.
	$effect(() => {
		void items;
		if (!root || !head || !list || loading || folded) return;
		const region = root.closest('[data-board-lead]') ?? root;
		const sizes = new ResizeObserver(measure);
		for (const element of [region, head, ...list.children]) sizes.observe(element);
		untrack(measure);
		return () => sizes.disconnect();
	});
</script>

<section
	bind:this={root}
	class="home-lead"
	class:folded
	data-knead="home-lead"
	aria-labelledby="{uid}-title"
	aria-busy={loading || undefined}
>
	<div class="head" bind:this={head}>
		<svelte:element this={`h${headingLevel}`} id="{uid}-title" class="title"
			>{title}{#if items.length && !loading}&nbsp;<span class="count">{items.length}</span
				>{/if}</svelte:element
		>
		{#if action && !folded && !loading}
			<div class="action" data-part="lead-action">{@render action()}</div>
		{/if}
	</div>
	{#if loading}
		<Skeleton variant="block" height="8rem" />
		<Skeleton variant="block" height="5rem" />
	{:else if folded || !items.length}
		{#if line}<p class="line" data-part="line">{line}</p>{/if}
	{:else}
		<ul class="cards" data-part="cards" bind:this={list}>
			{#each items as entry, index (entry.id)}
				<li class="card" class:hidden={!shows(index)} data-item={entry.id}>
					{@render item(entry)}
				</li>
			{/each}
		</ul>
		{#if more > 0}
			<div class="more">
				<Button bind:ref={moreButton} variant="quiet" onclick={onmore}>+ {more} more</Button>
			</div>
		{/if}
	{/if}
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.home-lead {
			display: flex;
			flex-direction: column;
			gap: 12px;
			min-inline-size: 0;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
			overflow-wrap: anywhere;
		}
		.head {
			display: flex;
			align-items: center;
			gap: 12px;
		}
		.title {
			flex: 1;
			min-inline-size: 0;
			margin: 0;
			font-size: var(--knead-type-section-size, 1.35rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		.count {
			color: var(--knead-text-secondary, inherit);
			font-weight: 450;
			font-variant-numeric: tabular-nums;
		}
		/* As tall as nothing: a full-size target hangs over the gaps above and below the heading. */
		.action {
			display: flex;
			flex: none;
			align-items: center;
			justify-content: flex-end;
			block-size: 0;
			max-inline-size: 70%;
			/* Its words, not its padding, end at the cards' edge. */
			margin-inline-end: -8px;
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-meta-size, 0.875rem);
		}
		/* Clear of edit mode's "Stays first", on the same corner. */
		:global([data-board][data-editing]) .action {
			margin-inline-end: 8rem;
		}
		/* Quiet buttons show no edge, so they sit closer and an item's actions keep to one row. */
		:is(.card, .action)
			:global(
				.knead-button:is([data-variant='quiet'], [data-variant='ghost']):not(
						[data-icon-only='true']
					)
					> [data-knead='press-visual']
			) {
			padding-inline: 8px;
		}
		.action :global(.knead-button[data-knead='button']:not(:hover)) {
			color: inherit;
		}
		.cards {
			position: relative;
			display: flex;
			flex-direction: column;
			gap: 12px;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.card {
			--knead-space-card-pad-block: 18px;
			--knead-space-card-pad-inline: 22px;
			min-inline-size: 0;
		}
		/* An untinted header has no band to pad, so its words sit close to the card's. */
		.card > :global([data-knead='card']:not([data-tint='header']) > [data-part='header']) {
			margin-block-end: -12px;
			padding-block-end: 0;
		}
		/* Out of the way, the reading order and the Tab order, but still as tall as it would be. */
		.hidden {
			position: absolute;
			inset-block-start: 0;
			inset-inline: 0;
			visibility: hidden;
			pointer-events: none;
		}
		.more {
			display: flex;
		}
		.line {
			margin: 0;
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.5);
		}
		.folded {
			gap: 2px;
			padding: var(--knead-space-widget-pad-compact-block, 1rem)
				var(--knead-space-widget-pad-compact-inline, 1rem);
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			background-color: var(--knead-surface-resting, Canvas);
			background-image: var(--knead-sheen-resting, none);
			box-shadow: var(--knead-elevation-resting, none);
		}
	}
</style>
