<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { BoardFitInput, BoardSize } from './widget-board-plan.js';
	import type { WidgetBoardPreferredSize } from './widget-board-layout.js';

	export type BoardOpenIntent =
		| { readonly kind: 'widget'; readonly id: string }
		| { readonly kind: 'overflow' | 'all'; readonly ids: readonly string[] };
	/** What edit mode adds to the drawing. The caller owns every decision in it. */
	export interface BoardEditView {
		readonly editing: boolean;
		/** Motion is restricted, so a dashed edge stands in for the jiggle. */
		readonly still: boolean;
		/** The widget that follows the pointer, and the height its slot keeps meanwhile. */
		readonly lifted?: { readonly id: string; readonly height: number };
		/** The widget the keyboard picked up. It keeps its slot and moves with it. */
		readonly held?: string;
		/** The widget sliding into its slot, drawn over its neighbours. */
		readonly landing?: string;
		/** The order the tiles keep in the document while one is moved. */
		readonly order?: readonly string[];
		/** The size last refused, and why, until the next change. */
		readonly refused?: { readonly id: string; readonly reason: string };
		/** A press on S, M or L; `shown` is the size the widget has on screen. */
		readonly onsize: (id: string, size: WidgetBoardPreferredSize, shown: BoardSize) => void;
		readonly onhide: (id: string) => void;
		/** A press on a widget itself. One from the keyboard has no `detail`. */
		readonly onpress: (id: string, event: MouseEvent) => void;
		readonly onkey: (id: string, event: KeyboardEvent) => void;
		/** Plays an edit mark's entrance. */
		readonly appear: Attachment<HTMLElement>;
	}
	export interface WidgetBoardProps {
		/** Replace the immutable fit input only at an explicit fit event. */
		fit: BoardFitInput;
		label: string;
		/** Each visible ID must have a readable, nonempty label. */
		name: (id: string) => string;
		/** Noninteractive phrasing content for the displayed size. */
		summary?: Snippet<[id: string, size: BoardSize]>;
		lead?: Snippet;
		edit?: BoardEditView;
		onopen: (intent: BoardOpenIntent) => void;
		/**
		 * The caller measures the allocation itself and sends a new fit when it changes, and a wide
		 * tile clips content that is too tall, so one long string never costs the reader the board.
		 */
		managed?: boolean;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Minus from '@lucide/svelte/icons/minus';
	import Pin from '@lucide/svelte/icons/pin';
	import Icon from '../components/Icon.svelte';
	import { nextRovingIndex } from './roving.js';
	import {
		boardGuides,
		boardSizes,
		shownName,
		sizeNames,
		type BoardGuide
	} from './widget-board-edit.js';
	import { planWidgetBoard, type BoardRectangle, type RenderedTile } from './widget-board-plan.js';

	let {
		fit,
		label,
		name,
		summary,
		lead,
		edit,
		onopen,
		managed = false
	}: WidgetBoardProps = $props();
	let plan = $derived(planWidgetBoard(fit));
	const editing = $derived(edit?.editing ?? false);
	const tiles = $derived.by(() => {
		const order = edit?.order;
		if (!order) return plan.tiles;
		const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
		return [...plan.tiles].sort((a, b) => place(a.id) - place(b.id));
	});
	const guides = $derived(editing ? boardGuides(fit, plan.tiles) : []);
	let outer: HTMLElement;
	let actualWidth = $state<number | undefined>(undefined);
	let rejected = $state.raw<BoardFitInput | null>(null);

	let status = $derived.by(() => {
		if (plan.status !== 'fit') return plan.status;
		// The wide lead's allocated tracks must correspond to a real lead.
		if (fit.form === 'wide' && Boolean(plan.lead) !== Boolean(lead)) return 'lead-mismatch';
		if (!managed && actualWidth !== undefined) {
			const minimum =
				fit.form === 'wide'
					? fit.allocation.width
					: 2 * fit.allocation.minLogicalWidth + fit.allocation.columnGap;
			if (actualWidth + 0.5 < minimum) return 'allocation-too-small';
		}
		return rejected === fit ? 'content-too-large' : 'fit';
	});

	const rectStyle = (r: BoardRectangle) =>
		'inset-inline-start:' +
		r[0] +
		'px;inset-block-start:' +
		r[1] +
		'px;inline-size:' +
		r[2] +
		'px;block-size:' +
		r[3] +
		'px';
	const tileStyle = (tile: RenderedTile) =>
		tile.rectangle
			? rectStyle(tile.rectangle)
			: 'grid-row:' +
				((tile.row ?? 1) + (lead ? 1 : 0)) +
				';grid-column:' +
				tile.column +
				' / span ' +
				tile.span;
	const guideStyle = (guide: BoardGuide) =>
		'rectangle' in guide
			? rectStyle(guide.rectangle)
			: `grid-row:${guide.row + (lead ? 1 : 0)};grid-column:${guide.column}`;
	// Nothing opens in edit mode: a tile is there to be moved.
	const pressWidget = (id: string, event: MouseEvent) => {
		if (editing) edit?.onpress(id, event);
		else onopen({ kind: 'widget', id });
	};
	const groupName = ({ id, size }: RenderedTile) =>
		`${name(id)}, ${shownName(size)}, ${plan.visible.indexOf(id) + 1} of ${plan.visible.length}`;
	const uid = $props.id();
	/** The arrow keys go along the letters without picking one, since each pick moves the board. */
	function alongSizes(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const letters = [...event.currentTarget.querySelectorAll('button')];
		const view = event.currentTarget.ownerDocument.defaultView!;
		const next = nextRovingIndex(
			event.key,
			letters.indexOf(event.target as HTMLButtonElement),
			letters.map(() => false),
			{ rtl: view.getComputedStyle(event.currentTarget).direction === 'rtl' }
		);
		if (next < 0) return;
		event.preventDefault();
		letters[next].focus();
	}
	const openGroup = (kind: 'overflow' | 'all', ids: readonly string[]) => {
		if (!editing) onopen({ kind, ids: [...ids] });
	};

	// Observe real content rather than assuming every app's summaries fit.
	// A failed content fit falls back until the caller supplies another
	// explicit fit event. No hidden duplicate controls or measurement loop.
	function guardContent(input: BoardFitInput): Attachment<HTMLElement> {
		return (node) => {
			const view = node.ownerDocument.defaultView;
			if (!view || managed) return;
			let frame: number | undefined;
			let disposed = false;
			const observed = new Set<Element>();
			const items = () => Array.from(node.querySelectorAll<HTMLElement>('[data-board-item]'));
			const check = () => {
				frame = undefined;
				if (disposed || fit !== input || !node.isConnected) return;
				for (const item of items()) {
					if (
						item.scrollWidth > item.clientWidth + 1 ||
						item.scrollHeight > item.clientHeight + 1
					) {
						rejected = input;
						break;
					}
				}
			};
			function schedule() {
				if (!disposed && frame === undefined) frame = view!.requestAnimationFrame(check);
			}
			const observer =
				typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : undefined;
			function observe() {
				const next = new Set<Element>([
					node,
					...items(),
					...node.querySelectorAll('[data-board-content]')
				]);
				for (const old of observed)
					if (!next.has(old)) {
						observer?.unobserve(old);
						observed.delete(old);
					}
				for (const current of next)
					if (!observed.has(current)) {
						observer?.observe(current);
						observed.add(current);
					}
				schedule();
			}
			const mutations = new MutationObserver(observe);
			mutations.observe(node, { childList: true, subtree: true, characterData: true });
			observe();
			return () => {
				disposed = true;
				observer?.disconnect();
				mutations.disconnect();
				if (frame !== undefined) view.cancelAnimationFrame(frame);
			};
		};
	}

	// Preserve focus across a structural fit or fallback, without taking
	// focus from another control the user selected while the update ran.
	let generation = 0;
	$effect.pre(() => {
		const next = tiles;
		const currentStatus = status;
		const sequence = ++generation;
		const focused = outer?.ownerDocument.activeElement;
		if (!(focused instanceof HTMLElement) || !outer.contains(focused)) return;
		const id = focused.closest<HTMLElement>('[data-board-tile]')?.dataset.boardTile;
		void tick().then(() => {
			if (sequence !== generation || !outer?.isConnected) return;
			const active = outer.ownerDocument.activeElement;
			if (active !== focused && active !== outer.ownerDocument.body) return;
			if (focused.isConnected && outer.contains(focused)) {
				if (active !== focused) focused.focus({ preventScroll: true });
				return;
			}
			const tiles = Array.from(outer.querySelectorAll<HTMLElement>('[data-board-tile]'));
			const target =
				tiles.find((tile) => tile.dataset.boardTile === id) ??
				outer.querySelector<HTMLElement>('[data-board-fallback],[data-board-overflow]') ??
				tiles[0];
			target?.focus({ preventScroll: true });
		});
		// These reads deliberately track only fit/status, not live snippet data.
		void next;
		void currentStatus;
	});
</script>

<section
	class="board-root"
	aria-label={label}
	data-board-status={status}
	bind:this={outer}
	bind:clientWidth={actualWidth}
>
	{#if status === 'fit'}
		<div
			class="board"
			class:editing
			class:still={edit?.still}
			data-board
			data-editing={editing || undefined}
			class:wide={fit.form === 'wide'}
			class:narrow={fit.form === 'narrow'}
			class:managed
			style:--board-width={fit.allocation.width + 'px'}
			style:--board-height={fit.form === 'wide' ? fit.allocation.height + 'px' : undefined}
			style:--board-column-gap={fit.allocation.columnGap + 'px'}
			style:--board-row-gap={fit.allocation.rowGap + 'px'}
			{@attach guardContent(fit)}
		>
			{#each guides as guide, index (index)}
				<div
					class="guide"
					data-board-guide
					aria-hidden="true"
					style={guideStyle(guide)}
					{@attach edit?.appear}
				></div>
			{/each}
			{#if lead}<div
					class="lead"
					data-board-item
					data-board-lead
					style={plan.lead ? rectStyle(plan.lead) : undefined}
				>
					<div data-board-content>{@render lead()}</div>
					{#if editing}
						<span class="tag" data-board-pinned {@attach edit?.appear}
							><Icon icon={Pin} size={14} />Stays first</span
						>
					{/if}
				</div>{/if}
			{#each tiles as tile, index (tile.id)}
				{@const lifted = edit?.lifted?.id === tile.id}
				{@const held = edit?.held === tile.id}
				{@const shrunk = editing && tile.size !== plan.layout.preferredSizes[tile.id]}
				{@const refused = edit?.refused?.id === tile.id ? edit.refused : undefined}
				<!-- The slot is the widget's place: it slides, and shows dashed while its widget is held. -->
				<div
					class="slot"
					class:landing={edit?.landing === tile.id}
					data-board-slot={tile.id}
					data-lifted={lifted || undefined}
					data-held={held || undefined}
					style={tileStyle(tile)}
					style:--board-turn={editing ? tiles.length - index : undefined}
					style:min-block-size={lifted && !tile.rectangle ? `${edit?.lifted?.height}px` : undefined}
				>
					<!-- The body jiggles, lifts and follows the pointer, and any edit control on it too. -->
					<div
						class="body"
						data-board-body
						role={editing ? 'group' : undefined}
						aria-roledescription={editing ? 'movable widget' : undefined}
						aria-label={editing ? groupName(tile) : undefined}
					>
						<button
							type="button"
							class="tile"
							data-board-item
							data-board-tile={tile.id}
							data-board-size={tile.size}
							aria-describedby={[
								held && `${uid}-held`,
								shrunk && `${uid}-shrunk-${index}`,
								refused && `${uid}-refused`
							]
								.filter(Boolean)
								.join(' ') || undefined}
							onclick={(event) => pressWidget(tile.id, event)}
							onkeydown={editing ? (event) => edit?.onkey(tile.id, event) : undefined}
						>
							<!-- Inert content names nothing, so the tile says which widget it is. -->
							{#if editing}<span class="tile-name">{name(tile.id)}</span>{/if}
							<span
								class="tile-content"
								data-board-content
								inert={editing}
								aria-hidden={editing ? 'true' : undefined}
							>
								<strong>{name(tile.id)}</strong>
								{#if summary}<span class="summary">{@render summary(tile.id, tile.size)}</span>{/if}
							</span>
						</button>
						{#if editing && edit}
							{#if held}<span id="{uid}-held" hidden>Picked up</span>{/if}
							{#if shrunk}
								<span
									class="tag shrunk"
									id="{uid}-shrunk-{index}"
									data-board-shrunk
									{@attach edit.appear}>Shrunk to fit</span
								>
							{/if}
							{#if refused}
								<span
									class="refusal"
									id="{uid}-refused"
									data-board-refused={tile.id}
									{@attach edit.appear}>{refused.reason}</span
								>
							{/if}
							<div
								class="sizes"
								role="radiogroup"
								tabindex="-1"
								aria-label="{name(tile.id)} size"
								data-board-control="sizes"
								onkeydown={alongSizes}
								{@attach edit.appear}
							>
								{#each boardSizes as size (size)}
									<button
										type="button"
										role="radio"
										aria-checked={tile.size === size}
										aria-label={sizeNames[size]}
										aria-describedby={refused ? `${uid}-refused` : undefined}
										tabindex={size === (tile.size === 'H' ? 'S' : tile.size) ? 0 : -1}
										onclick={() => edit.onsize(tile.id, size, tile.size)}
									>
										<span class="letter">{size}</span>
									</button>
								{/each}
							</div>
							<button
								type="button"
								class="hide"
								aria-label="Hide {name(tile.id)}"
								data-board-control="hide"
								onclick={() => edit.onhide(tile.id)}
								{@attach edit.appear}
							>
								<span class="disc"><Icon icon={Minus} size={16} /></span>
							</button>
						{/if}
					</div>
				</div>
			{/each}
			{#if plan.overflow}
				<button
					type="button"
					class="tile overflow"
					data-board-item
					data-board-overflow
					style={rectStyle(plan.overflow.rectangle)}
					onclick={() => openGroup('overflow', plan.overflow!.ids)}
				>
					<span data-board-content>+{plan.overflow.ids.length} more</span>
				</button>
			{/if}
		</div>
	{:else}
		<div class="fallback">
			{#if lead}<div class="fallback-lead">{@render lead()}</div>{/if}
			<p role="status">Board cannot fit this allocation. All visible widgets remain available.</p>
			{#if plan.visible.length}
				<button
					class="fallback-control"
					type="button"
					data-board-fallback
					onclick={() => openGroup('all', plan.visible)}>Open all visible widgets</button
				>
			{:else}<p>No visible widgets.</p>{/if}
		</div>
	{/if}
</section>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.board-root {
			min-inline-size: 0;
			inline-size: 100%;
			color: var(--knead-text, CanvasText);
		}
		.board {
			position: relative;
			min-inline-size: 0;
		}
		.board.wide {
			inline-size: var(--board-width);
			block-size: var(--board-height);
		}
		.board.narrow {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--board-row-gap) var(--board-column-gap);
			inline-size: 100%;
			max-inline-size: var(--board-width);
		}
		.slot,
		.body {
			display: grid;
			grid-template: minmax(0, 1fr) / minmax(0, 1fr);
			min-inline-size: 0;
			border-radius: var(--knead-radius-container, 1rem);
		}
		.tile,
		.fallback-control {
			box-sizing: border-box;
			min-inline-size: 0;
			min-block-size: 0;
			font: inherit;
			color: inherit;
			text-align: start;
			cursor: pointer;
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			background-color: var(--knead-surface-resting, Canvas);
			background-image: var(--knead-sheen-resting, none);
			box-shadow: var(--knead-elevation-resting, none);
			padding: var(--knead-space-widget-pad, var(--knead-space-3, 0.75rem));
			overflow-wrap: anywhere;
		}
		.tile {
			display: flex;
			flex-direction: column;
			align-items: stretch;
			justify-content: flex-start;
			isolation: isolate;
			transition:
				background-color var(--knead-duration-medium, 240ms) var(--knead-ease, ease),
				box-shadow var(--knead-duration-medium, 240ms) var(--knead-ease, ease);
		}
		/* The tile's still grain, under the content and never animated. */
		.tile::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			background-image: var(--knead-grain-tile, none);
			background-size: 220px;
			opacity: var(--knead-grain-resting, 0);
			mix-blend-mode: var(--knead-grain-blend, normal);
			animation: none !important;
			pointer-events: none;
		}
		.tile[data-board-size='M'],
		.tile[data-board-size='S'] {
			padding: var(--knead-space-widget-pad-compact-block, var(--knead-space-3, 0.75rem))
				var(--knead-space-widget-pad-compact-inline, var(--knead-space-3, 0.75rem));
		}
		.tile-content,
		.summary {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			min-block-size: 0;
		}
		.managed .tile-content {
			gap: var(--knead-space-2, 0.5rem);
		}
		.managed.wide .tile-content {
			overflow: hidden;
		}
		.tile strong {
			flex: none;
			color: var(--knead-text-secondary, var(--knead-text-muted, inherit));
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			letter-spacing: var(--knead-type-label-tracking, 0.08em);
			line-height: 1.4;
			text-transform: uppercase;
		}
		/* A header strip is one line: the label, then its count. */
		.tile[data-board-size='H'] .tile-content {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: var(--knead-space-2, 0.5rem);
		}
		.tile[data-board-size='H'] .summary {
			flex: none;
			max-inline-size: 60%;
		}
		.tile[data-board-size='H'],
		.overflow {
			padding: var(--knead-space-1, 0.25rem) var(--knead-space-4, 1rem);
			justify-content: center;
		}
		.tile:hover,
		.tile:focus-visible,
		.fallback-control:hover,
		.fallback-control:focus-visible {
			background-color: var(--knead-surface-raised, Canvas);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-raised, none);
		}
		.tile:focus-visible,
		.fallback-control:focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}
		.slot:focus-within {
			z-index: 1;
		}
		.wide .slot,
		.wide .overflow,
		.wide .lead {
			position: absolute;
			box-sizing: border-box;
		}
		.wide .tile,
		.wide .lead {
			overflow: hidden;
		}
		/* The app's lead draws its own surface, so its shadow isn't cut off; its content is the app's to fit. */
		.managed.wide .lead {
			overflow: visible;
		}
		.managed.wide .lead > [data-board-content] {
			block-size: 100%;
		}
		.tile,
		.narrow .slot {
			position: relative;
		}
		.narrow .tile {
			min-block-size: var(--knead-control-size, 2.75rem);
		}
		/* DESIGN.md's phone heights: a pair of small tiles stays a pair, whatever each one says. */
		.managed.narrow .tile[data-board-size='S'] {
			min-block-size: 168px;
		}
		.managed.narrow .tile[data-board-size='M'] {
			min-block-size: 150px;
		}
		.narrow .lead {
			grid-row: 1;
			grid-column: 1 / -1;
		}
		.tile-name {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.guide {
			box-sizing: border-box;
			border: 1.5px dashed var(--knead-edit-guide, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			pointer-events: none;
		}
		.wide .guide {
			position: absolute;
		}
		.editing .lead {
			position: relative;
			overflow: visible;
		}
		.wide.editing .lead {
			position: absolute;
		}
		/* On the lead's top edge, half outside it, so it never covers what the app draws there. */
		.tag {
			position: absolute;
			inset-block-start: 0;
			inset-inline-end: var(--knead-space-4, 1rem);
			z-index: 1;
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			padding: 0.25rem 0.625rem;
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-surface-floating, Canvas);
			box-shadow: var(--knead-elevation-resting, none);
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: 650;
			line-height: 1.2;
			white-space: nowrap;
			translate: 0 -50%;
			pointer-events: none;
		}
		/* Earlier widgets are drawn over later ones, so the control hanging off a widget's bottom edge
		   is never under the next widget. */
		.editing .slot {
			z-index: var(--board-turn, 1);
			touch-action: none;
		}
		.body {
			position: relative;
		}
		/* Kept above the widget's own label, and clear of the control hanging from the row above. */
		.shrunk {
			inset-inline-end: 1.25rem;
			translate: 0 -2px;
		}
		.sizes {
			position: absolute;
			inset-block-end: 0;
			left: 50%;
			display: flex;
			/* Half outside the edge, but never past the gap: under it may be the next widget's own. */
			translate: -50% min(50%, calc(var(--board-row-gap) + 2px));
			-webkit-user-select: none;
			user-select: none;
		}
		/* The drawn pill; the buttons over it reach past its edge to 44px. */
		.sizes::before {
			content: '';
			position: absolute;
			inset: 2px -3px;
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-surface-floating, Canvas);
			box-shadow: var(--knead-elevation-raised, none);
		}
		.sizes button,
		.hide {
			display: grid;
			place-items: center;
			box-sizing: border-box;
			inline-size: 44px;
			block-size: 44px;
			padding: 0;
			border: 0;
			background: none;
			color: var(--knead-text-secondary, inherit);
			font: inherit;
			cursor: pointer;
			touch-action: manipulation;
			-webkit-tap-highlight-color: transparent;
		}
		.sizes button {
			position: relative;
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 700;
			line-height: 1;
		}
		.letter {
			display: grid;
			place-items: center;
			inline-size: 42px;
			block-size: 32px;
			border-radius: var(--knead-radius-full, 999px);
			transition:
				background-color var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				color var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		.sizes button[aria-checked='true'] .letter {
			background: var(--knead-text, CanvasText);
			color: var(--knead-surface-desk, Canvas);
		}
		/* Out over the side, and level with the tag, so the row above's control doesn't cover it. */
		.hide {
			position: absolute;
			inset-block-start: -9px;
			inset-inline-start: -18px;
		}
		.disc {
			display: grid;
			place-items: center;
			inline-size: 30px;
			block-size: 30px;
			border-radius: 50%;
			background: var(--knead-surface-floating, Canvas);
			box-shadow: var(--knead-elevation-raised, none);
		}
		@media (hover: hover) {
			.sizes button:not([aria-checked='true']):hover,
			.hide:hover {
				color: var(--knead-text, inherit);
			}
		}
		.sizes button:focus-visible,
		.hide:focus-visible {
			outline: none;
		}
		.sizes button:focus-visible .letter,
		.hide:focus-visible .disc {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}
		.refusal {
			position: absolute;
			inset-block-end: 28px;
			left: 50%;
			box-sizing: border-box;
			inline-size: max-content;
			max-inline-size: calc(100% - 1rem);
			padding: 0.5rem 0.75rem;
			border-radius: var(--knead-radius-element, 12px);
			background: var(--knead-surface-floating, Canvas);
			box-shadow: var(--knead-elevation-raised, none);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: 650;
			line-height: 1.3;
			text-align: center;
			text-wrap: balance;
			translate: -50% 0;
			pointer-events: none;
		}
		/* While a widget changes size its old and new content are both cut off at its edge. */
		.editing .tile {
			overflow: hidden;
		}
		.editing .tile {
			cursor: grab;
			-webkit-user-select: none;
			user-select: none;
			-webkit-touch-callout: none;
		}
		.editing .overflow {
			cursor: default;
		}
		.editing .tile:hover:not(:focus-visible) {
			background-color: var(--knead-surface-resting, Canvas);
			background-image: var(--knead-sheen-resting, none);
			box-shadow: var(--knead-elevation-resting, none);
		}
		/* Reduced and none: a dashed edge says the widgets move, in place of the jiggle. */
		.editing.still .body {
			outline: 2px dashed color-mix(in srgb, var(--knead-text, CanvasText) 22%, transparent);
			outline-offset: 5px;
		}
		.body {
			transition: scale var(--knead-lift-duration, 160ms) var(--knead-ease, ease);
		}
		.slot.landing {
			z-index: 60;
		}
		.slot[data-lifted] {
			z-index: 61;
			outline: 2px dashed var(--knead-edit-guide, GrayText);
			outline-offset: -2px;
		}
		/* Fixed, so a widget held past the page's edge never gives the page more to scroll. */
		.slot[data-lifted] .body {
			position: fixed;
			inset-block-start: 0;
			left: 0;
			scale: var(--knead-lift-scale, 1.04);
		}
		.editing .slot[data-lifted] .tile {
			background-color: var(--knead-surface-raised, Canvas);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-floating, none);
			transition-duration: var(--knead-lift-duration, 160ms);
		}
		/* Picked up from the keyboard: the look of a dragged widget, in the slot it would drop into. */
		.slot[data-held] {
			z-index: 60;
		}
		.slot[data-held] .body {
			scale: var(--knead-lift-scale, 1.04);
		}
		.editing .slot[data-held] .tile {
			background-color: var(--knead-surface-raised, Canvas);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-floating, none);
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}
		.editing.still .slot[data-held] .body {
			outline: none;
		}
		.editing.still .slot[data-lifted] .body {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: 4px;
		}
		.fallback,
		.fallback-lead {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.fallback-control {
			min-block-size: var(--knead-control-size, 2.75rem);
			max-inline-size: 100%;
		}
		@media (forced-colors: active) {
			.tile,
			.fallback-control {
				border: 1px solid ButtonText;
				background: ButtonFace;
				color: ButtonText;
				box-shadow: none;
			}
			.tile::before {
				display: none;
			}
			.tag,
			.refusal,
			.disc,
			.sizes::before {
				border: 1px solid CanvasText;
			}
			.sizes button[aria-checked='true'] .letter {
				forced-color-adjust: none;
				background: Highlight;
				color: HighlightText;
			}
			.editing.still .body {
				outline-color: ButtonText;
			}
			.tile strong {
				color: inherit;
			}
			.tile:focus-visible,
			.fallback-control:focus-visible {
				outline-color: Highlight;
			}
		}
	}
</style>
