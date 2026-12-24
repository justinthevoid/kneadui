<script lang="ts" module>
	import type { Snippet } from 'svelte';

	/** A quarter, half or all of the row. In a narrow container a quarter is half a row. */
	export type DashboardSpan = 'quarter' | 'half' | 'full';

	/** What a tile opens when there is more to show. */
	export interface DashboardTileDetail {
		/** Names the button that opens the detail, and is the detail's heading: "Revenue by day". */
		readonly label: string;
		/** The detail. It is rendered only while open, and a data change never closes it. */
		readonly content: Snippet;
		/**
		 * Default `drawer`: at the side, or at the bottom of a phone. `popover` is for a few lines
		 * beside the button, and is still the bottom drawer on a phone. Where the host forbids
		 * floating panels, both open in place under the tile's row.
		 */
		readonly panel?: 'drawer' | 'popover';
	}

	export interface DashboardTile {
		/** Stable and unique. The tile keeps its element, focus and state while its id stays. */
		readonly id: string;
		/** Default `quarter`, for one number. Tables and lists want `half` or `full`. */
		readonly span?: DashboardSpan;
		/** One part that draws its own surface: a `TrendCard` for a number, a `Card` around a `Table`. */
		readonly content: Snippet;
		/**
		 * Puts a button in the tile's top end corner that opens this. `TrendCard` and `Card` leave
		 * room for it there; any other content has to.
		 */
		readonly detail?: DashboardTileDetail;
	}

	export interface DashboardProps {
		/** The tiles, in reading order. Data never reorders them, though a row is as tall as its content needs. */
		tiles: readonly DashboardTile[];
		/** The screen's heading and anything beside it. */
		header?: Snippet;
		/**
		 * The least height the template takes. `host` (default) fills the host's container above its
		 * bottom inset, for a dashboard that is the whole screen. `content` is only as tall as the
		 * tiles, for one inside a longer page. A number is CSS pixels, for one under other content.
		 */
		height?: 'host' | 'content' | number;
		/** Turn off when the surrounding shell already reserves the host's bottom inset. */
		reserveBottomInset?: boolean;
		/** The id of the tile whose detail is open, or `null`. Bindable. */
		openTile?: string | null;
		/** Fires with the new `openTile` on every change the template makes, not on the app's own. */
		onOpenTileChange?: (id: string | null) => void;
		/** The close button's name in an open detail. */
		closeLabel?: string;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import { useKneadHost } from '../host/context.svelte.js';
	import { createFocusReturn } from '../internal/return-focus.js';
	import Button from './Button.svelte';
	import Drawer from './Drawer.svelte';
	import Popover from './Popover.svelte';

	let {
		tiles,
		header,
		height = 'host',
		reserveBottomInset = true,
		openTile = $bindable(null),
		onOpenTileChange,
		closeLabel = 'Close'
	}: DashboardProps = $props();

	const uid = $props.id();
	// Only one detail is open at a time, so one id does.
	const detailId = `${uid}-detail`;
	const host = useKneadHost();
	const inset = $derived(reserveBottomInset ? host.bottomInset : 0);
	// The host's container, less what a surrounding shell reserves. Undefined on the server, and in an
	// inline card with no height given, which is as tall as its tiles.
	const least = $derived(
		typeof height === 'number'
			? height
			: height === 'host' && host.height
				? host.height.px - (reserveBottomInset ? 0 : host.bottomInset)
				: undefined
	);

	// A drawer docks to the frame, so the host's width picks its edge (AD-6), at the width where
	// Drawer itself turns into a full-width sheet.
	const phone = $derived((host.width?.px ?? Infinity) < 640);
	const floating = $derived(host.can('floatingPanels'));
	// The open tile, once it is here and has a detail: an app may name one before its data arrives.
	const shown = $derived(tiles.find((tile) => tile.id === openTile && tile.detail)?.id);
	const wanted = (tile: DashboardTile) =>
		!phone && tile.detail?.panel === 'popover' ? 'popover' : 'drawer';
	// Fixed at each opening, so turning a phone doesn't rebuild the detail in the other panel.
	const openedIn = $derived.by(() => {
		const id = shown;
		return untrack(() => {
			const tile = tiles.find((tile) => tile.id === id);
			return tile && wanted(tile);
		});
	});
	// Only Drawer opens in place under the row; Popover's own fallback would grow the tile.
	const panelOf = (tile: DashboardTile) =>
		!floating ? 'drawer' : (tile.id === shown && openedIn) || wanted(tile);

	let root: HTMLElement | undefined = $state();
	const openers = new Map<string, HTMLElement>();
	let last: string | undefined;

	function change(next: string | null) {
		if (next === openTile) return;
		openTile = next;
		onOpenTileChange?.(next);
	}
	function setOpen(id: string, open: boolean) {
		if (open) change(id);
		// A tile that is already replaced by another has nothing left to close.
		else if (openTile === id) change(null);
	}
	const keepOpener = (id: string) => (element: HTMLElement) => {
		openers.set(id, element);
		return () => {
			if (openers.get(id) === element) openers.delete(id);
		};
	};

	const focus = createFocusReturn({
		root: () => root,
		isOpen: () => shown !== undefined,
		opener: (id) => openers.get(id)?.querySelector('button'),
		isOpener: (element) => [...openers.values()].some((opener) => opener.contains(element))
	});

	$effect(() => {
		const id = shown;
		untrack(() => {
			const previous = last;
			last = id;
			if (id !== undefined) {
				focus.opened();
				if (!floating) void tick().then(revealInline);
			} else if (previous !== undefined) {
				// Its tile went, or lost its detail, while it was open.
				if (openTile === previous) change(null);
			}
		});
	});

	/** The row the detail opened under may be the last one on screen. */
	function revealInline() {
		root?.querySelector('[data-part="detail"][data-inline]')?.scrollIntoView({ block: 'nearest' });
	}
</script>

<div
	bind:this={root}
	class="dashboard"
	data-knead="dashboard"
	style:min-block-size={least === undefined ? undefined : `${least}px`}
	style:--dashboard-inset={`${inset}px`}
>
	<div class="page">
		{#if header}<div class="header" data-part="header">{@render header()}</div>{/if}
		<div class="tiles" data-part="tiles">
			{#each tiles as tile (tile.id)}
				{@const detail = tile.detail}
				{@const open = tile.id === shown}
				{@const panel = panelOf(tile)}
				<div
					class="tile"
					data-part="tile"
					data-tile={tile.id}
					data-span={tile.span ?? 'quarter'}
					data-has-detail={detail ? '' : undefined}
				>
					{@render tile.content()}
					{#if detail}
						<div class="opener" data-part="opener" {@attach keepOpener(tile.id)}>
							{#if panel === 'popover'}
								<Popover
									bind:open={() => open, (next) => setOpen(tile.id, next)}
									label={detail.label}
									title={detail.label}
									icon={Maximize2}
									iconOnly
									variant="ghost"
									size="sm"
									align="end"
									{closeLabel}
								>
									<div class="body" {@attach focus.onGone(tile.id)}>{@render detail.content()}</div>
								</Popover>
							{:else}
								<Button
									label={detail.label}
									icon={Maximize2}
									iconOnly
									variant="ghost"
									size="sm"
									aria-haspopup={floating ? 'dialog' : undefined}
									aria-expanded={open}
									aria-controls={open && !floating ? detailId : undefined}
									onclick={() => setOpen(tile.id, !open)}
								/>
							{/if}
						</div>
					{/if}
				</div>
				{#if detail && panel === 'drawer'}
					<!-- A cell of the grid only while the drawer is open in place. -->
					<div
						class="detail"
						id={open && !floating ? detailId : undefined}
						data-part="detail"
						data-inline={open && !floating ? '' : undefined}
					>
						<Drawer
							bind:open={() => open, (next) => setOpen(tile.id, next)}
							title={detail.label}
							side={phone ? 'bottom' : 'right'}
							size="lg"
							{closeLabel}
						>
							<div class="body" {@attach focus.onGone(tile.id)}>{@render detail.content()}</div>
						</Drawer>
					</div>
				{/if}
			{/each}
		</div>
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/*
	 * The widget board's grid, in CSS: its gaps, its 960px and 1360px steps and its 168px least row
	 * (boardDefaults in internal/widget-board-host.ts). The steps read this container, never the
	 * window, and are in rem so that larger text counts as a smaller container, as on the board.
	 * There is no fitting: tiles keep their spans, and a page with too much on it scrolls.
	 */
	@layer knead.parts {
		.dashboard {
			container: knead-dashboard / inline-size;
			display: grid;
			box-sizing: border-box;
			min-inline-size: 0;
			inline-size: 100%;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
			overflow-wrap: anywhere;
		}
		/* Takes focus only when the tile that had it is gone. */
		.dashboard:focus {
			outline: none;
		}
		.page {
			display: flex;
			flex-direction: column;
			gap: var(--knead-board-row-gap, 20px);
			box-sizing: border-box;
			min-inline-size: 0;
			padding: var(--knead-dashboard-pad-block, 20px) var(--knead-dashboard-pad-inline, 16px)
				calc(var(--knead-dashboard-pad-block, 20px) + var(--dashboard-inset, 0px));
		}
		.header,
		.tiles,
		.tile {
			min-inline-size: 0;
		}
		/* The tiles share whatever height the header leaves. */
		.tiles {
			flex: 1 0 auto;
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--knead-space-stack-gap, 14px);
		}
		/*
		 * Stretches the one part inside, so the cards of a row end together, and gives both kinds
		 * of card the board's tile padding, so their words line up.
		 */
		.tile {
			--knead-trend-tile-padding: var(--knead-dashboard-tile-pad, 16px);
			--knead-space-card-pad-block: var(--knead-dashboard-tile-pad, 16px);
			--knead-space-card-pad-inline: var(--knead-dashboard-tile-pad, 16px);
			position: relative;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}
		[data-span='half'],
		[data-span='full'] {
			grid-column: 1 / -1;
		}
		/*
		 * The button's icon sits on the tile's first line, against its padding. Its 44px target
		 * reaches into the padding, and the first line of a TrendCard or Card ends before it.
		 */
		.opener {
			position: absolute;
			/* Half the first line, less half the target: a TrendCard's label, or a Card's title. */
			inset-block-start: calc(
				var(--knead-space-card-pad-block) + var(--dashboard-first-line, 1.35rem) / 2 - 22px
			);
			/* The 16px icon's edge is 14px inside the target's. */
			inset-inline-end: calc(var(--knead-space-card-pad-inline) - 14px);
			display: flex;
		}
		.tile:has(> :global([data-knead='card'])) {
			--dashboard-first-line: calc(
				var(--knead-type-title-size, 1.05rem) * var(--knead-type-title-leading, 1.3)
			);
		}
		.tile[data-has-detail] > :global([data-knead='trend-card'] [data-part='head']) {
			padding-inline-end: 1.75rem;
		}
		.tile[data-has-detail] > :global([data-knead='card'] > [data-part='header']) {
			padding-inline-end: calc(var(--knead-space-card-pad-inline) + 1.75rem);
		}
		.body > :global(:first-child) {
			margin-block-start: 0;
		}
		.body > :global(:last-child) {
			margin-block-end: 0;
		}
		.detail {
			display: contents;
		}
		/* In place, the detail takes the whole row under its tile's; later tiles fill that row. */
		.detail[data-inline] {
			grid-column: 1 / -1;
			display: block;
			min-inline-size: 0;
			scroll-margin-block: 20px calc(20px + var(--dashboard-inset, 0px));
		}
		.tiles:has(> .detail[data-inline]) {
			grid-auto-flow: row dense;
		}
		.detail > :global(* > [data-knead='drawer'][data-placement='inline']) {
			max-inline-size: none;
			/* The focus ring follows the panel's corners. */
			border-radius: var(--knead-radius-container, 1rem);
		}
		/* Too narrow for two numbers side by side, or text too large for it. */
		@container knead-dashboard (inline-size < 22rem) {
			.tiles {
				grid-template-columns: minmax(0, 1fr);
			}
		}
		@container knead-dashboard (inline-size >= 60rem) {
			.page {
				padding: var(--knead-dashboard-pad-block, 28px) var(--knead-dashboard-pad-inline, 32px)
					calc(var(--knead-dashboard-pad-block, 20px) + var(--dashboard-inset, 0px));
			}
			.tiles {
				grid-template-columns: repeat(4, minmax(0, 1fr));
				grid-auto-rows: minmax(168px, auto);
				gap: var(--knead-board-row-gap, 20px) var(--knead-board-column-gap, 24px);
			}
			.tile {
				--knead-trend-tile-padding: var(--knead-dashboard-tile-pad, 20px 24px);
				--knead-space-card-pad-block: var(--knead-dashboard-tile-pad, 20px);
				--knead-space-card-pad-inline: var(--knead-dashboard-tile-pad, 24px);
			}
			[data-span='half'] {
				grid-column: span 2;
			}
		}
		@container knead-dashboard (inline-size >= 85rem) {
			.page {
				padding-inline: var(--knead-dashboard-pad-inline, 48px);
			}
		}
	}
</style>
