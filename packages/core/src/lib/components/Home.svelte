<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type {
		WidgetBoardLayoutIntent,
		WidgetBoardLeadState,
		WidgetBoardOpenIntent
	} from './WidgetBoard.svelte';
	import type { Outcome } from '../types.js';
	import type { WidgetSize } from './Widget.svelte';
	import type { WidgetBoardItem, WidgetBoardLayouts } from '../internal/widget-board-host.js';
	import type { WidgetBoardLayout } from '../internal/widget-board-layout.js';

	/** Something the home can open that isn't a widget: the lead's whole list, a note, a job. */
	export interface HomeExtra {
		/** Unique among the extras and the widgets. */
		readonly id: string;
		/** The heading of what opens, and its tab's name where details are tabs. */
		readonly label: string;
	}

	/** The `openTile` value of the panel that lists the widgets there was no room for. */
	export const homeMore = 'knead:more';

	export interface HomeText {
		/** The tab that goes back to the board, where details are tabs. */
		readonly home: string;
		/** Names that row of tabs. */
		readonly tabs: string;
		/** Names the board. */
		readonly board: string;
		/** Heads the list of widgets there was no room for. */
		readonly more: string;
		readonly close: string;
	}

	export interface HomeProps {
		/** The screen's heading, such as today's date. */
		title: string;
		/** A word or two over the title, such as the app's name. */
		eyebrow?: string;
		/** One sentence about what matters now. */
		headline?: string | Snippet;
		headingLevel?: 1 | 2;
		/** `LiveActivity`. It is centred over the board, and first on a phone. */
		activity?: Snippet;
		/** Beside Edit: when the data was updated, or a retry when it is old. Hidden while editing. */
		actions?: Snippet;
		/** What needs attention: `HomeLead`, or the app's own. It stays first and never moves. */
		lead?: Snippet<[state: WidgetBoardLeadState]>;
		/** The lead's visible name, for edit mode's hint. */
		leadLabel?: string;
		/** Every widget the app has, hidden ones included. The layouts set their order. */
		widgets: readonly WidgetBoardItem[];
		/** The layout each form factor starts from. Each lists every widget. */
		defaults: WidgetBoardLayouts<WidgetBoardLayout>;
		/** The saved layout of each form factor, exactly as the app read it. */
		layouts?: Partial<WidgetBoardLayouts<unknown>>;
		/** The widget the reader just moved or resized, from the last `onlayout`. */
		changed?: string;
		/** A widget's content at the size it shows, usually a `Widget`. It holds no controls. */
		widget: Snippet<[item: WidgetBoardItem, size: WidgetSize]>;
		/**
		 * What a widget or an extra opens into. It is rendered only while open, and a data change
		 * never closes it. It stays a moment after closing, so keep an id's content renderable.
		 */
		detail: Snippet<[id: string]>;
		extras?: readonly HomeExtra[];
		/** The app's data isn't here yet: the frame, the names and still placeholders. */
		loading?: boolean;
		/**
		 * The id of what is open: a widget, one of `extras`, `homeMore`, or `null`. Bindable. Setting it
		 * leaves edit mode, since nothing is open there.
		 */
		openTile?: string | null;
		/** Fires with the new `openTile` on every change the template makes, not on the app's own. */
		onOpenTileChange?: (id: string | null) => void;
		/** Offers edit mode, and receives each layout made in it. See `WidgetBoard`. */
		onlayout?: (intent: WidgetBoardLayoutIntent) => void;
		/** Where the last layout change is with the app, for the board's words. See `WidgetBoard`. */
		layoutOutcome?: Outcome;
		/** Whether the board is being edited, bindable. */
		editing?: boolean;
		text?: Partial<HomeText>;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { useKneadHost } from '../host/context.svelte.js';
	import { createFocusReturn } from '../internal/return-focus.js';
	import { boardDefaults, boardLayout } from '../internal/widget-board-host.js';
	import { visibleIds } from '../internal/widget-board-plan.js';
	import Dialog from './Dialog.svelte';
	import Drawer from './Drawer.svelte';
	import ScrollArea from './ScrollArea.svelte';
	import Skeleton from './Skeleton.svelte';
	import Tabs, { type TabItem } from './Tabs.svelte';
	import WidgetBoard from './WidgetBoard.svelte';

	let {
		title,
		eyebrow,
		headline,
		headingLevel = 1,
		activity,
		actions,
		lead,
		leadLabel,
		widgets,
		defaults,
		layouts,
		changed,
		widget,
		detail,
		extras = [],
		loading = false,
		openTile = $bindable(null),
		onOpenTileChange,
		onlayout,
		layoutOutcome,
		editing = $bindable(false),
		text = {}
	}: HomeProps = $props();

	const homeTab = 'knead:home';
	const words = $derived<HomeText>({
		home: 'Home',
		tabs: 'Home and details',
		board: 'Home widgets',
		more: 'More widgets',
		close: 'Close',
		...text
	});
	const host = useKneadHost();
	const width = $derived(host.width?.px);
	// The page's side margin, with the board's own steps (ux-templates.md).
	const gutter = $derived(
		width === undefined
			? undefined
			: width >= boardDefaults.twelveColumnsFrom
				? 48
				: width >= 640
					? 32
					: 16
	);
	// The edit controls hang about 22px under the board, which the host's inset otherwise covers.
	const below = $derived(host.bottomInset > 0 ? 20 : 24);
	const floating = $derived(host.can('floatingPanels'));

	let root = $state<HTMLElement>();
	let board = $state<HTMLElement | null>(null);

	/** What folded into the board's "+ N more" when it was opened. */
	let folded = $state.raw<readonly string[]>([]);
	const labelOf = (id: string) =>
		id === homeMore ? words.more : [...widgets, ...extras].find((item) => item.id === id)?.label;
	// What is open, once it is here: an app may name one before its data arrives.
	const shown = $derived(
		openTile !== null && labelOf(openTile) !== undefined ? openTile : undefined
	);
	const isOpen = $derived(shown !== undefined);
	// Dialog keeps its content until it is back in its tile, so what closed last is still drawn.
	let last: { id: string; label: string } | undefined;
	const drawn = $derived.by(() => {
		if (shown !== undefined) last = { id: shown, label: labelOf(shown) ?? '' };
		return last;
	});

	const stacked = () =>
		// A board still in the tabs is about to be drawn anew, in the room the card just got.
		board?.dataset.form && !(floating && board.closest('.tabs'))
			? board.dataset.form === 'narrow'
			: (width ?? Infinity) < boardDefaults.eightColumnsFrom;
	// Fixed at each opening, so turning a phone doesn't rebuild the detail in the other panel. A card
	// that goes full screen with one open picks then.
	const openedIn = $derived.by(() => {
		void floating;
		return isOpen ? untrack(() => (stacked() ? 'drawer' : 'dialog')) : undefined;
	});

	const layout = $derived(
		boardLayout(
			(width ?? 0) < boardDefaults.eightColumnsFrom ? 'narrow' : 'wide',
			defaults,
			layouts
		)
	);
	// Home, one per visible widget, and whatever else is open for as long as it is.
	const tabs = $derived.by((): TabItem[] => {
		const ids = visibleIds(layout).filter((id) => labelOf(id) !== undefined);
		if (shown !== undefined && !ids.includes(shown)) ids.push(shown);
		return [
			{ id: homeTab, label: words.home },
			...ids.map((id) => ({ id, label: labelOf(id) ?? id }))
		];
	});

	function change(next: string | null) {
		if (next === openTile) return;
		openTile = next;
		onOpenTileChange?.(next);
	}
	function open(intent: WidgetBoardOpenIntent) {
		if (intent.kind !== 'widget') folded = intent.ids;
		change(intent.kind === 'widget' ? intent.id : homeMore);
		if (!floating) void tick().then(() => focusTab(shown));
	}

	const tileOf = (id: string) =>
		board?.querySelector<HTMLElement>(`[data-board-tile="${CSS.escape(id)}"]`) ??
		(id === homeMore || folded.includes(id)
			? board?.querySelector<HTMLElement>('[data-board-overflow], [data-board-fallback]')
			: undefined);
	const tabOf = (id: string) =>
		root?.querySelector<HTMLElement>(`[data-knead-tab-id="${CSS.escape(id)}"]`);
	const focusTab = (id = homeTab) => tabOf(id)?.focus();

	/** What was pressed on this page to open the detail, unless it was a tile. */
	let pressed: HTMLElement | undefined;
	const focus = createFocusReturn({
		root: () => root,
		isOpen: () => isOpen,
		opener: (id) =>
			pressed?.isConnected ? pressed : (tileOf(id) ?? (floating ? null : tabOf(homeTab))),
		isOpener: (element) => openedIn !== 'dialog' && Boolean(element.closest('[data-board-tile]'))
	});
	/** A detail grows from its tile, or from the lead or "+ N more" when that opened it. */
	const origin = () =>
		pressed
			? pressed.closest<HTMLElement>('[data-board-lead], [data-board-overflow]')
			: drawn && tileOf(drawn.id);

	let was: string | undefined;
	$effect.pre(() => {
		const id = shown;
		const edits = editing;
		untrack(() => {
			const previous = was;
			was = id;
			if (id !== undefined && previous === undefined) {
				const active = document.activeElement;
				pressed =
					active instanceof HTMLElement &&
					root?.contains(active) &&
					active !== root &&
					!active.closest('[data-board-tile], [role="tab"]')
						? active
						: undefined;
				focus.opened();
				// Nothing is open in edit mode, so the newer of the two wins.
				if (edits) editing = false;
			} else if (id !== undefined && edits) change(null);
			else if (id === undefined && previous !== undefined && openTile === previous)
				// It left the app's data while it was open.
				change(null);
		});
	});

	// Another detail in the same place, or a tab the app picked: the keyboard goes with it.
	$effect(() => {
		const id = shown;
		untrack(() => {
			if (id === undefined) return;
			void tick().then(() => {
				if (shown !== id) return;
				const active = document.activeElement;
				const lost = !active || active === document.body;
				if (!floating) {
					if (lost || board?.contains(active)) focusTab(id);
				} else if (lost) content?.closest<HTMLElement>('[role="dialog"]')?.focus();
			});
		});
	});
	let content = $state<HTMLElement>();
	const keepContent: Attachment<HTMLElement> = (element) => {
		content = element;
		return () => {
			if (content === element) content = undefined;
		};
	};

	// In place there is no trap to press Escape in, so the tabs hear it.
	const escape: Attachment<HTMLElement> = (element) => {
		const onkeydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return;
			const id = untrack(() => shown);
			if (id === undefined) return;
			event.preventDefault();
			change(null);
			void tick().then(() => {
				const opener = tileOf(id);
				if (opener) opener.focus();
				else focusTab();
			});
		};
		element.addEventListener('keydown', onkeydown);
		return () => element.removeEventListener('keydown', onkeydown);
	};

	// Telegram's Back leaves what is open, then edit mode, before it leaves the app.
	$effect(() => {
		if (isOpen) return host.onBack(() => change(null));
		if (editing && onlayout && host.viewState !== undefined)
			return host.onBack(() => (editing = false));
	});
</script>

{#snippet head(controls?: Snippet)}
	<header class="head" data-part="header" data-placement={floating ? 'floating' : 'inline'}>
		<div class="row" class:has-activity={activity}>
			<div class="words">
				{#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
				<svelte:element this={`h${headingLevel}`} class="title">{title}</svelte:element>
			</div>
			{#if headline}
				<p class="headline">
					{#if typeof headline === 'string'}{headline}{:else}{@render headline()}{/if}
				</p>
			{:else if loading}
				<div class="headline"><Skeleton width="min(22rem, 100%)" /></div>
			{/if}
			<div class="side" data-part="actions">
				{#if actions}<div class="actions">{@render actions()}</div>{/if}
				{@render controls?.()}
			</div>
			{#if activity}<div class="activity" data-part="activity">{@render activity()}</div>{/if}
		</div>
	</header>
{/snippet}

{#snippet more()}
	<ul class="more">
		{#each folded.length ? folded : visibleIds(layout) as id (id)}
			{@const item = widgets.find((item) => item.id === id)}
			{#if item}
				<li>
					<button type="button" class="more-tile" data-more={id} onclick={() => change(id)}>
						<strong>{item.label}</strong>
						{#if !loading}<span class="more-body">{@render widget(item, 'S')}</span>{/if}
					</button>
				</li>
			{/if}
		{/each}
	</ul>
{/snippet}

{#snippet body(id: string)}
	{#key id}
		<div class="detail" data-part="detail" {@attach keepContent} {@attach focus.onGone(id)}>
			{#if id === homeMore}{@render more()}{:else}{@render detail(id)}{/if}
		</div>
	{/key}
{/snippet}

{#snippet panel()}
	{#if drawn}
		<ScrollArea label={drawn.label}>
			<div class="scrolled">{@render body(drawn.id)}</div>
		</ScrollArea>
	{/if}
{/snippet}

{#snippet widgetBoard(header?: Snippet<[controls: Snippet]>)}
	<WidgetBoard
		bind:ref={board}
		label={words.board}
		{widgets}
		{defaults}
		{layouts}
		{changed}
		{widget}
		{lead}
		{leadLabel}
		{loading}
		{header}
		{onlayout}
		{layoutOutcome}
		bind:editing
		bottomSpace={below}
		onopen={open}
	/>
{/snippet}

<div
	bind:this={root}
	class="home"
	data-knead="home"
	data-open={shown}
	style:--home-gutter={gutter === undefined ? undefined : `${gutter}px`}
	style:--home-top={gutter === 16 ? '16px' : undefined}
	style:--home-below={`${host.bottomInset + below}px`}
>
	{#if floating}
		{@render widgetBoard(head)}
		<Dialog
			bind:open={
				() => isOpen && openedIn === 'dialog',
				(next) => {
					if (!next) change(null);
				}
			}
			title={drawn?.label ?? ''}
			size="page"
			closeLabel={words.close}
			class="knead-home-detail"
			{origin}
		>
			{@render panel()}
		</Dialog>
		<Drawer
			bind:open={
				() => isOpen && openedIn === 'drawer',
				(next) => {
					if (!next) change(null);
				}
			}
			title={drawn?.label ?? ''}
			side="bottom"
			size="lg"
			closeLabel={words.close}
			class="knead-home-detail"
		>
			{@render panel()}
		</Drawer>
	{:else}
		{@render head()}
		<div class="tabs" {@attach escape}>
			<Tabs
				label={words.tabs}
				{tabs}
				keep={[homeTab]}
				bind:value={() => shown ?? homeTab, (id) => change(id === homeTab ? null : id)}
			>
				{#snippet panel(tab)}
					{#if tab.id === homeTab}
						{@render widgetBoard()}
					{:else}
						<div class="place" data-part="place">
							<svelte:element this={`h${headingLevel + 1}`} class="place-title"
								>{tab.label}</svelte:element
							>
							{@render body(tab.id)}
						</div>
					{/if}
				{/snippet}
			</Tabs>
		</div>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.home {
			box-sizing: border-box;
			min-inline-size: 0;
			inline-size: 100%;
			padding: var(--home-top, 28px) var(--home-gutter, min(48px, var(--knead-space-page-x, 16px)))
				0;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
			overflow-wrap: anywhere;
		}
		/* Takes focus only when what had it is gone. */
		.home:focus {
			outline: none;
		}

		/*
		 * The header measures itself: a container around the board could trap a widget being dragged.
		 * Its steps are the board's 960px and 1360px less the page's margins, in rem so that larger
		 * text counts as a smaller container, as on the board.
		 */
		.head {
			container: knead-home-head / inline-size;
			margin-block-end: 18px;
		}
		.row {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			column-gap: 24px;
		}
		.words,
		.headline,
		.side,
		.activity {
			min-inline-size: 0;
		}
		.eyebrow,
		.title,
		.headline {
			margin: 0;
		}
		.eyebrow {
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-eyebrow-size, 0.8rem);
			font-weight: var(--knead-type-eyebrow-weight, 600);
			letter-spacing: var(--knead-type-eyebrow-tracking, 0.12em);
			line-height: 1.3;
			text-transform: uppercase;
		}
		.title {
			/* The 37.3px step, and the date's own size on a phone, where it is the smaller. */
			font-size: min(
				var(--knead-type-date-size, 1.8rem),
				max(var(--knead-type-number-l-size, 2.3rem), 1.8rem)
			);
			font-weight: var(--knead-type-date-weight, 500);
			letter-spacing: -0.01em;
			line-height: 1.05;
		}
		.headline {
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-headline-size, 1.2rem);
			line-height: 1.3;
		}
		div.headline {
			display: flex;
			align-items: center;
			block-size: 1.3em;
		}
		.headline > :global(strong) {
			color: var(--knead-text, CanvasText);
			font-weight: 500;
		}
		.side {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 14px;
			margin-block-start: 12px;
		}
		.side:empty {
			display: none;
		}
		.actions {
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-meta-size, 0.875rem);
		}
		/* The hint, Add widget, Reset and Done take its place. */
		:global([data-knead='widget-board'][data-editing]) .actions {
			display: none;
		}
		.activity {
			order: -1;
			margin-block-end: 12px;
		}
		/* Nothing running leaves no gap over the title. */
		.activity:has(> :global([data-knead='live-activity'][data-state='empty'])) {
			display: contents;
		}
		/* 17rem holds a short island and the circle beside it; 22rem, longer ones. */
		@container knead-home-head (inline-size >= 56rem) {
			.row {
				grid-template-columns: minmax(0, 1fr) minmax(17rem, auto);
			}
			.words {
				grid-area: 1 / 1;
			}
			.headline {
				grid-area: 2 / 1;
			}
			.side {
				grid-area: 2 / 2;
				align-self: end;
				justify-content: flex-end;
				margin-block-start: 0;
			}
			.row:not(.has-activity) > .side {
				grid-row: 1 / 3;
			}
			.activity {
				order: 0;
				grid-area: 1 / 2;
				margin-block-end: 0;
			}
			[data-placement='floating'] .activity > :global([data-knead='live-activity']) {
				justify-content: flex-end;
			}
			/* A host without floating panels gets the activity as a row of its own. */
			[data-placement='inline'] .activity {
				order: -1;
				grid-area: 1 / 1 / 2 / -1;
				margin-block-end: 12px;
			}
			[data-placement='inline'] .has-activity > .words {
				grid-row: 2;
			}
			[data-placement='inline'] .has-activity > .headline {
				grid-row: 3;
			}
			[data-placement='inline'] .has-activity > .side {
				grid-row: 2 / 4;
			}
		}
		/* The island is centred over the board, level with the title, so the headline runs under it. */
		@container knead-home-head (inline-size >= 79rem) {
			[data-placement='floating'] .has-activity {
				grid-template-columns: minmax(0, 1fr) 22rem minmax(0, 1fr);
			}
			[data-placement='floating'] .has-activity > .headline {
				grid-column: 1 / 3;
			}
			[data-placement='floating'] .has-activity > .side {
				grid-area: 1 / 3 / 3 / 4;
			}
			[data-placement='floating'] .activity > :global([data-knead='live-activity']) {
				justify-content: center;
			}
		}

		/* Dialog's and Drawer's body gives its scrolling to the area, so the keyboard can reach it. */
		:global(
			.knead-home-detail[data-knead][data-placement] > [data-part='surface'] > [data-part='body']
		) {
			display: grid;
			grid-template: minmax(0, 1fr) / minmax(0, 1fr);
			padding: 0;
			overflow: hidden;
		}
		:global(
			.knead-home-detail[data-knead='drawer'][data-side='bottom'][data-placement='floating']
				> [data-part='surface']
		) {
			max-block-size: min(38.75rem, calc(100dvh - var(--inset, 0px) - 1.5rem));
		}
		.scrolled {
			padding: 4px var(--knead-space-5, 1.25rem) var(--knead-space-5, 1.25rem);
			line-height: var(--knead-type-body-leading, 1.5);
		}
		.detail {
			min-inline-size: 0;
		}
		.detail > :global(:first-child) {
			margin-block-start: 0;
		}
		.detail > :global(:last-child) {
			margin-block-end: 0;
		}

		.place {
			box-sizing: border-box;
			margin-block-end: var(--home-below, 24px);
			padding: 24px;
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			background-color: var(--knead-surface-resting, Canvas);
			background-image: var(--knead-sheen-resting, none);
			box-shadow: var(--knead-elevation-resting, none);
			line-height: var(--knead-type-body-leading, 1.5);
		}
		.place-title {
			margin: 0 0 14px;
			font-size: var(--knead-type-title-size, 1.6rem);
			font-weight: 600;
			line-height: 1.2;
		}

		.more {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(14rem, 100%), 1fr));
			gap: var(--knead-space-stack-gap, 14px);
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.more-tile {
			box-sizing: border-box;
			display: flex;
			flex-direction: column;
			gap: var(--knead-space-2, 0.5rem);
			inline-size: 100%;
			block-size: 100%;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: 16px;
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			background: var(--knead-surface-resting, Canvas);
			color: inherit;
			font: inherit;
			text-align: start;
			cursor: pointer;
		}
		.more-tile strong {
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			letter-spacing: var(--knead-type-label-tracking, 0.08em);
			text-transform: uppercase;
		}
		.more-body {
			display: flex;
			flex-direction: column;
		}
		.more-tile:focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}
		@media (forced-colors: active) {
			.more-tile {
				border: 1px solid ButtonText;
			}
		}
	}
</style>
