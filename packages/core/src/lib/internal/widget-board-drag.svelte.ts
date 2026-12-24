// The pointer side of edit mode: the long-press that enters it, the drag that moves a widget, and
// the tap on empty desk that leaves it. The pointer is the input, so the picked-up widget follows it
// under every motion policy; only the lift, the slides and the landing are motion. Every place it
// proposes goes through the board's one move (widget-board-move.svelte.ts). The slides and size changes
// below play for every change of the board's fit in edit mode, whatever made it.
import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { KneadHostPort } from '../host/port.js';
import type { KneadMotion } from '../motion/motion.svelte.js';
import { createReflow } from '../motion/reflow.js';
import { boxAt, createDwell, edgeScroll, editDefaults } from './widget-board-edit.js';
import type { BoardMove } from './widget-board-move.svelte.js';
import type { BoardFitInput } from './widget-board-plan.js';

export interface BoardDragOptions {
	motion: KneadMotion;
	host: KneadHostPort;
	move: BoardMove;
	/** The fit on screen, proposals included. */
	fit: () => BoardFitInput | undefined;
	/** The element around the board, which stays put while the tiles move. */
	area: () => HTMLElement | undefined;
	/** Whether the board can be edited now. */
	enabled: () => boolean;
	editing: () => boolean;
	/** Whether something is open over the board that a press outside it closes first. */
	covered: () => boolean;
	/** A long-press asks for edit mode. */
	onenter: () => void;
	/** A tap on empty desk asks to leave it. */
	onleave: () => void;
	/** The pointer put a held widget back: it was let go over the lead, or it was lost. */
	onback: (id: string) => void;
	/**
	 * Asks for a widget's menu, at a point on the screen or, from the keyboard, at the widget. Says
	 * whether there is one.
	 */
	onmenu: (id: string, at?: { x: number; y: number }) => boolean;
}

export interface BoardDrag {
	/** The widget following the pointer, and the height its slot keeps meanwhile. */
	readonly lifted: { readonly id: string; readonly height: number } | undefined;
	/** The widget still sliding into its slot. */
	readonly landing: string | undefined;
	/**
	 * The order the tiles keep in the document from the pickup until the landing is over. Moving an
	 * element in the document would cut its transitions short, so that waits until all is still.
	 */
	readonly order: readonly string[] | undefined;
	/** For the element `area` returns. */
	readonly attach: Attachment<HTMLElement>;
	/** Puts a picked-up widget back and ends any press. Says whether one was picked up. */
	cancel(): boolean;
}

interface Press {
	readonly pointer: number;
	readonly mouse: boolean;
	readonly slot: HTMLElement;
	readonly id: string;
	readonly start: { readonly x: number; readonly y: number };
	/** How far it moves before it lifts a widget. */
	readonly threshold: number;
	at: { x: number; y: number };
	/** The pointer has left the place it was picked up. */
	moved: boolean;
	timer?: ReturnType<typeof setTimeout>;
}

/** The lead region, which is never a target. No widget id has surrounding spaces. */
const lead = ' lead ';
const controls = 'button, a[href], input, select, textarea, [role="button"], [data-board-control]';

/** The element that scrolls the stacked board, and its edges on the screen. */
function scroller(area: HTMLElement, host: KneadHostPort) {
	const view = area.ownerDocument.defaultView!;
	for (let node = area.parentElement; node; node = node.parentElement) {
		if (node.scrollHeight <= node.clientHeight || node === area.ownerDocument.body) continue;
		if (!/auto|scroll/.test(view.getComputedStyle(node).overflowY)) continue;
		const box = node.getBoundingClientRect();
		return { element: node as Element, top: box.top, bottom: box.bottom };
	}
	const page = area.ownerDocument.scrollingElement ?? area.ownerDocument.documentElement;
	// What the host covers at the bottom isn't an edge the reader can reach.
	return { element: page, top: 0, bottom: page.clientHeight - host.bottomInset };
}

/** Scrolls just far enough to show where a widget rests, with the controls on its edges. */
export function revealSlot(area: HTMLElement, slot: HTMLElement, host: KneadHostPort) {
	const board = slot.offsetParent;
	if (!board) return;
	const { element, top, bottom } = scroller(area, host);
	// The size control hangs 22px below a widget. A sliding slot is measured where it will rest.
	const room = 28;
	const start = board.getBoundingClientRect().top + slot.offsetTop - room;
	const end = start + slot.offsetHeight + 2 * room;
	const by = start < top ? start - top : Math.max(0, Math.min(end - bottom, start - top));
	if (by) element.scrollTo({ top: element.scrollTop + by, behavior: 'instant' });
}

export function useBoardDrag(options: BoardDragOptions): BoardDrag {
	const { motion, host, move } = options;
	const reflow = createReflow(motion);
	let lifted = $state.raw<{ id: string; height: number }>();
	let landing = $state.raw<string>();
	let order = $state.raw<readonly string[]>();
	let press: Press | undefined;
	let desk: { pointer: number; x: number; y: number } | undefined;
	/** The click a drag's release may send isn't a press on whatever is under it. */
	let swallow = false;
	let frame = 0;
	let frameTime: number | undefined;
	let dwell = createDwell(0);
	/** Where in the widget the pointer holds it, as a share of its size. */
	let grip = { x: 0, y: 0 };
	/** What keeps the picked-up widget under the pointer. */
	let shift = { x: 0, y: 0 };
	let landingFrom: { x: number; y: number } | undefined;
	let scrolled = 0;

	const boardOf = () => options.area()?.querySelector<HTMLElement>('[data-board]') ?? undefined;
	const slotsOf = () => [
		...(options.area()?.querySelectorAll<HTMLElement>('[data-board-slot]') ?? [])
	];
	const slotOf = (id: string) => slotsOf().find((slot) => slot.dataset.boardSlot === id);
	const bodyOf = (slot: HTMLElement | undefined) =>
		slot?.querySelector<HTMLElement>('[data-board-body]') ?? undefined;
	const contentOf = (slot: HTMLElement) =>
		slot.querySelector<HTMLElement>('[data-board-content]') ?? undefined;
	const far = (from: { x: number; y: number }, event: PointerEvent) =>
		Math.hypot(event.clientX - from.x, event.clientY - from.y);

	/** The picked-up widget's top left corner on the screen, before it is scaled. */
	function corner(slot: HTMLElement) {
		const { at } = press!;
		return { x: at.x - grip.x * slot.offsetWidth, y: at.y - grip.y * slot.offsetHeight };
	}

	/**
	 * Puts the picked-up widget under the pointer. It corrects from where the widget is now, so it
	 * holds through a scroll, a reflow and an app's transformed page.
	 */
	function place() {
		const slot = lifted && slotOf(lifted.id);
		const body = bodyOf(slot);
		if (!slot || !body || !press) return;
		const { offsetWidth: width, offsetHeight: height } = slot;
		body.style.width = `${width}px`;
		body.style.height = `${height}px`;
		const want = corner(slot);
		const box = body.getBoundingClientRect();
		shift.x += want.x + width / 2 - (box.x + box.width / 2);
		shift.y += want.y + height / 2 - (box.y + box.height / 2);
		body.style.translate = `${shift.x}px ${shift.y}px`;
	}

	/** What the pointer is over: another widget, the lead, or nothing that counts. */
	function under(): string | undefined {
		const board = boardOf();
		if (!board || !press || !lifted) return;
		const base = board.getBoundingClientRect();
		const box = (id: string, element: HTMLElement) => ({
			id,
			x: element.offsetLeft,
			y: element.offsetTop,
			width: element.offsetWidth,
			height: element.offsetHeight
		});
		const boxes = slotsOf().map((slot) => box(slot.dataset.boardSlot!, slot));
		const region = board.querySelector<HTMLElement>('[data-board-lead]');
		if (region) boxes.push(box(lead, region));
		const id = boxAt(boxes, press.at.x - base.x, press.at.y - base.y);
		return id === lifted.id ? undefined : id;
	}

	function aim(now: number) {
		const target = dwell.at(under(), now);
		// Over the lead it goes back to where it came from, which is what a drop there would do.
		if (target !== undefined && move.to(target === lead ? undefined : target))
			host.haptic('selection');
	}

	function scrollAtEdge(elapsed: number) {
		const area = options.area();
		if (!area || !press?.moved || options.fit()?.form !== 'narrow') return;
		const { element, top, bottom } = scroller(area, host);
		const speed = edgeScroll(press.at.y, top, bottom);
		if (!speed) {
			scrolled = 0;
			return;
		}
		scrolled += (speed * elapsed) / 1000;
		const whole = Math.trunc(scrolled);
		scrolled -= whole;
		if (whole) element.scrollTo({ top: element.scrollTop + whole, behavior: 'instant' });
	}

	/** Follows the pointer, the page's scroll and the dwell until the widget is let go. */
	function step(now: number) {
		if (!lifted) return;
		scrollAtEdge(Math.min(50, now - (frameTime ?? now)));
		frameTime = now;
		place();
		aim(now);
		frame = requestAnimationFrame(step);
	}

	function lift(from: { x: number; y: number }): boolean {
		if (!press || !press.slot.isConnected || !move.pick(press.id)) return false;
		const { slot, id } = press;
		clearTimeout(press.timer);
		const box = slot.getBoundingClientRect();
		grip = { x: (from.x - box.x) / box.width, y: (from.y - box.y) / box.height };
		// A slot still sliding would carry its widget along.
		reflow.settle(slot);
		shift = { x: 0, y: 0 };
		scrolled = 0;
		dwell = createDwell(motion.values(slot).reflowDwell, lead);
		order ??= slotsOf().map((each) => each.dataset.boardSlot!);
		lifted = { id, height: slot.offsetHeight };
		swallow = true;
		try {
			// A mouse that leaves the frame still moves the widget, and still lets it go.
			options.area()?.setPointerCapture(press.pointer);
		} catch {
			// The pointer has already gone; its cancel ends the press.
		}
		frameTime = undefined;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(step);
		host.haptic('medium');
		return true;
	}

	/** The pointer itself put the widget back, so nobody else can say so. */
	function giveBack() {
		const id = lifted?.id;
		if (end('cancel') && id !== undefined) options.onback(id);
	}

	/** Ends the press, and with a picked-up widget the move. */
	function end(how: 'drop' | 'cancel'): boolean {
		const ending = press;
		if (!ending) return false;
		clearTimeout(ending.timer);
		cancelAnimationFrame(frame);
		const held = lifted;
		if (held) {
			const slot = slotOf(held.id);
			const body = bodyOf(slot);
			landingFrom = slot && corner(slot);
			landing = held.id;
			for (const name of ['width', 'height', 'translate']) body?.style.removeProperty(name);
		}
		press = undefined;
		lifted = undefined;
		const area = options.area();
		if (area?.hasPointerCapture(ending.pointer)) area.releasePointerCapture(ending.pointer);
		if (!held) return false;
		if (how === 'drop') {
			host.haptic('light');
			move.drop();
		} else move.cancel();
		return true;
	}

	function landed() {
		landing = undefined;
		if (!lifted) order = undefined;
	}

	function onpointerdown(event: PointerEvent) {
		// On a Mac a click with Control held asks for the menu.
		if (press || !options.enabled() || event.button !== 0 || event.ctrlKey || !event.isPrimary)
			return;
		if (!(event.target instanceof Element)) return;
		const slot = event.target.closest<HTMLElement>('[data-board-slot]');
		if (!slot) return;
		// A press on a widget's own edit control is the control's.
		const control = event.target.closest(controls);
		if (control && !control.hasAttribute('data-board-tile')) return;
		const start = { x: event.clientX, y: event.clientY };
		const { dragThreshold, longPress } = motion.values(slot);
		press = {
			pointer: event.pointerId,
			mouse: event.pointerType === 'mouse',
			slot,
			id: slot.dataset.boardSlot!,
			start,
			threshold: dragThreshold,
			at: start,
			moved: false
		};
		if (options.editing()) return;
		press.timer = setTimeout(() => {
			if (!press) return;
			if (!lift(press.at)) return void end('cancel');
			options.onenter();
		}, longPress);
	}

	function onpointermove(event: PointerEvent) {
		if (desk?.pointer === event.pointerId && far(desk, event) > editDefaults.pressSlop)
			desk = undefined;
		if (event.pointerId !== press?.pointer) return;
		// No button down: a mouse whose release never reached the page.
		if (press.mouse && event.buttons === 0) return giveBack();
		press.at = { x: event.clientX, y: event.clientY };
		if (far(press.start, event) >= press.threshold) press.moved = true;
		if (!lifted && !options.editing()) {
			// It was a scroll, or a drag of something else.
			if (far(press.start, event) > editDefaults.pressSlop) end('cancel');
			return;
		}
		if (!lifted && (!press.moved || !lift(press.start))) return;
		place();
	}

	function onpointerup(event: PointerEvent) {
		if (desk?.pointer === event.pointerId) {
			desk = undefined;
			options.onleave();
		}
		if (event.pointerId !== press?.pointer) return;
		if (!lifted) return void end('cancel');
		press.at = { x: event.clientX, y: event.clientY };
		place();
		if (under() === lead) return giveBack();
		// A mouse held still asks for the widget's menu, as a right-click does.
		if (press.mouse && !press.moved && !move.proposed) {
			const { id, at } = press;
			end('cancel');
			options.onmenu(id, at);
			return;
		}
		end('drop');
	}

	function interrupted(event: PointerEvent) {
		if (desk?.pointer === event.pointerId) desk = undefined;
		if (event.pointerId === press?.pointer) giveBack();
	}
	/** Capture that goes while the widget is still held was taken away. */
	function onlostcapture(event: PointerEvent) {
		if (event.target === options.area()) interrupted(event);
	}

	/** Empty desk: the board between its widgets, or the plain page around it. */
	function isDesk(target: EventTarget | null): boolean {
		const area = options.area();
		if (!area || !(target instanceof Element)) return false;
		if (target.contains(area)) return true;
		return (
			area.contains(target) &&
			!target.closest('[data-board-slot], [data-board-lead], [data-board-overflow]')
		);
	}

	const slotIdAt = (target: EventTarget | null) =>
		target instanceof Element
			? target.closest<HTMLElement>('[data-board-slot]')?.dataset.boardSlot
			: undefined;
	/** The menu key went down and no contextmenu event has answered it yet. */
	let menuKey = false;

	const attach: Attachment<HTMLElement> = (area) => {
		const view = area.ownerDocument.defaultView!;
		const stop = new AbortController();
		const { signal } = stop;
		area.addEventListener('pointerdown', onpointerdown, { signal });
		// Once a finger has picked a widget up, the browser must not start scrolling with it. Only a
		// listener that was there when the touch began can stop that.
		area.addEventListener(
			'touchmove',
			(event) => {
				if ((lifted || (press && options.editing())) && event.cancelable) event.preventDefault();
			},
			{ passive: false, signal }
		);
		// A held finger or pen asks for the browser's own menu at about the same moment.
		area.addEventListener(
			'contextmenu',
			(event) => {
				menuKey = false;
				if (press) return event.preventDefault();
				const id = slotIdAt(event.target);
				if (!id) return;
				const { button, ctrlKey, clientX: x, clientY: y } = event;
				// The menu key and Shift+F10 send it too, with no button.
				if (options.onmenu(id, button === 2 || ctrlKey ? { x, y } : undefined))
					event.preventDefault();
			},
			{ signal }
		);
		// Safari sends no contextmenu for the menu key or Shift+F10. Where none has come by the time
		// the key is up, the key asks for the menu itself.
		area.addEventListener(
			'keydown',
			(event) => {
				menuKey = event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
			},
			{ signal }
		);
		area.addEventListener(
			'keyup',
			(event) => {
				if (!menuKey || (event.key !== 'ContextMenu' && event.key !== 'F10')) return;
				const id = slotIdAt(event.target);
				// Windows sends it right after this event.
				setTimeout(() => {
					if (!menuKey || signal.aborted) return;
					menuKey = false;
					if (!id || press || !options.onmenu(id)) return;
					// One that comes after all must not put the browser's own menu over this one.
					const late = new AbortController();
					setTimeout(() => late.abort(), 300);
					view.addEventListener('contextmenu', (event) => event.preventDefault(), {
						capture: true,
						once: true,
						signal: late.signal
					});
				});
			},
			{ signal }
		);
		view.addEventListener(
			'pointerdown',
			(event) => {
				swallow = false;
				desk =
					options.editing() &&
					!options.covered() &&
					!press &&
					event.button === 0 &&
					event.isPrimary &&
					isDesk(event.target)
						? { pointer: event.pointerId, x: event.clientX, y: event.clientY }
						: undefined;
			},
			{ capture: true, signal }
		);
		view.addEventListener(
			'click',
			(event) => {
				// A click from the keyboard or from code has no detail, and is never the drag's.
				if (!swallow || event.detail === 0) return;
				swallow = false;
				event.preventDefault();
				event.stopPropagation();
			},
			{ capture: true, signal }
		);
		view.addEventListener('pointermove', onpointermove, { signal });
		view.addEventListener('pointerup', onpointerup, { signal });
		view.addEventListener('pointercancel', interrupted, { signal });
		view.addEventListener('lostpointercapture', onlostcapture, { signal });
		return () => {
			stop.abort();
			untrack(() => end('cancel'));
		};
	};

	// The slides. The first effect reads the slots before the DOM changes, the second plays after.
	let last: { allocation: unknown; editing: boolean } | undefined;
	$effect.pre(() => {
		const allocation = options.fit()?.allocation;
		const editing = options.editing();
		const held = lifted?.id;
		untrack(() => {
			const previous = last;
			last = { allocation, editing };
			const board = boardOf();
			// A resized container is a new board, not a move.
			if (!board || previous?.allocation !== allocation || !(editing || previous?.editing))
				return reflow.forget();
			// The held widget's slot jumps, or its transform would carry the widget along. The one just
			// let go lands from the pointer instead.
			const apart = held ?? (landingFrom && landing);
			reflow.capture(board, slotsOf(), {
				apart: (slot) => slot.dataset.boardSlot === apart,
				content: contentOf
			});
		});
	});
	$effect(() => {
		void options.fit();
		void options.editing();
		void lifted;
		untrack(() => {
			if (lifted) place();
			reflow.play(slotsOf());
			const from = landingFrom;
			if (!from || landing === undefined) return;
			landingFrom = undefined;
			const slot = slotOf(landing);
			if (slot) reflow.land(slot, from, landed);
			else landed();
		});
	});

	return {
		get lifted() {
			return lifted;
		},
		get landing() {
			return landing;
		},
		get order() {
			return order;
		},
		attach,
		cancel: () => end('cancel')
	};
}
