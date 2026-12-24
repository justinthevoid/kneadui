<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { StatusState, StatusTone } from './StatusBadge.svelte';

	/** The four screens. They replace each other in place; the app says which one shows. */
	export type ReviewView = 'list' | 'item' | 'gallery' | 'finished';
	/** What the app has for the view. In `item` and `gallery` it describes the picture. */
	export type ReviewPhase = 'ready' | 'loading' | 'empty' | 'error';

	export interface ReviewPlace {
		readonly id: string;
		readonly label: string;
	}
	export interface ReviewFilter {
		readonly id: string;
		readonly label: string;
		readonly count?: number;
	}
	export interface ReviewRow {
		/** Stable and unique across every group. */
		readonly id: string;
		readonly title: string;
		readonly detail?: string;
		/** A few words at the end of the row. */
		readonly note?: string;
		/**
		 * Makes the row a link. Without `onopen` the browser or your router follows it; with `onopen`
		 * a plain click opens the row in place, and the address is for a new tab.
		 */
		readonly href?: string;
	}
	export interface ReviewGroup {
		readonly id: string;
		/** Leave out for one plain list. */
		readonly title?: string;
		readonly rows: readonly ReviewRow[];
	}
	export interface ReviewItem {
		readonly id: string;
		/** Names the thumbnail, such as "Item 4". */
		readonly label: string;
		/** The app has every answer it needs for this one. */
		readonly done?: boolean;
	}
	export interface ReviewStatus {
		readonly label: string;
		readonly tone?: StatusTone;
		readonly state?: StatusState;
	}
	/** What the app knows about the answers. The template never works it out or guesses it. */
	export interface ReviewSave {
		readonly state?: 'saving' | 'saved' | 'offline' | 'failed';
		/** Your words in place of the state's, or progress ("2 of 3 answered") with no state. */
		readonly label?: string;
	}
	export interface ReviewNotice {
		readonly message: string;
		/** Its button's text. A press calls `onnotice`. */
		readonly action?: string;
	}
	export interface ReviewShortcut {
		/** `back`, `previous`, `next`, `undo` and `gallery` also show on the template's own buttons. */
		readonly id: string;
		/** As people read it: "G", "←", "Ctrl Z". */
		readonly key: string;
		readonly label: string;
	}

	/**
	 * A piece your app shows itself, or not at all.
	 *
	 * - `header`: the whole bar: Back, the title, the badge, the shortcut list, Select and `actions`.
	 *   Your page then needs its own heading, and details follow the answers in one column.
	 * - `panel`: the answers, details and actions. They stay mounted, so what people typed is kept.
	 * - `strip`: the thumbnails and the tools. They stay mounted too.
	 * - `galleryButton`: the button in the picture's corner.
	 * - `actions`: the row with Previous, Undo, the save state and Next.
	 * - `save`: the save state. Next then fills the row. A failed save still says so.
	 * - `doneMarks`: the tick on a finished thumbnail. Its name still says it is done.
	 */
	export type ReviewPiece =
		'header' | 'panel' | 'strip' | 'galleryButton' | 'actions' | 'save' | 'doneMarks';
	/** The panel's width beside the picture, in CSS pixels. */
	export interface ReviewPanelSize {
		readonly width: number;
		/** The narrowest people can make it. Default 280. */
		readonly min?: number;
		/** The widest people can make it. Default 480. The picture always keeps 320 of its own. */
		readonly max?: number;
	}

	/** Every word the template says itself. */
	export interface ReviewDeskText {
		readonly back: string;
		readonly openGallery: string;
		readonly closeGallery: string;
		readonly previous: string;
		readonly next: string;
		readonly undo: string;
		readonly select: string;
		readonly cancelSelection: string;
		readonly selected: (count: number) => string;
		readonly places: string;
		readonly filters: string;
		readonly list: string;
		readonly items: string;
		readonly done: string;
		readonly item: string;
		readonly review: string;
		readonly skip: string;
		readonly details: string;
		readonly close: string;
		readonly shortcuts: string;
		readonly singleKeys: string;
		readonly resizePanel: string;
		readonly loading: string;
		readonly emptyTitle: string;
		readonly emptyDescription: string;
		readonly errorTitle: string;
		readonly errorDescription: string;
		readonly retry: string;
		readonly saving: string;
		readonly saved: string;
		readonly offline: string;
		readonly failed: string;
		readonly failedDescription: string;
	}

	export interface ReviewDeskProps {
		/** The screen to show. The template asks through `onview` and moves only when this changes. */
		view: ReviewView;
		onview: (view: Exclude<ReviewView, 'finished'>) => void;
		/** The screen's heading: the place, the item or what was finished. */
		title: string;
		/** Default 1, for a whole screen. Use 2 inside a page that has its own `h1`. */
		headingLevel?: 1 | 2;
		/** One quiet line above an item's title, such as its collection. */
		context?: string;
		/** One badge in the header. */
		status?: ReviewStatus;
		/** Your own buttons at the end of the header, in every view. */
		actions?: Snippet;
		/** Makes Back a link to your list. Your router or the browser follows it, not `onview`. */
		backHref?: string;
		phase?: ReviewPhase;
		/** Offers "Try again" while `phase` is `error`. */
		onretry?: () => void;

		/** Tabs above the list, such as an inbox and a library. */
		places?: readonly ReviewPlace[];
		place?: string;
		onplace?: (id: string) => void;
		/** Your search field, above the filters. */
		search?: Snippet;
		filters?: readonly ReviewFilter[];
		filter?: string;
		onfilter?: (id: string) => void;
		notice?: ReviewNotice;
		onnotice?: () => void;
		/** The list, in your order. The template never sorts it. */
		groups?: readonly ReviewGroup[];
		onopen?: (id: string) => void;
		/** Your buttons at the end of a row, beside what opens it. Not shown while choosing rows. */
		rowActions?: Snippet<[id: string]>;
		/** Rows choose instead of opening. */
		selecting?: boolean;
		selected?: readonly string[];
		/** Offers the Select button. */
		onselecting?: (selecting: boolean) => void;
		onselect?: (id: string, selected: boolean) => void;
		/** Buttons for the selected rows. */
		bulkActions?: Snippet;

		/** A row's or an item's picture. It is decorative: the label beside it names the button. */
		thumb?: Snippet<[id: string, where: 'row' | 'film']>;
		/** Your media. It keeps its element between the item and its gallery. */
		stage?: Snippet<[view: 'item' | 'gallery']>;
		/** Your media tools, before the thumbnails. `column` is true in one column. */
		tools?: Snippet<[column: boolean]>;
		/** More tools, after the thumbnails. */
		toolsAfter?: Snippet<[column: boolean]>;
		/** Shows both sets of tools in one column too, where they are otherwise left out. */
		toolsInColumn?: boolean;
		/**
		 * The items beside this one. One item shows no thumbnails. They are one keyboard stop: arrows,
		 * Home and End ask for an item through `onitem`.
		 */
		items?: readonly ReviewItem[];
		current?: string;
		onitem?: (id: string) => void;
		/** Your rating controls. `compact` is true under the picture, where rows should be short. */
		answers?: Snippet<[compact: boolean]>;
		/**
		 * Turn off when your answers scroll themselves. The template then clips nothing in the panel, so
		 * a menu of your own can open past its edge. Knead's own menus and popovers never need this.
		 */
		scrollAnswers?: boolean;
		/** Your heading or tabs over the answers, in place of "Your review". They never scroll away. */
		panelTop?: Snippet;
		/** The panel's width beside the picture. Without it the template picks 330 or 360. */
		panelSize?: ReviewPanelSize;
		/**
		 * Lets people resize the panel, by pointer or with arrows, Home and End. Nothing moves until
		 * `panelSize` changes. `settled` is false during a drag and true when it ends: save it then.
		 */
		onpanelsize?: (width: number, settled: boolean) => void;
		details?: Snippet;
		save?: ReviewSave;
		/** Offers "Try again" beside a failed save. */
		onretrysave?: () => void;
		onprevious?: () => void;
		/** Defaults to true unless `current` is the first item. */
		canPrevious?: boolean;
		onnext?: () => void;
		canNext?: boolean;
		onundo?: () => void;
		canUndo?: boolean;
		/** Under the finished view's title. */
		finished?: Snippet;
		/** Above the finished view's title, such as pictures of what was reviewed. */
		finishedTop?: Snippet;

		/** Your keys, for people to read. The template binds none of them. */
		shortcuts?: readonly ReviewShortcut[];
		/** Whether your single-key shortcuts are on. Shown as a switch when `onshortcuts` is set. */
		shortcutsOn?: boolean;
		onshortcuts?: (on: boolean) => void;

		text?: Partial<ReviewDeskText>;
		/** Pieces to leave out. It can change at any time, for a focus mode or a contact sheet. */
		hide?: readonly ReviewPiece[];
		/**
		 * `cards` (default) floats the picture, thumbnails and panel on the page. `flush` runs them edge
		 * to edge with thin rules between, for a desk that fills a window. The list and the finished
		 * view keep their margins.
		 */
		edges?: 'cards' | 'flush';
		/**
		 * The template's own width, in CSS pixels, under which the panel goes below the picture. Default
		 * 960. Larger text counts as less width. 0 keeps them side by side, `Infinity` in one column.
		 */
		columnBelow?: number;
		/**
		 * The height the template takes. `host` (default) is the host's container, with the content
		 * kept above its bottom inset; `content` is as tall as it needs, for one inside a longer page.
		 * `fill` takes all of its parent's height, which must have one, and never makes the page scroll,
		 * however short it is. A number is CSS pixels, for one under other content.
		 */
		height?: 'host' | 'content' | 'fill' | number;
		/** Turn off when the surrounding shell already reserves the host's bottom inset. */
		reserveBottomInset?: boolean;
	}

	const words: ReviewDeskText = {
		back: 'Back to the list',
		openGallery: 'Open gallery',
		closeGallery: 'Close gallery',
		previous: 'Previous',
		next: 'Next',
		undo: 'Undo',
		select: 'Select',
		cancelSelection: 'Cancel',
		selected: (count) => `${count} selected`,
		places: 'Places',
		filters: 'Filters',
		list: 'List',
		items: 'Items',
		done: 'done',
		item: 'Item',
		review: 'Your review',
		skip: 'Skip to answers',
		details: 'Details',
		close: 'Close',
		shortcuts: 'Keyboard shortcuts',
		singleKeys: 'Use shortcuts',
		resizePanel: 'Resize the panel',
		loading: 'Loading',
		emptyTitle: 'You’re all caught up',
		emptyDescription: 'Nothing here needs a review.',
		errorTitle: 'This didn’t load',
		errorDescription: 'Check the connection, then try again.',
		retry: 'Try again',
		saving: 'Saving',
		saved: 'Saved',
		offline: 'On this device',
		failed: 'Not saved',
		failedDescription: 'Not saved. Your answers are still here.'
	};
	const saveStates = {
		saving: 'pending',
		saved: 'saved',
		offline: 'offline',
		failed: 'error'
	} as const;
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/check';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { useKneadHost } from '../host/context.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import Button from './Button.svelte';
	import Chip from './Chip.svelte';
	import Drawer from './Drawer.svelte';
	import EmptyState from './EmptyState.svelte';
	import Icon, { type IconProps } from './Icon.svelte';
	import Popover from './Popover.svelte';
	import ScrollArea from './ScrollArea.svelte';
	import Skeleton from './Skeleton.svelte';
	import StatusBadge from './StatusBadge.svelte';
	import Switch from './Switch.svelte';
	import Tabs from './Tabs.svelte';
	import Tooltip from './Tooltip.svelte';

	let {
		view,
		onview,
		title,
		headingLevel = 1,
		context,
		status,
		actions,
		backHref,
		phase = 'ready',
		onretry,
		places,
		place,
		onplace,
		search,
		filters,
		filter,
		onfilter,
		notice,
		onnotice,
		groups = [],
		onopen,
		rowActions,
		selecting = false,
		selected = [],
		onselecting,
		onselect,
		bulkActions,
		thumb,
		stage,
		tools,
		toolsAfter,
		toolsInColumn = false,
		items = [],
		current,
		onitem,
		answers,
		scrollAnswers = true,
		panelTop,
		panelSize,
		onpanelsize,
		details,
		save,
		onretrysave,
		onprevious,
		canPrevious,
		onnext,
		canNext = true,
		onundo,
		canUndo = true,
		finished,
		finishedTop,
		shortcuts = [],
		shortcutsOn = true,
		onshortcuts,
		text,
		hide = [],
		edges = 'cards',
		columnBelow = 960,
		height = 'host',
		reserveBottomInset = true
	}: ReviewDeskProps = $props();

	const uid = $props.id();
	const host = useKneadHost();
	const motion = useMotion();
	const say = $derived<ReviewDeskText>({ ...words, ...text });

	let root: HTMLElement | null = $state(null);
	let listView: HTMLDivElement | null = $state(null);
	let panelView: HTMLDivElement | null = $state(null);
	let filmView: HTMLDivElement | null = $state(null);
	let measured = $state(0);
	let measuredBlock = $state(0);
	let tenRem = $state(0);
	let dir = $state<'ltr' | 'rtl'>('ltr');

	const floats = $derived(host.can('floatingPanels'));
	const inset = $derived(reserveBottomInset ? host.bottomInset : 0);
	const fills = $derived(height === 'fill');
	const total = $derived(
		typeof height === 'number'
			? height
			: fills
				? measuredBlock || undefined
				: height === 'host' && host.height
					? host.height.px - (reserveBottomInset ? 0 : host.bottomInset)
					: undefined
	);
	// Sizes are in 16px rems, so larger text counts as a smaller container, as on the board. The
	// host's width stands in until the template has measured its own.
	const scale = $derived((tenRem || 160) / 160);
	const width = $derived((measured || host.width?.px || 1240) / scale);
	const wide = $derived(width >= columnBelow);
	const room = $derived(total === undefined ? undefined : (total - inset) / scale);
	// Too short to hold the parts at their least: one column, and the page scrolls.
	const flows = $derived(!fills && (room === undefined || room < (wide ? 480 : 560)));
	const column = $derived(!wide || flows);
	// `fill` never scrolls the page, so there the item scrolls in its own frame instead.
	const cramped = $derived(fills && column && room !== undefined && room < 360);
	const small = $derived(width < 600);

	const compact = $derived(view === 'gallery' || column);
	const busy = $derived(phase === 'loading');
	const position = $derived(items.findIndex((item) => item.id === current));
	const previousOff = $derived(busy || !(canPrevious ?? position !== 0));
	const nextOff = $derived(busy || !canNext);
	const undoOff = $derived(busy || !canUndo);
	const showsAnswers = $derived(Boolean(answers) && phase !== 'empty');
	const hides = (piece: ReviewPiece) => hide.includes(piece);
	const panelOut = $derived(hides('panel'));
	const flush = $derived(edges === 'flush' && (view === 'item' || view === 'gallery'));
	// One column has no room for the details: a sheet, or a tab where the host allows no panels. The
	// header holds the sheet's button, so without one they follow the answers.
	const detailsIn = $derived(
		!details || view !== 'item'
			? 'none'
			: !column || (floats && hides('header'))
				? 'panel'
				: floats
					? 'sheet'
					: 'tab'
	);

	// The panel's width, held to what the container can give it. The app owns the number.
	const least = $derived(panelSize?.min ?? 280);
	const most = $derived(
		Math.max(least, Math.min(panelSize?.max ?? 480, (measured || host.width?.px || 1240) - 320))
	);
	const within = (px: number) => Math.round(Math.max(least, Math.min(most, px)));
	const panelWidth = $derived(within(panelSize?.width ?? (width >= 1240 ? 360 : 330)));
	const resizable = $derived(Boolean(onpanelsize) && !column && view === 'item' && !panelOut);
	let resizing = $state<{ pointer: number; x: number; width: number; asked: number } | null>(null);

	function resizeStart(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0 || !event.isPrimary) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		resizing = {
			pointer: event.pointerId,
			x: event.clientX,
			width: panelWidth,
			asked: panelWidth
		};
	}
	function resizeMove(event: PointerEvent) {
		if (resizing?.pointer !== event.pointerId) return;
		const moved = (event.clientX - resizing.x) * (dir === 'rtl' ? 1 : -1);
		const next = within(resizing.width + moved);
		if (next === resizing.asked) return;
		resizing.asked = next;
		onpanelsize?.(next, false);
	}
	function resizeEnd(event: PointerEvent) {
		if (resizing?.pointer !== event.pointerId) return;
		const { asked, width: from } = resizing;
		resizing = null;
		if (asked !== from) onpanelsize?.(asked, true);
	}
	function resizeKeys(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const wider = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
		const narrower = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
		const next = {
			[wider]: panelWidth + 16,
			[narrower]: panelWidth - 16,
			Home: least,
			End: most
		}[event.key];
		if (next === undefined) return;
		// The app's own arrow keys are not for the one who is resizing.
		event.preventDefault();
		event.stopPropagation();
		if (within(next) !== panelWidth) onpanelsize?.(within(next), true);
	}
	let detailsOpen = $state(false);
	let detailsTab = $state('item');
	let keysOpen = $state(false);
	const showsKeys = $derived(view === 'item' && shortcuts.length > 0 && !small);

	const keyOf = (id: string) => shortcuts.find((shortcut) => shortcut.id === id)?.key;

	$effect(() => {
		void measured;
		if (root) dir = getComputedStyle(root).direction === 'rtl' ? 'rtl' : 'ltr';
	});

	// Keeps the current thumbnail in sight without moving any other scroller.
	$effect(() => {
		void view;
		const strip = filmView;
		if (!strip || !current) return;
		const thumbnail = strip.querySelector('[aria-current="true"]')?.getBoundingClientRect();
		if (!thumbnail) return;
		const box = strip.getBoundingClientRect();
		if (thumbnail.left < box.left + 8) strip.scrollLeft += thumbnail.left - box.left - 8;
		else if (thumbnail.right > box.right - 8) strip.scrollLeft += thumbnail.right - box.right + 8;
	});

	// The thumbnails are one Tab stop. Arrows, Home and End ask for an item, and the ends stay put.
	function filmKeys(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
		const from = Math.max(0, position);
		const last = items.length - 1;
		const to = {
			[dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight']: Math.min(last, from + 1),
			[dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft']: Math.max(0, from - 1),
			Home: 0,
			End: last
		}[event.key];
		if (to === undefined) return;
		// Handled here, so an app that binds the same arrows does not move twice.
		event.preventDefault();
		event.stopPropagation();
		if (to !== position) onitem?.(items[to].id);
	}
	// Focus in the thumbnails goes with the current one, whenever the app gets there.
	$effect(() => {
		void current;
		const active = filmView?.ownerDocument.activeElement;
		if (!filmView?.contains(active ?? null)) return;
		const thumbnail = filmView.querySelector<HTMLElement>('[aria-current="true"]');
		if (thumbnail !== active) thumbnail?.focus({ preventScroll: true });
	});
	// In `fill` nothing behind the thumbnails scrolls, so a vertical wheel moves them sideways. Ctrl
	// is the browser's zoom, and at either end the wheel is left alone.
	$effect(() => {
		const film = filmView;
		if (!film || !fills) return;
		return on(
			film,
			'wheel',
			(event) => {
				if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
				const before = film.scrollLeft;
				const step = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? film.clientWidth : 1;
				film.scrollLeft += event.deltaY * step * (dir === 'rtl' ? -1 : 1);
				if (film.scrollLeft !== before) event.preventDefault();
			},
			{ passive: false }
		);
	});

	// Hiding a piece someone is in would drop the keyboard, so it goes to the picture.
	$effect.pre(() => {
		const gone = [
			...(hides('panel') ? ['panel', 'resizer'] : []),
			...(hides('strip') ? ['strip'] : [])
		];
		untrack(() => {
			const inside = root?.ownerDocument.activeElement?.closest<HTMLElement>('[data-part]');
			if (!inside || !root?.contains(inside)) return;
			if (!gone.some((name) => inside.closest(`[data-part="${name}"]`))) return;
			void tick().then(() =>
				root?.querySelector<HTMLElement>('[data-part="stage"]')?.focus({ preventScroll: true })
			);
		});
	});

	function openRow(event: MouseEvent, row: ReviewRow) {
		opened = row.id;
		if (row.href) {
			// A link with no `onopen`, and every click that means a new tab, is the browser's.
			if (!onopen || event.button || event.ctrlKey || event.metaKey) return;
			if (event.shiftKey || event.altKey) return;
			event.preventDefault();
		}
		onopen?.(row.id);
	}

	// A view replaces the button that opened it, so focus moves on with the reader: to the picture,
	// back to the row or the gallery button, or to the finished heading. The app's change does it,
	// so a view the app refuses leaves focus alone.
	let shown = untrack(() => view);
	let opened: string | undefined;
	let listTop = 0;
	let held = false;
	$effect.pre(() => {
		if (view === shown) return;
		untrack(() => {
			const active = root?.ownerDocument.activeElement;
			held = !active || active === active.ownerDocument.body || Boolean(root?.contains(active));
			if (shown === 'list' && listView) listTop = listView.scrollTop;
		});
	});
	$effect(() => {
		const next = view;
		const before = shown;
		if (next === before) return;
		shown = next;
		untrack(() => {
			detailsOpen = false;
			detailsTab = 'item';
			keysOpen = false;
			void arrive(before, next);
		});
	});

	async function arrive(before: ReviewView, next: ReviewView) {
		await tick();
		if (!root || view !== next) return;
		if (next === 'list' && listView) listView.scrollTop = listTop;
		const pictures: ReviewView[] = ['item', 'gallery'];
		const media = root.querySelector<HTMLElement>('[data-part="stage-media"]');
		if (media && pictures.includes(before) && pictures.includes(next)) {
			const values = motion.values(media);
			motion.play(
				media,
				motion.fades
					? [{ opacity: 0 }, { opacity: 1 }]
					: [{ transform: `scale(${next === 'gallery' ? 0.86 : 1.12})` }, { transform: 'none' }],
				{ duration: values.slow, easing: values.springCss }
			);
		}
		if (held) focusFor(before, next)?.focus({ preventScroll: next === 'list' && !flows });
	}

	function focusFor(before: ReviewView, next: ReviewView): HTMLElement | null {
		if (!root) return null;
		const find = (selector: string) => root!.querySelector<HTMLElement>(selector);
		if (next === 'list') {
			const row = [...root.querySelectorAll<HTMLElement>('[data-row]')].find(
				(candidate) => candidate.dataset.row === (opened ?? current)
			);
			row?.scrollIntoView({ block: 'nearest' });
			return row ?? find('[data-part="title"]') ?? listView;
		}
		if (next === 'finished') return find('[data-part="title"]');
		const opener = before === 'gallery' ? find('[data-action="gallery"] button') : null;
		return opener ?? find('[data-part="stage"]');
	}

	async function chooseRows(next: boolean) {
		onselecting?.(next);
		await tick();
		root?.querySelector<HTMLElement>('[data-action="select"] button')?.focus();
	}

	const keepsEscape =
		'textarea, select, input:not([type="radio"], [type="checkbox"]), [contenteditable]:not([contenteditable="false"]), [role="dialog"], [aria-expanded="true"]';
	// Escape is the one key the template hears: it closes the shortcut list, leaves the gallery or
	// stops choosing rows.
	$effect(() => {
		if (!root) return;
		return on(root, 'keydown', (event) => {
			if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
			if (keysOpen) {
				keysOpen = false;
				return event.preventDefault();
			}
			if ((event.target as Element).closest(keepsEscape)) return;
			if (view === 'gallery') onview('item');
			else if (view === 'list' && selecting) void chooseRows(false);
			else return;
			event.preventDefault();
		});
	});
</script>

{#snippet iconAction(
	id: string,
	label: string,
	icon: IconProps['icon'],
	onclick: () => void,
	disabled = false
)}
	{@const key = keyOf(id)}
	{@const hint = key ? `${label} (${key})` : label}
	<span class="action" data-action={id}>
		<!-- Where the host allows no panels a Tooltip prints its text beside the icon, which these
		     tight rows have no room for, so the browser's own tip says it. -->
		{#if floats}
			<Tooltip {label} text={hint} iconOnly {disabled} hideDisabledHint {onclick}>
				{#snippet trigger()}<span class="flip"><Icon {icon} size={18} /></span>{/snippet}
			</Tooltip>
		{:else}
			<Button {label} title={hint} iconOnly {disabled} {onclick}>
				<span class="flip"><Icon {icon} size={18} /></span>
			</Button>
		{/if}
	</span>
{/snippet}

{#snippet saveState()}
	<span class="save" data-part="save" data-save={save?.state}>
		<StatusBadge
			label={save?.label ?? (save?.state ? say[save.state] : '')}
			state={save?.state ? saveStates[save.state] : null}
			hideState={!save?.label}
		/>
	</span>
{/snippet}

{#snippet retryButton()}
	{#if onretry}<Button onclick={onretry}>{say.retry}</Button>{/if}
{/snippet}

{#snippet keyList()}
	<dl class="keys">
		{#each shortcuts as shortcut (shortcut.id)}
			<div>
				<dt>{shortcut.label}</dt>
				<dd><kbd>{shortcut.key}</kbd></dd>
			</div>
		{/each}
	</dl>
	{#if onshortcuts}
		<Switch
			label={say.singleKeys}
			outcome={{ status: 'confirmed', value: shortcutsOn }}
			onchange={onshortcuts}
		/>
	{/if}
{/snippet}

{#snippet rows()}
	{#if search}<div class="search" data-part="search">{@render search()}</div>{/if}
	{#if filters?.length}
		<div class="filters" role="group" aria-label={say.filters} data-part="filters">
			{#each filters as option (option.id)}
				<Chip
					label={option.count === undefined ? option.label : `${option.label} ${option.count}`}
					selected={option.id === filter}
					hideCheck
					onselect={() => onfilter?.(option.id)}
				/>
			{/each}
		</div>
	{/if}
	{#if phase === 'error'}
		<div class="notice surface" role="alert" data-part="error">
			<p>{say.errorTitle}. {say.errorDescription}</p>
			{@render retryButton()}
		</div>
	{:else if notice}
		<div class="notice surface" data-part="notice">
			<p>{notice.message}</p>
			{#if notice.action && onnotice}<Button onclick={onnotice}>{notice.action}</Button>{/if}
		</div>
	{/if}
	<div class="fill" data-part="list">
		<ScrollArea label={say.list} {dir} bind:viewportRef={listView}>
			<div class="groups" aria-busy={busy || undefined}>
				{#if busy}
					<span class="unseen" role="status">{say.loading}</span>
					{#each { length: 5 }, index (index)}
						<div class="row waiting">
							<Skeleton variant="block" width="76px" height="60px" />
							<Skeleton variant="line" lines={2} />
						</div>
					{/each}
				{:else if phase === 'empty'}
					<EmptyState title={say.emptyTitle} description={say.emptyDescription} />
				{:else}
					{#each groups as group (group.id)}
						<section aria-label={group.title}>
							{#if group.title}<h2 class="group-title">{group.title}</h2>{/if}
							<ul>
								{#each group.rows as row (row.id)}
									{@const chosen = selected.includes(row.id)}
									{@const link = !selecting && row.href}
									<li class={{ 'with-actions': rowActions && !selecting }}>
										<svelte:element
											this={link ? 'a' : 'button'}
											href={link || undefined}
											type={link ? undefined : 'button'}
											class="row"
											data-row={row.id}
											data-chosen={selecting && chosen ? '' : undefined}
											role={selecting ? 'checkbox' : undefined}
											aria-checked={selecting ? chosen : undefined}
											onclick={(event: MouseEvent) =>
												selecting ? onselect?.(row.id, !chosen) : openRow(event, row)}
										>
											{#if selecting}
												<span class="box" aria-hidden="true">
													{#if chosen}<Icon icon={Check} size={16} strokeWidth={3} />{/if}
												</span>
											{/if}
											{#if thumb}
												<span class="row-thumb" aria-hidden="true">
													{@render thumb(row.id, 'row')}
												</span>
											{/if}
											<span class="row-text">
												<span class="row-title" dir="auto">{row.title}</span>
												{#if row.detail}<span class="meta" dir="auto">{row.detail}</span>{/if}
											</span>
											{#if row.note}<span class="meta row-note" dir="auto">{row.note}</span>{/if}
										</svelte:element>
										{#if rowActions && !selecting}
											<span class="row-actions" data-part="row-actions">
												{@render rowActions(row.id)}
											</span>
										{/if}
									</li>
								{/each}
							</ul>
						</section>
					{/each}
				{/if}
			</div>
		</ScrollArea>
	</div>
	{#if selecting}
		<div class="bulk surface" data-part="bulk">
			<p role="status">{say.selected(selected.length)}</p>
			{@render bulkActions?.()}
		</div>
	{/if}
{/snippet}

{#snippet picture()}
	{@const large = view === 'gallery'}
	<section
		class={['stage', !large && 'surface']}
		data-part="stage"
		tabindex="-1"
		aria-label={title}
		aria-busy={busy || undefined}
	>
		{#if busy}
			<span class="unseen" role="status">{say.loading}</span>
			<div class="stage-wait"><Skeleton variant="block" width="100%" height="100%" /></div>
		{:else if phase === 'error'}
			<EmptyState
				kind="error"
				title={say.errorTitle}
				description={say.errorDescription}
				actions={onretry && retryButton}
			/>
		{:else if phase === 'empty'}
			<EmptyState title={say.emptyTitle} description={say.emptyDescription} />
		{:else}
			<div class="media" data-part="stage-media">{@render stage?.(large ? 'gallery' : 'item')}</div>
		{/if}
		{#if large}
			{#if onprevious}
				<span class="on-stage before">
					{@render iconAction('previous', say.previous, ChevronLeft, onprevious, previousOff)}
				</span>
			{/if}
			{#if onnext}
				<span class="on-stage after">
					{@render iconAction('next', say.next, ChevronRight, onnext, nextOff)}
				</span>
			{/if}
		{:else if stage && phase === 'ready' && !hides('galleryButton')}
			<span class="on-stage corner">
				{@render iconAction('gallery', say.openGallery, Maximize2, () => onview('gallery'))}
			</span>
		{/if}
	</section>
{/snippet}

{#snippet strip()}
	{@const large = view === 'gallery'}
	{@const toolsFit = !large && (!column || toolsInColumn)}
	{#if (toolsFit && (tools || toolsAfter)) || items.length > 1}
		<div class={['strip', !large && 'surface']} data-part="strip" hidden={hides('strip')}>
			{#if toolsFit && tools}
				<div class="tools" data-part="tools">{@render tools(column)}</div>
			{/if}
			{#if items.length > 1}
				<div class="film">
					<ScrollArea
						label={say.items}
						orientation="horizontal"
						tabStop={false}
						{dir}
						bind:viewportRef={filmView}
					>
						<ul class="film-list">
							{#each items as item, index (item.id)}
								<li>
									<button
										type="button"
										class="film-item"
										data-item={item.id}
										aria-label={item.done ? `${item.label}, ${say.done}` : item.label}
										aria-current={item.id === current ? 'true' : undefined}
										tabindex={index === Math.max(0, position) ? 0 : -1}
										onkeydown={filmKeys}
										onclick={() => onitem?.(item.id)}
									>
										<span class="film-thumb" aria-hidden="true">
											{#if thumb}{@render thumb(item.id, 'film')}{:else}{item.label}{/if}
										</span>
										{#if item.done && !hides('doneMarks')}
											<span class="tick" aria-hidden="true">
												<Icon icon={Check} size={11} strokeWidth={3.5} />
											</span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
					</ScrollArea>
				</div>
			{/if}
			{#if toolsFit && toolsAfter}
				<div class="tools after" data-part="tools-after">{@render toolsAfter(column)}</div>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet detailsBody()}
	<div class="details" data-part="details">{@render details?.()}</div>
{/snippet}

{#snippet failedSave()}
	{#if save?.state === 'failed'}
		<div class="failed" role="alert" data-part="failed">
			<p>{say.failedDescription}</p>
			{#if onretrysave}<Button size="sm" onclick={onretrysave}>{say.retry}</Button>{/if}
		</div>
	{/if}
{/snippet}

{#snippet reviewBody()}
	{#if showsAnswers}
		{#if !panelTop}<h2 class={['panel-title', compact && 'unseen']}>{say.review}</h2>{/if}
		{#if busy}
			<Skeleton variant="block" height="44px" />
			<Skeleton variant="block" height="44px" />
		{:else}
			{@render answers?.(compact)}
		{/if}
	{/if}
	{#if detailsIn === 'panel'}
		<h2 class={showsAnswers ? 'details-title' : 'panel-title'}>{say.details}</h2>
		{@render detailsBody()}
	{/if}
{/snippet}

<!-- The answers, and the details where they have a panel beside the picture. -->
{#snippet review()}
	{#if !panelOut}{@render failedSave()}{/if}
	{#if showsAnswers || detailsIn === 'panel' || panelTop}
		<div
			class={['answers', compact && 'surface']}
			data-part="answers"
			data-open={panelTop || !scrollAnswers ? '' : undefined}
		>
			{#if panelTop}<div class="panel-top" data-part="panel-top">{@render panelTop()}</div>{/if}
			{#if scrollAnswers}
				<ScrollArea label={say.review} {dir} bind:viewportRef={panelView}>
					<div class="answers-body" data-compact={compact || undefined}>
						{@render reviewBody()}
					</div>
				</ScrollArea>
			{:else}
				<div
					class="answers-body own"
					data-compact={compact || undefined}
					role="region"
					aria-label={say.review}
					tabindex="-1"
					bind:this={panelView}
				>
					{@render reviewBody()}
				</div>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet undoStep()}
	{#if onundo}{@render iconAction('undo', say.undo, Undo2, onundo, undoOff)}{/if}
{/snippet}

{#snippet steps()}
	{@const plain = hides('save')}
	<div class="steps" data-part="actions" data-plain={plain || undefined}>
		{#if onprevious}
			{@render iconAction('previous', say.previous, ChevronLeft, onprevious, previousOff)}
		{/if}
		{#if !plain}
			{@render undoStep()}
			{@render saveState()}
		{/if}
		{#if onnext}
			<span class="action" data-action="next">
				<Button
					variant="primary"
					disabled={nextOff}
					title={keyOf('next') ? `${say.next} (${keyOf('next')})` : undefined}
					onclick={onnext}
				>
					{say.next}
					<span class="flip"><Icon icon={ChevronRight} size={18} /></span>
				</Button>
			</span>
		{/if}
		{#if plain}{@render undoStep()}{/if}
	</div>
{/snippet}

<!-- The picture is one element in the item and its gallery, so a playing video keeps playing. -->
{#snippet work()}
	{#if panelOut}{@render failedSave()}{/if}
	<div
		class="work"
		data-view={view}
		data-part="work"
		data-alone={panelOut || undefined}
		data-bare={hides('strip') || undefined}
		style:--review-panel={panelSize ? `${panelWidth}px` : undefined}
	>
		{#if showsAnswers && !panelOut}
			<button type="button" class="skip" onclick={() => panelView?.focus()}>{say.skip}</button>
		{/if}
		{@render picture()}
		{#each view === 'gallery' ? ['review', 'strip'] : ['strip', 'review'] as part (part)}
			{#if part === 'strip'}
				{@render strip()}
			{:else}
				<div
					class={['panel', !compact && 'surface']}
					data-part="panel"
					id={`${uid}-panel`}
					hidden={panelOut}
				>
					{@render review()}
					{#if view === 'item' && detailsIn !== 'tab' && !hides('actions')}
						{@render steps()}
					{/if}
				</div>
			{/if}
		{/each}
		{#if resizable}
			<!-- A window splitter: a separator people can focus and move. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class="resizer"
				data-part="resizer"
				data-moving={resizing ? '' : undefined}
				role="separator"
				tabindex="0"
				aria-label={say.resizePanel}
				aria-orientation="vertical"
				aria-controls={`${uid}-panel`}
				aria-valuemin={least}
				aria-valuemax={most}
				aria-valuenow={panelWidth}
				onpointerdown={resizeStart}
				onpointermove={resizeMove}
				onpointerup={resizeEnd}
				onpointercancel={resizeEnd}
				onlostpointercapture={resizeEnd}
				onkeydown={resizeKeys}
			></div>
		{/if}
	</div>
{/snippet}

<div
	class="review-desk"
	data-knead="review-desk"
	data-view={view}
	data-layout={column ? 'column' : 'wide'}
	data-flows={flows || undefined}
	data-fills={fills || undefined}
	data-cramped={cramped || undefined}
	data-edges={flush ? 'flush' : undefined}
	data-roomy={width >= 1240 || undefined}
	data-dir={dir}
	bind:this={root}
	bind:clientWidth={measured}
	bind:clientHeight={measuredBlock}
	style:block-size={fills ? '100%' : flows || total === undefined ? undefined : `${total}px`}
	style:min-block-size={flows && total !== undefined ? `${total}px` : undefined}
	style:--review-inset={`${inset}px`}
	style:--review-answers-cap={flows || cramped
		? undefined
		: total === undefined
			? '46dvh'
			: `${Math.round((total - inset) * 0.46)}px`}
>
	<span class="ten-rem" aria-hidden="true" bind:clientWidth={tenRem}></span>
	<div class="page">
		{#if !hides('header')}
			<header class="header" data-part="header">
				{#if view === 'gallery'}
					{@render iconAction('back', say.closeGallery, ArrowLeft, () => onview('item'))}
				{:else if view !== 'list' && backHref}
					{@const key = keyOf('back')}
					<a
						class="back-link"
						data-action="back"
						href={backHref}
						aria-label={say.back}
						title={key ? `${say.back} (${key})` : say.back}
					>
						<span class="flip"><Icon icon={ArrowLeft} size={18} /></span>
					</a>
				{:else if view !== 'list'}
					{@render iconAction('back', say.back, ArrowLeft, () => onview('list'))}
				{/if}
				{#if view !== 'finished'}
					<div class="heading">
						{#if view !== 'list' && (context || (small && status))}
							<div class="meta context">
								{#if context}<span dir="auto">{context}</span>{/if}
								{#if small && status && !(view === 'gallery' && save)}<StatusBadge
										{...status}
									/>{/if}
							</div>
						{/if}
						<svelte:element
							this={`h${headingLevel}`}
							class="title"
							data-part="title"
							tabindex="-1"
							dir="auto"
						>
							{title}
						</svelte:element>
					</div>
				{/if}
				<div class="end">
					{#if status && (view === 'list' || (!small && !(view === 'gallery' && save) && view !== 'finished'))}
						<StatusBadge {...status} />
					{/if}
					{#if view === 'gallery' && save}{@render saveState()}{/if}
					{#if showsKeys && floats}
						<Popover
							label={say.shortcuts}
							title={say.shortcuts}
							icon={Keyboard}
							iconOnly
							align="end"
						>
							{@render keyList()}
						</Popover>
					{:else if showsKeys}
						<Button
							label={say.shortcuts}
							title={say.shortcuts}
							icon={Keyboard}
							iconOnly
							aria-expanded={keysOpen}
							aria-controls={`${uid}-keys`}
							onclick={() => (keysOpen = !keysOpen)}
						/>
					{/if}
					{#if detailsIn === 'sheet'}
						<Drawer
							label={say.details}
							title={say.details}
							closeLabel={say.close}
							bind:open={detailsOpen}
						>
							{@render detailsBody()}
						</Drawer>
					{/if}
					{#if view === 'list' && onselecting && (selecting || phase === 'ready')}
						<span class="action" data-action="select">
							<Button onclick={() => chooseRows(!selecting)}>
								{selecting ? say.cancelSelection : say.select}
							</Button>
						</span>
					{/if}
					{@render actions?.()}
				</div>
			</header>
			<!-- An inline Popover would open inside the header and push it apart, so the list goes under it. -->
			{#if showsKeys && !floats}
				<section
					class="keys-panel surface"
					id={`${uid}-keys`}
					aria-label={say.shortcuts}
					hidden={!keysOpen}
					data-part="shortcuts"
				>
					{@render keyList()}
				</section>
			{/if}
		{/if}

		{#if view === 'list'}
			<div class="body list">
				{#if places?.length}
					<Tabs
						label={say.places}
						tabs={places}
						value={place ?? places[0].id}
						onchange={(id) => onplace?.(id)}
						panel={rows}
					/>
				{:else}
					{@render rows()}
				{/if}
			</div>
		{:else if view === 'finished'}
			<div class="finished" data-part="finished">
				{#if finishedTop}{@render finishedTop()}{/if}
				{#if status}<StatusBadge {...status} />{/if}
				<svelte:element
					this={`h${headingLevel}`}
					class="title"
					data-part="title"
					tabindex="-1"
					dir="auto"
				>
					{title}
				</svelte:element>
				{@render finished?.()}
			</div>
		{:else if detailsIn === 'tab'}
			<div class="body tabbed">
				<Tabs
					label={title}
					tabs={[
						{ id: 'item', label: say.item },
						{ id: 'details', label: say.details }
					]}
					value={detailsTab}
					onchange={(id) => (detailsTab = id)}
				>
					{#snippet panel(tab)}
						{#if tab.id === 'item'}
							{@render work()}
						{:else}
							<div class="fill surface">
								<ScrollArea label={say.details} {dir}>
									<div class="answers-body">{@render detailsBody()}</div>
								</ScrollArea>
							</div>
						{/if}
					{/snippet}
				</Tabs>
				{#if !hides('actions')}{@render steps()}{/if}
			</div>
		{:else}
			{@render work()}
		{/if}
	</div>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/*
	 * The script picks one of three layouts from the container: `wide` (picture and panel side by
	 * side), `column` (one column, still without a page scroll) and `flows` (too short: one column
	 * and the page scrolls). The styles only read it, so the parts it moves and these agree.
	 */
	@layer knead.parts {
		.review-desk {
			position: relative;
			container-type: inline-size;
			box-sizing: border-box;
			inline-size: 100%;
			min-inline-size: 0;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.45);
			/* A word breaks only when it can't fit a line alone; `anywhere` also let a box shrink to it. */
			overflow-wrap: break-word;
		}
		/* Measures the reader's text size: ten rems, whatever they come to. */
		.ten-rem {
			position: absolute;
			display: block;
			inline-size: 10rem;
			block-size: 0;
			visibility: hidden;
			pointer-events: none;
		}
		.title,
		h2,
		p,
		ul,
		dl,
		dd {
			margin: 0;
			padding: 0;
		}
		ul {
			list-style: none;
		}
		.unseen {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.meta {
			color: var(--knead-text-secondary, GrayText);
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: 1.4;
		}
		.flip,
		.action {
			display: inline-flex;
			flex: none;
		}
		[data-dir='rtl'] .flip {
			transform: scaleX(-1);
		}
		:is(.stage, .title):focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}

		.page {
			box-sizing: border-box;
			display: flex;
			flex-direction: column;
			gap: 14px;
			block-size: 100%;
			min-inline-size: 0;
			padding: var(--knead-review-pad-block, 20px) var(--knead-review-pad-inline, 28px)
				calc(var(--knead-review-pad-end, 16px) + var(--review-inset, 0px));
		}
		[data-layout='column'] .page {
			gap: 10px;
			padding: var(--knead-review-pad-block, 12px) var(--knead-review-pad-inline, 16px)
				calc(var(--knead-review-pad-end, 12px) + var(--review-inset, 0px));
		}
		[data-flows] .page {
			block-size: auto;
		}

		/* A resting card's surface, without a Card's header (DESIGN.md). */
		.surface {
			position: relative;
			isolation: isolate;
			box-sizing: border-box;
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 20px);
			background-color: var(--knead-surface-resting, Canvas);
			background-image: var(--knead-sheen-resting, none);
			box-shadow: var(--knead-elevation-resting, none);
		}
		.surface::before {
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

		/* Button is always a button, so the link wears its look here. */
		.back-link {
			box-sizing: border-box;
			display: grid;
			flex: none;
			place-items: center;
			inline-size: var(--knead-control-size, 2.75rem);
			block-size: var(--knead-control-size, 2.75rem);
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-surface-raised, Canvas);
			box-shadow: var(--knead-shadow-sm, none);
			color: var(--knead-text, CanvasText);
		}
		:is(.back-link, .resizer):focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
		}

		.header {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			align-items: center;
			gap: 14px;
			min-inline-size: 0;
			min-block-size: var(--knead-control-size, 2.75rem);
		}
		[data-layout='column'] .header {
			gap: 10px;
		}
		.heading {
			flex: 1 1 8rem;
			min-inline-size: 0;
		}
		.title {
			font-size: var(--knead-type-section-size, 1.35rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		[data-view='list'] .title {
			font-size: var(--knead-type-title-size, 1.6rem);
		}
		.context {
			display: flex;
			flex-wrap: wrap;
			gap: 0 12px;
		}
		.end {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: flex-end;
			gap: 8px 12px;
			min-inline-size: 0;
			margin-inline-start: auto;
		}

		/* The boxes between the page and a scroll area: each takes what is left and may shrink. */
		.body,
		.fill,
		.work,
		.panel,
		.answers {
			display: flex;
			flex-direction: column;
			min-inline-size: 0;
			min-block-size: 0;
		}
		.body,
		.fill,
		.work {
			flex: 1 1 auto;
		}
		.fill,
		.answers:not([data-open]) {
			overflow: clip;
		}
		.body {
			gap: 14px;
		}
		[data-layout='column'] .body {
			gap: 10px;
		}
		.body > :global([data-knead='tabs']) {
			display: flex;
			flex: 1 1 auto;
			flex-direction: column;
			gap: inherit;
			min-block-size: 0;
		}
		.body > :global([data-knead='tabs'] > .list) {
			flex: none;
			scrollbar-width: none;
		}
		.body > :global([data-knead='tabs'] > .panel:not([hidden])) {
			display: flex;
			flex: 1 1 auto;
			flex-direction: column;
			gap: inherit;
			min-block-size: 0;
		}

		/* The list */
		[data-view='list'] :is(.header, .list) {
			box-sizing: border-box;
			inline-size: 100%;
			max-inline-size: 860px;
			margin-inline: auto;
		}
		.search {
			flex: none;
			min-inline-size: 0;
		}
		.with-actions {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0 8px;
		}
		.with-actions > .row {
			flex: 1 1 14rem;
			inline-size: auto;
			min-inline-size: 0;
		}
		.row-actions {
			display: flex;
			flex: none;
			gap: 8px;
			margin-inline-start: auto;
			padding-inline-end: 14px;
		}
		.filters {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			gap: 8px;
		}
		.notice,
		.bulk {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			align-items: center;
			gap: 8px 14px;
			padding-block: 8px;
			padding-inline: 20px 8px;
		}
		:is(.notice, .bulk) p {
			flex: 1 1 11rem;
			min-inline-size: 0;
		}
		.groups {
			padding: 0 4px 16px;
		}
		.group-title {
			padding: 16px 14px 6px;
			color: var(--knead-text-secondary, GrayText);
			font-size: var(--knead-type-label-size, 0.8rem);
			font-weight: 650;
			letter-spacing: 0.08em;
			line-height: 1.3;
			text-transform: uppercase;
		}
		.row {
			box-sizing: border-box;
			display: flex;
			align-items: center;
			gap: 16px;
			inline-size: 100%;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: 10px 14px;
			border: 0;
			border-radius: var(--knead-radius-container, 20px);
			background: none;
			color: inherit;
			font: inherit;
			text-align: start;
			text-decoration: none;
			cursor: pointer;
		}
		.row.waiting {
			cursor: default;
		}
		@media (hover: hover) {
			.row:not(.waiting):hover {
				background: var(--knead-surface-sunk, transparent);
			}
		}
		.row[data-chosen] {
			background: var(--knead-surface-resting, Canvas);
			box-shadow: var(--knead-elevation-resting, none);
		}
		.row:focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: -3px;
		}
		.row-thumb {
			flex: none;
			inline-size: 76px;
			block-size: 60px;
			border-radius: var(--knead-radius-inner, 8px);
			overflow: hidden;
		}
		.row-text {
			display: grid;
			flex: 1 1 0;
			min-inline-size: 0;
		}
		.row-title {
			font-weight: 600;
			line-height: 1.35;
		}
		.row-note {
			flex: 0 1 auto;
			max-inline-size: 40%;
			text-align: end;
		}
		.box {
			display: grid;
			flex: none;
			place-items: center;
			box-sizing: border-box;
			inline-size: 26px;
			block-size: 26px;
			border: 2px solid var(--knead-text-secondary, GrayText);
			border-radius: 9px;
		}
		[data-chosen] .box {
			border-color: transparent;
			background: var(--knead-accent, Highlight);
			color: var(--knead-on-accent, HighlightText);
		}

		/* The item: the picture and its strip, with the panel beside them */
		.work {
			position: relative;
			gap: 14px 18px;
		}
		[data-layout='wide'] .work[data-view='item']:not([data-alone]) {
			display: grid;
			grid-template:
				'stage panel' minmax(0, 1fr)
				'strip panel' auto / minmax(0, 1fr) var(--review-panel, 330px);
		}
		[data-roomy][data-layout='wide'] .work[data-view='item'] {
			grid-template-columns: minmax(0, 1fr) var(--review-panel, 360px);
		}
		[data-layout='wide'] .work[data-view='item'][data-bare]:not([data-alone]) {
			grid-template-areas: 'stage panel';
			grid-template-rows: minmax(0, 1fr);
		}
		.work > .stage {
			grid-area: stage;
		}
		.work > .strip {
			grid-area: strip;
		}
		.work > .panel {
			grid-area: panel;
		}
		:is(.panel, .strip)[hidden] {
			display: none;
		}
		/* In the gap beside the panel, as tall as it is. */
		.resizer {
			position: relative;
			z-index: 2;
			grid-area: panel;
			justify-self: start;
			inline-size: 18px;
			margin-inline-start: -18px;
			border-radius: var(--knead-radius-full, 999px);
			cursor: col-resize;
			touch-action: none;
			-webkit-user-select: none;
			user-select: none;
		}
		.resizer:focus-visible {
			outline-offset: -3px;
		}
		.resizer::before {
			content: '';
			position: absolute;
			inset-block: calc(50% - 20px);
			inset-inline: calc(50% - 2px);
			border-radius: inherit;
			background: var(--knead-border, GrayText);
		}
		.resizer[data-moving]::before {
			background: var(--knead-accent, Highlight);
		}
		@media (hover: hover) {
			.resizer:hover::before {
				background: var(--knead-accent, Highlight);
			}
		}
		[data-layout='column'] .work,
		.work[data-view='gallery'] {
			gap: 10px;
		}
		/*
		 * `--knead-review-stage` lets an app put its media on its own backdrop, such as a neutral dark
		 * one. The house look is the default in both themes.
		 */
		.stage {
			position: relative;
			display: grid;
			flex: 1 1 0;
			place-items: center;
			box-sizing: border-box;
			min-inline-size: 0;
			min-block-size: 7.5rem;
			container-type: size;
			border-radius: var(--knead-radius-container, 20px);
			background: var(--knead-review-stage, transparent);
		}
		.stage.surface {
			padding: 12px;
			background: var(
				--knead-review-stage,
				var(--knead-sheen-resting, none),
				var(--knead-surface-resting, Canvas)
			);
		}
		[data-layout='wide'] .work[data-view='item'] > .stage {
			min-block-size: 0;
		}
		.media,
		.stage-wait {
			display: grid;
			grid-template: minmax(0, 1fr) / minmax(0, 1fr);
			place-items: center;
			inline-size: 100%;
			block-size: 100%;
			min-inline-size: 0;
			min-block-size: 0;
		}
		/* The media is clipped, so one the app has zoomed stays on the stage; the buttons are not. */
		.media {
			border-radius: var(--knead-radius-element, 12px);
			overflow: clip;
		}
		.stage-wait {
			place-items: stretch;
		}
		.on-stage {
			position: absolute;
			display: flex;
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-elevation-floating-surface, Canvas);
			box-shadow: var(--knead-elevation-raised, none);
		}
		.corner {
			inset-block-start: 12px;
			inset-inline-end: 12px;
		}
		:is(.before, .after) {
			inset-block-start: calc(50% - var(--knead-control-size, 2.75rem) / 2);
		}
		.before {
			inset-inline-start: 12px;
		}
		.after {
			inset-inline-end: 12px;
		}

		.strip {
			display: flex;
			flex: none;
			align-items: center;
			/* Tools take a second row before anything is cut off. */
			flex-wrap: wrap;
			gap: 0 14px;
			min-inline-size: 0;
		}
		.strip.surface {
			padding: var(--knead-review-strip-pad, 9px 13px 5px);
			background-color: var(--knead-review-strip, var(--knead-surface-resting, Canvas));
		}
		[data-layout='column'] .strip.surface {
			padding: var(--knead-review-strip-pad, 5px 7px 1px);
		}
		.tools {
			display: flex;
			flex: 0 1 auto;
			flex-wrap: wrap;
			align-items: center;
			gap: 4px;
		}
		.tools:not(.after, :last-child) {
			padding-inline-end: 14px;
			border-inline-end: 1px solid var(--knead-rule, GrayText);
		}
		/* No rule before these: they often take a second row, where it would stand alone. */
		.tools.after {
			margin-inline-start: auto;
		}
		.film {
			flex: 1 1 7.5rem;
			min-inline-size: 0;
		}
		/* A thin track under the thumbnails, in the room the list leaves for it, and never on them. */
		.film :global([data-knead='scroll-area'] > .track) {
			block-size: 4px;
			padding: 0;
		}
		.film-list {
			display: flex;
			gap: 8px;
			inline-size: max-content;
			padding: 5px 5px 9px;
		}
		[data-view='gallery'] .film-list {
			margin-inline: auto;
		}
		.film-item {
			position: relative;
			display: block;
			inline-size: var(--knead-review-thumb-width, 60px);
			block-size: var(--knead-review-thumb-height, 44px);
			padding: 0;
			border: 0;
			border-radius: var(--knead-review-thumb-radius, var(--knead-radius-inner, 8px));
			background: var(--knead-surface-sunk, transparent);
			color: inherit;
			font: inherit;
			font-size: var(--knead-type-label-size, 0.8rem);
			cursor: pointer;
		}
		.film-item[aria-current='true'] {
			outline: var(--knead-review-thumb-current, 3px solid var(--knead-text, CanvasText));
			outline-offset: 1px;
		}
		.film-item:focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 1px;
		}
		.film-thumb {
			display: grid;
			place-items: center;
			inline-size: 100%;
			block-size: 100%;
			border-radius: inherit;
			overflow: hidden;
		}
		:is(.row-thumb, .film-thumb) > :global(:is(img, svg, video, canvas)) {
			display: block;
			inline-size: 100%;
			block-size: 100%;
			object-fit: cover;
		}
		.tick {
			position: absolute;
			inset-block-start: 3px;
			inset-inline-end: 3px;
			display: grid;
			place-items: center;
			inline-size: 17px;
			block-size: 17px;
			border-radius: 50%;
			background: var(--knead-text, CanvasText);
			color: var(--knead-bg, Canvas);
		}

		.panel {
			flex: 0 1 auto;
			gap: 10px;
		}
		.panel.surface {
			gap: 0;
			overflow: clip;
		}
		.panel.surface {
			background-color: var(--knead-review-panel, var(--knead-surface-resting, Canvas));
		}
		.panel.surface:has(> .answers[data-open]) {
			overflow: visible;
		}
		.panel-top {
			flex: none;
			min-inline-size: 0;
			padding: var(--knead-review-panel-top-pad, 16px 22px 0);
		}
		.answers.surface > .panel-top {
			padding: var(--knead-review-panel-top-pad, 12px 14px 0);
		}
		/* Under the picture the answers take their own height up to a share of the frame, then scroll. */
		.answers.surface {
			max-block-size: var(--knead-review-answers-max, var(--review-answers-cap, none));
			background-color: var(--knead-review-panel, var(--knead-surface-resting, Canvas));
		}
		.panel.surface > .answers {
			flex: 1 1 auto;
		}
		.answers-body {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			align-content: start;
			gap: 18px;
			padding: var(--knead-review-panel-pad, 20px 22px 24px);
		}
		.answers-body[data-compact] {
			gap: 6px;
			padding: var(--knead-review-panel-pad, 12px 14px);
		}
		/* The app's answers scroll themselves, so they get the height and nothing else. */
		.answers-body.own {
			display: flex;
			flex: 1 1 auto;
			flex-direction: column;
			min-block-size: 0;
		}
		.answers-body.own:focus-visible {
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: -3px;
		}
		.panel-title {
			font-size: var(--knead-type-section-size, 1.35rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		.details-title {
			margin-block-end: -8px;
			font-size: 1rem;
			font-weight: 600;
			line-height: 1.4;
		}
		.details {
			min-inline-size: 0;
		}
		.work[data-view='gallery'] > .panel {
			inline-size: 100%;
			max-inline-size: 620px;
			margin-inline: auto;
		}
		.failed {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 8px 12px;
			color: var(--knead-tone-danger-text, CanvasText);
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 600;
		}
		.panel.surface > .failed {
			padding: 14px 22px 0;
		}
		.steps {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			align-items: center;
			gap: 8px;
			min-inline-size: 0;
		}
		.panel.surface > .steps {
			margin-block-start: auto;
			padding: var(--knead-review-actions-pad, 12px 14px);
			border-block-start: 1px solid var(--knead-rule, GrayText);
		}
		.steps[data-plain] > [data-action='next'] {
			flex: 1 1 auto;
		}
		.steps[data-plain] > [data-action='next'] > :global(button) {
			flex: 1;
		}
		.save {
			display: flex;
			min-inline-size: 0;
			font-size: var(--knead-type-meta-size, 0.875rem);
		}
		.steps .save {
			flex: 1 1 4rem;
			justify-content: center;
			text-align: center;
		}
		/* No state yet is progress, not a status, so it has no dot. */
		.save:not([data-save]) :global([data-knead='status'] > .dot) {
			display: none;
		}

		.skip {
			position: absolute;
			inset-block-start: 8px;
			inset-inline-start: 8px;
			z-index: 2;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: 0 16px;
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-full, 999px);
			outline: 3px solid var(--knead-focus, Highlight);
			outline-offset: 2px;
			background: var(--knead-elevation-floating-surface, Canvas);
			color: var(--knead-text, CanvasText);
			font: inherit;
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 600;
		}
		.skip:not(:focus) {
			inline-size: 1px;
			min-block-size: 0;
			block-size: 1px;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.keys {
			display: grid;
			gap: 10px;
			margin-block-end: 12px;
			font-size: var(--knead-type-meta-size, 0.875rem);
		}
		.keys-panel {
			flex: none;
			padding: 14px 20px;
		}
		.keys-panel[hidden] {
			display: none;
		}
		.keys-panel .keys {
			grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
			gap: 10px 28px;
		}
		.keys > div {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 18px;
		}
		kbd {
			padding: 3px 9px;
			border-radius: 6px;
			background: var(--knead-surface-sunk, transparent);
			font: inherit;
			font-weight: 600;
		}

		.finished {
			display: grid;
			gap: 12px;
			justify-items: start;
			box-sizing: border-box;
			inline-size: 100%;
			max-inline-size: 600px;
			margin: auto;
			padding-block: 24px;
		}
		.finished .title {
			font-size: var(--knead-type-number-l-size, 2.3rem);
			font-weight: 600;
			line-height: 1.2;
		}

		/* Too short: the page scrolls and nothing inside it does. */
		[data-flows] :is(.body, .fill, .work, .panel, .answers) {
			flex: none;
		}
		[data-flows] .stage {
			flex: none;
			block-size: min(18.75rem, 75cqi);
		}
		/* `fill`: the frame is the parent's, and nothing leaves it to scroll the page. */
		[data-fills] {
			overflow: clip;
		}
		[data-cramped] .work {
			overflow-y: auto;
			overscroll-behavior: contain;
		}
		[data-cramped] .work > * {
			flex: none;
		}
		[data-cramped] .stage {
			block-size: 10rem;
		}

		/* `flush`: edge to edge, with rules in place of cards. */
		[data-edges='flush'] .page {
			gap: 0;
			padding: var(--knead-review-pad-block, 0px) var(--knead-review-pad-inline, 0px)
				calc(var(--knead-review-pad-end, 0px) + var(--review-inset, 0px));
		}
		[data-edges='flush'] :is(.work, .panel, .body) {
			gap: 0;
		}
		[data-edges='flush'] .header {
			padding: 10px 16px;
		}
		[data-edges='flush'] .body > :global([data-knead='tabs'] > .list) {
			margin: 0 16px 10px;
		}
		[data-edges='flush'] :is(.stage, .strip, .panel, .answers, .fill, .media) {
			border: 0;
			border-radius: 0;
			box-shadow: none;
		}
		[data-edges='flush'] :is(.strip, .panel, .answers, .fill).surface {
			background-image: none;
		}
		[data-edges='flush'] :is(.stage, .strip, .panel, .answers, .fill)::before {
			display: none;
		}
		[data-edges='flush'] .stage {
			padding: 0;
		}
		/* One colour under the answers and the actions, which cards keep apart in one column. */
		[data-edges='flush'] .panel {
			background-color: var(--knead-review-panel, var(--knead-surface-resting, Canvas));
		}
		[data-edges='flush'] :is(.strip, .steps) {
			border-block-start: 1px solid var(--knead-rule, GrayText);
		}
		[data-edges='flush'][data-layout='wide'] .work[data-view='item'] > .panel {
			border-inline-start: 1px solid var(--knead-rule, GrayText);
		}
		[data-edges='flush']:is([data-layout='column'], [data-view='gallery']) .answers {
			border-block-start: 1px solid var(--knead-rule, GrayText);
		}
		[data-edges='flush'] .steps {
			padding: var(--knead-review-actions-pad, 12px 14px);
		}
		[data-edges='flush'] .failed {
			padding: 10px 16px;
		}
		/* No gap to sit in: it straddles the rule, and shows only when someone reaches for it. */
		[data-edges='flush'] .resizer {
			inline-size: 12px;
			margin-inline-start: -6px;
			border-radius: 0;
		}
		[data-edges='flush'] .resizer::before {
			inset-block: 0;
			inset-inline: calc(50% - 1px);
			opacity: 0;
		}
		[data-edges='flush'] .resizer:is(:hover, :focus-visible, [data-moving])::before {
			opacity: 1;
		}
		@media (pointer: coarse) {
			.resizer {
				inline-size: 24px;
				margin-inline-start: -21px;
			}
			[data-edges='flush'] .resizer {
				inline-size: 24px;
				margin-inline-start: -12px;
			}
		}

		@media (forced-colors: active) {
			.resizer::before {
				forced-color-adjust: none;
				background: CanvasText;
			}
			.film-item[aria-current='true'] {
				outline-color: Highlight;
			}
			.tick,
			[data-chosen] .box {
				forced-color-adjust: none;
				background: Highlight;
				color: HighlightText;
			}
		}
	}
</style>
