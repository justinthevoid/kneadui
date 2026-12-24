<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { Outcome, ResolvedMotion } from '../types.js';
	import type { BoardOpenIntent } from '../internal/WidgetBoard.svelte';
	import type { WidgetBoardLayout } from '../internal/widget-board-layout.js';
	import type { WidgetBoardItem, WidgetBoardLayouts } from '../internal/widget-board-host.js';
	import type { WidgetSize } from './Widget.svelte';

	/** What the reader opened: one widget, the ones folded into "+ N more", or every visible one. */
	export type WidgetBoardOpenIntent = BoardOpenIntent;

	/** What the reader changed in edit mode. The app saves the layout and sends it back. */
	export type WidgetBoardLayoutIntent = {
		/** The whole new layout; `layout.formFactor` says which one it replaces. */
		readonly layout: WidgetBoardLayout;
	} & (
		| {
				readonly kind: 'move' | 'resize' | 'hide' | 'add';
				/** The widget changed. Send it back as `changed`, so it is the last to shrink. */
				readonly id: string;
		  }
		| {
				/** `reset` carries the default layout, and `undo` the one the reset replaced. */
				readonly kind: 'reset' | 'undo';
				/** What `changed` goes back to: nothing after a reset, and its old value after an undo. */
				readonly id: string | undefined;
		  }
	);

	/** What the lead region needs to know to draw itself. */
	export interface WidgetBoardLeadState {
		readonly editing: boolean;
		/** The stacked board is in edit mode: show a short form, so the widgets are in reach. */
		readonly folded: boolean;
	}

	export interface WidgetBoardProps {
		/** Names the board for assistive technology. */
		label: string;
		/** Every widget the app has, hidden ones included. The layouts set their order. */
		widgets: readonly WidgetBoardItem[];
		/** The layout each form factor starts from. Each lists every widget. */
		defaults: WidgetBoardLayouts<WidgetBoardLayout>;
		/**
		 * The saved layout of each form factor, exactly as the app read it. One that is unreadable or
		 * from a newer version shows the default; the board never writes it back.
		 */
		layouts?: Partial<WidgetBoardLayouts<unknown>>;
		/** The widget the reader just moved or resized: the last to give way to that change. */
		changed?: string;
		/** A widget's content at the size it shows, usually a `Widget`. Phrasing content only. */
		widget: Snippet<[item: WidgetBoardItem, size: WidgetSize]>;
		/** A region that stays first and full height. It is not a widget: it never moves or shrinks. */
		lead?: Snippet<[state: WidgetBoardLeadState]>;
		/** The lead's visible name, for edit mode's hint ("Needs you stays first"). */
		leadLabel?: string;
		/** The app's data isn't here yet: each widget shows its label over a still placeholder. */
		loading?: boolean;
		/** CSS pixels to keep free under the board, above the host's own inset. */
		bottomSpace?: number;
		/**
		 * The board's height in CSS pixels, for a board that doesn't fill the host's container. It is
		 * used as given: neither `bottomSpace` nor the host's inset comes off it.
		 */
		height?: number;
		onopen: (intent: WidgetBoardOpenIntent) => void;
		/**
		 * Offers edit mode, and receives each change made in it, once. The board keeps showing
		 * `layouts`: apply the new layout there at once, and put the old one back if saving fails.
		 * There is no edit mode where the host keeps no view state, and in an inline card Edit asks
		 * the host for fullscreen first.
		 */
		onlayout?: (intent: WidgetBoardLayoutIntent) => void;
		/**
		 * Where the reader's last layout change is with the app: `pending` from `onlayout` until it is
		 * saved, then `confirmed` or `failed`. The board's toast and spoken words follow it. Left out,
		 * the board says what happened on screen and nothing about saving.
		 */
		layoutOutcome?: Outcome;
		/** Whether the board is being edited, bindable. It does nothing without `onlayout`. */
		editing?: boolean;
		/**
		 * The app's header, above the board. Its argument draws the Edit button, or in edit mode the
		 * hint, Add widget, Reset and Done. Left out, a board that can be edited shows those by themselves.
		 */
		header?: Snippet<[controls: Snippet]>;
		class?: string;
		/** The rendered element, bindable. */
		ref?: HTMLElement | null;
	}
</script>

<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Plus from '@lucide/svelte/icons/plus';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { plainWebHost, useKneadHost } from '../host/context.svelte.js';
	import Board from '../internal/WidgetBoard.svelte';
	import {
		boardAllocation,
		boardDefaults,
		boardFit,
		boardLayout,
		type BoardAllocation
	} from '../internal/widget-board-host.js';
	import { revealSlot, useBoardDrag } from '../internal/widget-board-drag.svelte.js';
	import {
		addWidget,
		hasRoom,
		hideWidget,
		refusal,
		resizeWidget,
		sameLayout
	} from '../internal/widget-board-edit.js';
	import { createBoardKeys } from '../internal/widget-board-keys.svelte.js';
	import { createBoardMove, type BoardStep } from '../internal/widget-board-move.svelte.js';
	import {
		planWidgetBoard,
		visibleIds,
		type BoardFitInput
	} from '../internal/widget-board-plan.js';
	import * as words from '../internal/widget-board-speech.js';
	import WidgetMenu from '../internal/WidgetMenu.svelte';
	import type { WidgetBoardPreferredSize } from '../internal/widget-board-layout.js';
	import { observeElementCeiling } from '../motion/ceiling.js';
	import { useMotion, type MotionRun } from '../motion/motion.svelte.js';
	import { elementCeiling } from '../motion/policy.js';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import Menu from './Menu.svelte';
	import MenuItem from './MenuItem.svelte';
	import Toast, { type ToastProps } from './Toast.svelte';

	let {
		label,
		widgets,
		defaults,
		layouts,
		changed,
		widget,
		lead,
		leadLabel,
		loading = false,
		bottomSpace = 0,
		height,
		onopen,
		onlayout,
		layoutOutcome,
		editing = $bindable(false),
		header,
		class: className,
		ref = $bindable(null)
	}: WidgetBoardProps = $props();

	const uid = $props.id();
	/** How long "Home reset" offers Undo (EXPERIENCE.md), in milliseconds. */
	const undoFor = 8000;
	const host = useKneadHost();
	const motion = useMotion();
	let root: HTMLElement;
	/** The board itself, under the header. */
	let area = $state<HTMLElement>();
	/** Bumped when the page around the board changes size, which can move it down. */
	let resized = $state(0);
	let allocation = $state.raw<BoardAllocation>();
	let settled = false;

	const items = $derived(new Map(widgets.map((item) => [item.id, item])));
	// Compared by value: an app that rebuilds its layout objects on each data update edits nothing.
	const layoutKey = $derived(
		JSON.stringify([
			boardLayout('wide', defaults, layouts),
			boardLayout('narrow', defaults, layouts),
			changed
		])
	);

	/** A computed length token in pixels; the theme writes px, a density may write rem. */
	function pixels(styles: CSSStyleDeclaration, name: string, rem: number, fallback: number) {
		const raw = styles.getPropertyValue(name).trim();
		const value = parseFloat(raw);
		if (!Number.isFinite(value) || value < 0) return fallback;
		return raw.endsWith('rem') ? value * rem : value;
	}

	function measure(): BoardAllocation | undefined {
		const page = root.ownerDocument.documentElement;
		const view = root.ownerDocument.defaultView;
		if (!view || !area || root.clientWidth === 0) return;
		const rem = parseFloat(view.getComputedStyle(page).fontSize) || 16;
		const styles = view.getComputedStyle(root);
		return boardAllocation({
			width: root.clientWidth,
			// From the top of the page, not of what is scrolled into view.
			top: area.getBoundingClientRect().top - page.getBoundingClientRect().top,
			hostWidth: host.width?.px,
			hostHeight: host.height?.px,
			bottomInset: host.bottomInset,
			bottomSpace,
			height,
			lead: Boolean(lead),
			columnGap: pixels(styles, '--knead-board-column-gap', rem, boardDefaults.columnGap),
			rowGap: pixels(styles, '--knead-board-row-gap', rem, boardDefaults.rowGap),
			stackGap: pixels(styles, '--knead-space-stack-gap', rem, boardDefaults.stackGap),
			textScale: rem / 16
		});
	}

	// The container: the host's size and inset, and the box the page leaves the board.
	$effect.pre(() => {
		void resized;
		if (!root) return;
		const next = measure();
		// The same grid again is no resize: keep the fit, and the levels it was made with.
		if (next && JSON.stringify(next) !== JSON.stringify(untrack(() => allocation)))
			allocation = next;
	});

	// Open, a layout edit and a container resize are the only fit events. Everything else the fit
	// reads (levels above all) is untracked, so data never moves a widget.
	const fit = $derived.by((): BoardFitInput | undefined => {
		void layoutKey;
		const current = allocation;
		if (!current) return;
		return untrack(() =>
			boardFit({ allocation: current, items: widgets, defaults, saved: layouts, changed })
		);
	});

	// A stacked board scrolls with the page, so its last tile has to end clear of the inset too.
	const covered = $derived(
		fit?.form === 'narrow' && height === undefined
			? `${host.bottomInset + bottomSpace}px`
			: undefined
	);

	onMount(() => {
		resized++;
		const { body } = root.ownerDocument;
		const sizes = new ResizeObserver(() => resized++);
		// Whatever sits above the board moves its top without resizing the board or, on a page as
		// tall as its container, the page: a header that wraps, a font that loads, a late banner.
		const watch = () => {
			sizes.observe(root);
			sizes.observe(body);
			for (
				let node: Element | null = area ?? root;
				node && node !== body;
				node = node.parentElement
			)
				for (let above = node.previousElementSibling; above; above = above.previousElementSibling)
					sizes.observe(above);
		};
		const siblings = new MutationObserver(() => {
			resized++;
			watch();
		});
		for (let node = root.parentElement; node; node = node === body ? null : node.parentElement)
			siblings.observe(node, { childList: true });
		watch();
		return () => {
			sizes.disconnect();
			siblings.disconnect();
		};
	});

	// Edit mode. The board only proposes: what it shows after a change is whatever the app sends back
	// in `layouts`. A host that keeps no view state would forget an edit, so there is none there, and
	// an inline card is too small to edit in, so it has to be able to go fullscreen.
	const inCard = $derived(host !== plainWebHost && host.displayMode !== 'fullscreen');
	const editable = $derived(
		Boolean(onlayout) &&
			(host === plainWebHost || host.viewState !== undefined) &&
			(!inCard || (host.can('requestDisplayMode') && host.displayModes.includes('fullscreen')))
	);
	const active = $derived(editable && !inCard && editing);
	const form = $derived(fit?.form);
	const layout = $derived(form && boardLayout(form, defaults, layouts));
	const name = (id: string) => items.get(id)?.label ?? id;
	const slotOf = (id: string) =>
		[...(area?.querySelectorAll<HTMLElement>('[data-board-slot]') ?? [])].find(
			(slot) => slot.dataset.boardSlot === id
		);
	const tileOf = (id: string) => slotOf(id)?.querySelector<HTMLElement>('[data-board-tile]');

	/** What the live region says. A new `turn` is read out even when the words are the same. */
	let said = $state.raw({ text: '', turn: 0 });
	let saying = false;
	function say(text: string) {
		// Two in one update would be heard as the last alone, so they become one.
		said = { text: saying ? `${said.text} ${text}` : text, turn: said.turn + 1 };
		if (saying) return;
		saying = true;
		void tick().then(() => (saying = false));
	}
	const sizesIn = (fit: BoardFitInput) =>
		new Map(planWidgetBoard(fit).tiles.map(({ id, size }) => [id, size]));
	/** The change the app has yet to show, with what the board showed when it was sent. */
	let awaiting = $state.raw<{
		intent: WidgetBoardLayoutIntent;
		step: BoardStep | undefined;
		sizes: ReturnType<typeof sizesIn>;
		key: string;
	}>();

	/** The app's word as a value: a new object with the same words tells nothing new. */
	const told = $derived(
		JSON.stringify(
			layoutOutcome && [
				layoutOutcome.status,
				layoutOutcome.status === 'failed' ? layoutOutcome.reason : layoutOutcome.message
			]
		)
	);
	/** How an earlier change ended, when the last one was sent. It says nothing of that one. */
	let earlier = $state.raw<string>();
	const saving = $derived(told === earlier ? undefined : layoutOutcome);
	/** The failure the reader dismissed. */
	let dismissed = $state.raw<string>();
	$effect.pre(() => {
		const now = told;
		untrack(() => {
			if (earlier !== now) earlier = undefined;
			if (dismissed !== now) dismissed = undefined;
		});
	});
	/** What was last said about saving, while the reader still waits to hear how it ends. */
	let heard: string | undefined;
	function sayWithSaved(text: string) {
		heard = words.savedWords(saving);
		say(words.withSaved(text, saving));
	}

	/** The size last refused, until the next change. */
	let refused = $state.raw<{ id: string; reason: string }>();
	/** The layout the last reset replaced, while its toast may still offer it. */
	let replaced = $state.raw<{ layout: WidgetBoardLayout; id: string | undefined }>();
	let changes = $state(0);
	/** A widget to follow with the keyboard focus once the app has applied its change. */
	let follow: { kind: 'hide' | 'add'; id: string } | undefined;

	/** Every change goes to the app through here, one intent each. */
	function send(intent: WidgetBoardLayoutIntent, step?: BoardStep) {
		if (drag.cancel() || keys.cancel()) say(words.overtakenWords);
		refused = undefined;
		replaced = undefined;
		follow = undefined;
		changes++;
		dismissed = undefined;
		if (saving?.status !== 'pending') heard = undefined;
		earlier = layoutOutcome?.status === 'pending' ? undefined : told;
		awaiting = { intent, step, sizes: fit ? sizesIn(fit) : new Map(), key: layoutKey };
		onlayout?.(intent);
	}
	const move = createBoardMove({
		layout: () => layout,
		commit: (id, next, step) => send({ kind: 'move', id, layout: next }, step),
		kept: (id) => layout && say(words.droppedWords(layout, id, name))
	});

	/** What to say of a change now that the app shows it, or nothing while it doesn't. */
	function shownWords({ intent, step, sizes, key }: NonNullable<typeof awaiting>) {
		if (!fit || !layout || !sameLayout(layout, intent.layout)) return;
		if (intent.kind === 'undo') return words.undoneWords;
		const { id } = intent;
		if (intent.kind === 'reset' || id === undefined) return words.resetWords;
		if (intent.kind === 'hide') return words.hiddenWords(name(id));
		const now = sizesIn(fit);
		const others = words.shrankWords(sizes, now, id, name);
		if (intent.kind === 'add') return words.addedWords(name(id)) + others;
		if (intent.kind === 'move')
			return (
				(step ? words.movedWords(layout, id, name, step) : words.droppedWords(layout, id, name)) +
				others
			);
		const size = now.get(id);
		const short = size !== layout.preferredSizes[id];
		// Asking for the size it already prefers sends the same layout, so only the board can tell.
		if (!size || (short && layoutKey === key)) return;
		return words.resizedWords(name(id), size, short) + others;
	}
	$effect(() => {
		void layoutKey;
		void fit;
		const change = awaiting;
		if (!change) return;
		untrack(() => {
			const text = shownWords(change);
			if (!text) return;
			awaiting = undefined;
			// The reset's toast shows how saving goes, so it is heard too.
			if (change.intent.kind === 'reset') sayWithSaved(text);
			else say(text);
			// A widget changed from the keyboard stays in view.
			void tick().then(() => {
				const slot = focused()?.closest<HTMLElement>('[data-board-slot]');
				if (area && slot && focused()?.matches(':focus-visible')) revealSlot(area, slot, host);
			});
		});
	});

	// A failure is always said, and how a change ended once it was said to be on its way.
	$effect(() => {
		const now = words.savedWords(saving);
		const status = saving?.status;
		untrack(() => {
			if (!status || now === heard || (status !== 'failed' && heard === undefined)) return;
			say(now);
			heard = status === 'confirmed' ? undefined : now;
			if (status === 'failed') awaiting = undefined;
		});
	});

	function resize(id: string, size: WidgetBoardPreferredSize, from: WidgetSize) {
		if (!active || !fit || !layout) return;
		refused = undefined;
		if (from === size && layout.preferredSizes[id] === size)
			return say(words.alreadyWords(name(id), size));
		if (hasRoom(fit, id, size))
			return send({ kind: 'resize', id, layout: resizeWidget(layout, id, size) });
		refused = { id, reason: refusal(fit, id, size, from) };
		say(refused.reason);
		const control = slotOf(id)?.querySelector('[data-board-control="sizes"]');
		if (!control) return;
		const { medium } = motion.values(control);
		motion.play(
			control,
			[0, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
			{ duration: medium, easing: 'ease-in-out' }
		);
	}
	function hide(id: string) {
		if (!active || !layout) return;
		send({ kind: 'hide', id, layout: hideWidget(layout, id) });
		follow = { kind: 'hide', id };
	}
	function add(id: string) {
		if (!active || !layout) return;
		send({ kind: 'add', id, layout: addWidget(layout, id) });
		follow = { kind: 'add', id };
	}
	function reset() {
		if (!active || !layout) return;
		const before = { layout, id: changed };
		send({
			kind: 'reset',
			id: undefined,
			layout: boardLayout(layout.formFactor, defaults, undefined)
		});
		replaced = before;
	}
	function undo() {
		if (!replaced) return;
		const { id, layout } = replaced;
		send({ kind: 'undo', id, layout });
		void tick().then(() => {
			if (!focused()) (resetButton ?? editButton)?.focus({ preventScroll: true });
		});
	}

	/** Offered only once the app shows the default, and gone if the app puts another layout there. */
	const undoable = $derived.by(() => {
		if (!replaced) return false;
		const { formFactor } = replaced.layout;
		const home = boardLayout(formFactor, defaults, undefined);
		return sameLayout(boardLayout(formFactor, defaults, layouts), home);
	});
	/** A reset, with how saving it goes when the app says, or any change that couldn't be saved. */
	const toasts = $derived.by((): ToastProps['records'] => {
		const id = `${uid}-change-${changes}`;
		const action = undoable ? { label: 'Undo' } : undefined;
		if (saving?.status === 'failed')
			return dismissed === told
				? []
				: [{ id, title: words.notSavedTitle, outcome: saving, action }];
		if (!undoable) return [];
		return [{ id, title: 'Home reset', outcome: saving, durationMs: undoFor, action }];
	});
	function dismiss() {
		replaced = undefined;
		if (saving?.status === 'failed') dismissed = told;
	}

	// The button pressed to hide a widget goes with it, and so may the menu that added one.
	$effect(() => {
		void layoutKey;
		untrack(() => {
			if (!follow || !layout) return;
			const { kind, id } = follow;
			if (layout.hidden.includes(id) !== (kind === 'hide')) return;
			follow = undefined;
			void tick().then(() => {
				const now = focused();
				if (now && !area?.contains(now)) return;
				const target = addMenu?.querySelector('button') ?? tileOf(id);
				target?.focus({ preventScroll: kind === 'hide' });
			});
		});
	});

	/** Edit: at once where there is room for it, or once the host has made some. */
	let asking = $state(false);
	let cramped = $state(false);
	async function edit() {
		if (!inCard) {
			editing = true;
			return;
		}
		if (asking) return;
		asking = true;
		cramped = false;
		const mode = await host.requestDisplayMode('fullscreen');
		asking = false;
		if (mode === 'fullscreen') editing = true;
		else cramped = true;
	}
	/** The fit a proposed layout would have once the app applied it. */
	const fitted = (current: BoardAllocation, layout: WidgetBoardLayout, id: string | undefined) =>
		boardFit({
			allocation: current,
			items: widgets,
			defaults,
			saved: { ...layouts, [current.form]: layout },
			changed: id
		});
	/** The fit on screen. Each new place proposed is fitted as the drop would be. */
	const shown = $derived.by(() => {
		const layout = move.proposed;
		const current = allocation;
		if (!fit || !current || !layout || layout.formFactor !== current.form) return fit;
		return untrack(() => fitted(current, layout, move.id));
	});
	/** What asked for edit mode, when it wasn't Edit or the app. */
	let entry: 'press' | 'menu' | 'change' | undefined;
	const cancelMove = () => {
		const id = move.id;
		if (!drag.cancel() && !keys.cancel()) return false;
		if (id !== undefined) say(words.cancelledWords(name(id)));
		return true;
	};
	const keys = createBoardKeys({
		move,
		area: () => area,
		layout: () => layout,
		fitted: (layout, id) => fitted(allocation!, layout, id),
		onpick: (id) => {
			if (layout) say(words.pickedUpWords(layout, id, name));
			reveal(id);
		},
		onmove: (id, direction) => {
			const place = move.proposed ?? layout;
			if (place) say(words.movedWords(place, id, name, direction));
			reveal(id);
		},
		onedge: (id, direction) => {
			const start = area && getComputedStyle(area).direction === 'rtl' ? 'right' : 'left';
			const blocked = direction === (form === 'narrow' ? 'up' : start);
			say(words.edgeWords(name(id), direction, lead && blocked ? leadLabel : undefined));
		},
		onsize: (id, size) => fit && resize(id, size, sizesIn(fit).get(id) ?? size),
		onhide: hide
	});
	const reveal = (id: string) =>
		void tick().then(() => {
			const slot = slotOf(id);
			if (area && slot) revealSlot(area, slot, host);
		});
	// A press anywhere, or focus going elsewhere, puts back a widget the keyboard holds.
	$effect(() => {
		if (keys.held === undefined || !area) return;
		const stop = new AbortController();
		const { signal } = stop;
		const { ownerDocument: page } = area;
		const back = () => void cancelMove();
		page.defaultView?.addEventListener('pointerdown', back, { capture: true, signal });
		area.addEventListener(
			'focusout',
			() =>
				void tick().then(() => {
					const { held } = keys;
					// Leaving the window keeps the focus here.
					if (held !== undefined && !tileOf(held)?.contains(page.activeElement)) back();
				}),
			{ signal }
		);
		return () => stop.abort();
	});

	/** The widget the context menu is for; kept after it closes, for where focus goes. */
	let menu = $state.raw<{
		id: string;
		anchor: { getBoundingClientRect: () => DOMRect };
		opener: HTMLElement | undefined;
	}>();
	let menuOpen = $state(false);
	const menuTarget = $derived.by(() => {
		if (!menu || !layout || !fit) return;
		const visible = visibleIds(layout);
		const at = visible.indexOf(menu.id);
		const size = sizesIn(fit).get(menu.id);
		if (at < 0 || !size) return;
		return { name: name(menu.id), size, first: at === 0, last: at === visible.length - 1 };
	});
	/** Only where the board can be edited: every item in the menu is an edit. */
	function openMenu(id: string, at?: { x: number; y: number }): boolean {
		if (!editable || inCard || !fit || loading) return false;
		cancelMove();
		const from = focused();
		const slot = slotOf(id);
		menu = {
			id,
			opener: from && slot?.contains(from) ? from : undefined,
			anchor: {
				getBoundingClientRect: () => {
					if (at) return new DOMRect(at.x, at.y, 0, 0);
					const box = slotOf(id)?.getBoundingClientRect();
					return box ? new DOMRect(box.x + 24, box.y + 24, 0, 0) : new DOMRect();
				}
			}
		};
		menuOpen = true;
		return true;
	}
	/** Back to the widget. One the menu has just hidden leaves Add widget to go to. */
	function leaveMenu() {
		const { id, opener } = menu!;
		void tick().then(() => {
			const now = focused();
			if (now && !now.closest('[role="menu"]')) return;
			const target =
				(opener?.isConnected ? opener : tileOf(id)) ??
				addMenu?.querySelector('button') ??
				area?.querySelector<HTMLElement>('[data-board-tile]') ??
				doneButton ??
				editButton;
			target?.focus({ preventScroll: true });
		});
	}
	/** Each choice lands in edit mode, where what it did shows and can be taken back. */
	function choose(change?: (id: string) => void) {
		if (!menu) return;
		if (!active) {
			entry = change ? 'change' : 'menu';
			if (change) say('Editing home.');
			editing = true;
		}
		change?.(menu.id);
	}
	function moveBy(id: string, step: BoardStep) {
		if (!active || !layout) return;
		const visible = visibleIds(layout);
		const target = visible[visible.indexOf(id) + (step === 'later' ? 1 : -1)];
		if (target === undefined || !move.pick(id)) return;
		move.to(target);
		move.drop(step);
	}

	const drag = useBoardDrag({
		motion,
		host,
		move,
		fit: () => shown,
		area: () => area,
		enabled: () => editable && !inCard && Boolean(fit) && !loading,
		editing: () => active,
		covered: () => adding || menuOpen || keys.held !== undefined,
		onenter: () => {
			entry = 'press';
			editing = true;
		},
		onleave: () => (editing = false),
		onback: (id) => say(words.cancelledWords(name(id))),
		onmenu: openMenu
	});

	// A layout from the app, or another form factor, ends a move that began on the old one.
	$effect.pre(() => {
		void layoutKey;
		void form;
		untrack(() => {
			if (drag.cancel() || keys.cancel()) say(words.overtakenWords);
			refused = undefined;
			// What the menu offers may no longer be there.
			if (menuOpen) leaveMenu();
			menuOpen = false;
		});
	});

	/** The page may hold the board still where the policy alone would let it move. */
	let ceiling = $state<ResolvedMotion>('full');
	$effect(() => {
		ceiling = elementCeiling(root);
		return observeElementCeiling(root, (next) => (ceiling = next));
	});
	const still = $derived(!motion.allowed || ceiling !== 'full');

	// Every widget but the one held jiggles, and a reflow never restarts the others.
	const jiggles = new Map<HTMLElement, MotionRun | undefined>();
	$effect(() => {
		void shown;
		const held = drag.lifted?.id ?? keys.held;
		const bodies = [...(area?.querySelectorAll<HTMLElement>('[data-board-body]') ?? [])];
		const moving = new Set(
			active && !still
				? bodies.filter((body) => body.parentElement?.dataset.boardSlot !== held)
				: []
		);
		for (const [body, run] of jiggles) {
			if (moving.has(body)) continue;
			run?.stop();
			jiggles.delete(body);
		}
		untrack(() =>
			bodies.forEach((body, index) => {
				if (moving.has(body) && !jiggles.has(body)) jiggles.set(body, motion.jiggle(body, index));
			})
		);
	});

	const appear: Attachment<HTMLElement> = (node) =>
		untrack(() => {
			const { medium, ease } = motion.values(node);
			motion.play(node, [{ opacity: 0 }, { opacity: 1 }], { duration: medium, easing: ease });
		});

	const hint = $derived(
		['Drag to move', 'pick S, M or L', lead && leadLabel && `${leadLabel} stays first`]
			.filter(Boolean)
			.join(' · ')
	);
	let adding = $state(false);
	let editButton = $state<HTMLElement | null>(null);
	let doneButton = $state<HTMLElement | null>(null);
	let resetButton = $state<HTMLElement | null>(null);
	let addMenu = $state<HTMLElement | null>(null);
	let returnTo: HTMLElement | undefined;
	const focused = () => {
		const element = root?.ownerDocument.activeElement;
		return element instanceof HTMLElement && element !== root.ownerDocument.body
			? element
			: undefined;
	};

	/** From the keyboard, focus goes to the first widget; a long-press leaves it where it is. */
	function entered() {
		const opener = focused();
		const by = entry;
		entry = undefined;
		if (by !== 'change') say(words.editingWords(lead && leadLabel));
		returnTo = by ? undefined : opener;
		if (by || !opener || area?.contains(opener)) return;
		const byKeyboard = opener.matches(':focus-visible');
		const own = opener === editButton;
		void tick().then(() => {
			if (byKeyboard) {
				const first = area?.querySelector<HTMLElement>('[data-board-tile]');
				first?.focus({ preventScroll: true });
				if (first?.dataset.boardTile) reveal(first.dataset.boardTile);
			}
			// The button pressed has just gone, so its place in the Tab order goes to Done.
			else if (own) doneButton?.focus({ preventScroll: true });
		});
	}
	/** Back to the control that entered, unless the reader has gone on to something else. */
	function left() {
		drag.cancel();
		keys.cancel();
		sayWithSaved(words.doneWords);
		// It may be the host that ended it, by going back to a card or dropping its view state.
		editing = false;
		adding = false;
		menuOpen = false;
		refused = undefined;
		const opener = returnTo;
		returnTo = undefined;
		void tick().then(() => {
			const now = focused();
			if (now?.isConnected && !(area?.contains(now) && !now.closest('[data-board-lead]'))) return;
			(opener?.isConnected ? opener : editButton)?.focus({ preventScroll: true });
		});
	}
	let was = false;
	$effect.pre(() => {
		if (active === was) return;
		was = active;
		untrack(active ? entered : left);
	});

	// A drag downwards must not close the app around the board, for as long as widgets can be dragged.
	$effect(() => {
		if (!active) return;
		// Untracked: the host's report changes on every save, and must not let go of the swipes.
		return untrack(() => host.holdSwipes?.());
	});

	// Escape puts a held widget back, or else leaves edit mode; so does the host hiding the page.
	$effect(() => {
		if (!active) return;
		const { ownerDocument: page } = root;
		const stop = new AbortController();
		page.defaultView?.addEventListener(
			'keydown',
			(event) => {
				if (event.key !== 'Escape' || event.isComposing) return;
				// An open dialog or menu closes itself first, the board's own even before focus is in it.
				if (move.id === undefined && menuOpen) return;
				const layer =
					event.target instanceof Element &&
					event.target.closest('[role$="dialog"], [role="menu"], [role="listbox"]');
				if (move.id === undefined && layer && !layer.contains(root)) return;
				event.preventDefault();
				event.stopPropagation();
				if (!cancelMove()) editing = false;
			},
			{ capture: true, signal: stop.signal }
		);
		page.addEventListener(
			'visibilitychange',
			() => {
				if (page.hidden) editing = false;
			},
			{ signal: stop.signal }
		);
		return () => stop.abort();
	});

	// The first real content settles in once, tile after tile; reduced is one quick fade together.
	$effect(() => {
		if (!fit || loading || settled) return;
		settled = true;
		untrack(() => {
			const { slow, stagger, springCss } = motion.values(root);
			root.querySelectorAll('[data-board-tile], [data-board-overflow]').forEach((tile, index) =>
				motion.play(
					tile,
					[
						{ opacity: 0, transform: 'translateY(12px)' },
						{ opacity: 1, transform: 'none' }
					],
					{ duration: slow, easing: springCss, delay: index * stagger }
				)
			);
		});
	});
</script>

{#snippet controls()}
	{#if editable}
		<div class="controls" class:active data-part="edit-controls">
			{#if active}
				<span class="hint" data-part="edit-hint" {@attach appear}>{hint}</span>
				{#if layout?.hidden.length}
					<Menu
						label="Add widget"
						variant="quiet"
						align="end"
						bind:open={adding}
						bind:ref={addMenu}
					>
						{#snippet trigger()}<Icon icon={Plus} size={16} />Add widget{/snippet}
						{#each layout.hidden as id (id)}
							<MenuItem onSelect={() => add(id)}>{items.get(id)?.label ?? id}</MenuItem>
						{/each}
					</Menu>
				{/if}
				<Button bind:ref={resetButton} variant="quiet" icon={RotateCcw} onclick={reset}
					>Reset</Button
				>
				<Button bind:ref={doneButton} variant="primary" onclick={() => (editing = false)}
					>Done</Button
				>
			{:else}
				{#if cramped && inCard}
					<span class="hint" role="status">Couldn’t open full screen to edit.</span>
				{/if}
				<Button
					bind:ref={editButton}
					variant="quiet"
					icon={LayoutGrid}
					aria-label="Edit home: move and resize widgets"
					disabled={loading || !fit}
					busy={asking}
					onclick={edit}>Edit</Button
				>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet region()}
	{@render lead?.({ editing: active, folded: active && form === 'narrow' })}
{/snippet}

{#snippet summary(id: string, size: WidgetSize)}
	{@const item = items.get(id)}
	{#if loading}
		{#if size !== 'H'}<span class="placeholder" data-part="placeholder"></span>{/if}
	{:else if item}
		{@render widget(item, size)}
	{/if}
{/snippet}

<div
	bind:this={
		() => root,
		(element) => {
			root = element;
			ref = element;
		}
	}
	class={['widget-board', className]}
	data-knead="widget-board"
	data-form={fit?.form}
	data-editing={active || undefined}
	data-columns={fit?.form === 'wide' ? fit.allocation.columns : undefined}
	data-rows={fit?.form === 'wide' ? fit.allocation.rows : undefined}
	aria-busy={loading || !fit}
	style:padding-block-end={covered}
>
	{#if header}
		{@render header(controls)}
	{:else if editable}
		<div class="toolbar">{@render controls()}</div>
	{/if}
	<div
		class="area"
		class:editable
		class:lifting={drag.lifted}
		bind:this={area}
		{@attach editable && drag.attach}
	>
		{#if shown}
			<Board
				fit={shown}
				{label}
				{name}
				{summary}
				lead={lead ? region : undefined}
				edit={{
					editing: active,
					still,
					lifted: drag.lifted,
					landing: drag.landing,
					order: drag.order ?? keys.order,
					held: keys.held,
					refused,
					onsize: resize,
					onhide: hide,
					onpress: keys.press,
					onkey: keys.key,
					appear
				}}
				{onopen}
				managed
			/>
		{:else}
			<!-- The server, and the moment before the container is measured: the frame, held still. -->
			<section class="frame" class:led={Boolean(lead)} aria-label={label}>
				{#if lead}<div class="slot lead"></div>{/if}
				{#each boardLayout('wide', defaults, layouts).order as id (id)}
					{#if !boardLayout('wide', defaults, layouts).hidden.includes(id)}
						<div class="slot">
							<strong>{items.get(id)?.label ?? id}</strong>
							<span class="placeholder" data-part="placeholder"></span>
						</div>
					{/if}
				{/each}
			</section>
		{/if}
	</div>
	{#if editable}
		<WidgetMenu
			bind:open={menuOpen}
			target={menuTarget}
			anchor={menu?.anchor}
			origin={ref}
			editing={active}
			onclosefocus={leaveMenu}
			onedit={() => choose()}
			onsize={(size) => choose((id) => menuTarget && resize(id, size, menuTarget.size))}
			onmove={(step) => choose((id) => moveBy(id, step))}
			onhide={() => choose(hide)}
		/>
		<div class="said" role="status" data-part="announcements">
			{#key said.turn}<span>{said.text}</span>{/key}
		</div>
		<Toast
			announce={false}
			records={toasts}
			label="Home changes"
			onAction={undo}
			onDismiss={dismiss}
		/>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.widget-board {
			/* The board is as wide as its place on the page, never as wide as its own tiles. */
			contain: inline-size;
			inline-size: 100%;
			min-inline-size: 0;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
		}
		/* Only the frame needs a container, and one around the tiles could trap a held widget. */
		.area:has(> .frame) {
			container-type: inline-size;
		}
		.editable :global([data-board-tile]) {
			-webkit-user-select: none;
			user-select: none;
			-webkit-touch-callout: none;
		}
		.lifting {
			cursor: grabbing;
		}
		.toolbar {
			margin-block-end: var(--knead-space-4, 1rem);
		}
		.controls {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: flex-end;
			gap: var(--knead-space-3, 0.75rem);
			min-block-size: var(--knead-control-size, 2.75rem);
		}
		/* Beside a title the hint gives way, so the header keeps its height and the board its rows. */
		.controls.active {
			flex: 1 1 0;
			min-inline-size: min(100%, 27rem);
		}
		.hint {
			flex: 1 1 8rem;
			min-inline-size: 0;
			text-align: end;
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: 1.3;
		}
		.placeholder {
			display: block;
			flex: 1;
			min-block-size: 1.5rem;
			margin-block-start: var(--knead-space-2, 0.5rem);
			border-radius: var(--knead-radius-inner, 8px);
			background-color: var(--knead-surface-sunk, var(--knead-surface-muted, #e9e4dc));
		}
		.said {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.frame {
			display: grid;
			gap: var(--knead-space-stack-gap, 14px);
		}
		.slot {
			box-sizing: border-box;
			display: flex;
			flex-direction: column;
			min-block-size: 9rem;
			padding: var(--knead-space-widget-pad-compact-block, 1rem)
				var(--knead-space-widget-pad-compact-inline, 1rem);
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-container, 1rem);
			background-color: var(--knead-surface-resting, Canvas);
		}
		.slot strong {
			color: var(--knead-text-secondary, var(--knead-text-muted, inherit));
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			letter-spacing: var(--knead-type-label-tracking, 0.08em);
			line-height: 1.4;
			text-transform: uppercase;
		}
		@container (min-inline-size: 48rem) {
			.frame {
				grid-template-columns: repeat(2, minmax(0, 1fr));
				gap: var(--knead-board-row-gap, 20px) var(--knead-board-column-gap, 24px);
			}
			.led {
				grid-template-columns: repeat(3, minmax(0, 1fr));
			}
			.led .lead {
				grid-row: 1 / span 3;
			}
		}
		@media (forced-colors: active) {
			.placeholder {
				border: 1px dashed CanvasText;
				background: Canvas;
			}
		}
	}
</style>
