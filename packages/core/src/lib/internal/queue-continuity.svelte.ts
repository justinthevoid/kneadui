import { tick, untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { KneadMotion, MotionRun } from '../motion/motion.svelte.js';
import type { PlayerQueueState } from '../types.js';

interface QueueLayout {
	ids: readonly string[];
	sourceEpoch: string | undefined;
	open: boolean;
	canMove: boolean;
	motionAllowed: boolean;
}

interface FocusAnchor {
	element: HTMLElement;
	entryId: string;
	action: string | undefined;
}

const rowSelector = '[data-queue-entry-id]';

/**
 * Owns only keyed-row placement transforms. Svelte publishes the final DOM order immediately.
 * Measurements retain the current visual position during interruption, without cloning controls
 * or making focus, an operation, or an announcement depend on animation completion. Travel runs
 * through the component's motion instance, which also settles it when the policy tightens.
 */
export function queueContinuity(
	motion: KneadMotion,
	read: () => QueueLayout
): Attachment<HTMLElement> {
	let prepare: ((next: QueueLayout) => void) | undefined;
	// Register before the component creates its keyed rows. An attachment's own nested
	// pre-effect can run after those child render effects have already moved/removed focus.
	$effect.pre(() => {
		const next = read();
		prepare?.(next);
	});
	return (root) => {
		const document = root.ownerDocument;
		const view = document.defaultView;
		if (!view) return;
		let previous: QueueLayout | undefined = untrack(read);
		let disposed = false;
		let updateGeneration = 0;
		let motionGeneration = 0;
		let rootWidth = root.clientWidth;
		let rootHeight = root.clientHeight;
		const animations = new Map<HTMLElement, MotionRun>();
		const observed = new Set<HTMLElement>();
		const visible = new Set<HTMLElement>();

		function rows() {
			return Array.from(root.querySelectorAll<HTMLElement>(rowSelector));
		}

		function cancelRow(row: HTMLElement) {
			const run = animations.get(row);
			if (!run) return;
			animations.delete(row);
			run.stop();
		}

		function settle() {
			motionGeneration += 1;
			for (const row of animations.keys()) cancelRow(row);
		}

		// Observe visibility rather than measuring every entry of a potentially long queue.
		// Without this optional API, the safe fallback is immediate layout.
		const intersection =
			typeof IntersectionObserver === 'function'
				? new IntersectionObserver((entries) => {
						for (const entry of entries) {
							const row = entry.target as HTMLElement;
							if (entry.isIntersecting) visible.add(row);
							else {
								visible.delete(row);
								cancelRow(row);
							}
						}
					})
				: undefined;

		function observeRows() {
			const current = new Set(rows());
			for (const row of observed) {
				if (!current.has(row)) {
					intersection?.unobserve(row);
					observed.delete(row);
					visible.delete(row);
					cancelRow(row);
				}
			}
			for (const row of current) {
				if (!observed.has(row)) {
					observed.add(row);
					intersection?.observe(row);
				}
			}
		}

		function isVisible(rect: DOMRect) {
			return (
				rect.width > 0 &&
				rect.height > 0 &&
				rect.bottom > 0 &&
				rect.right > 0 &&
				rect.top < view!.innerHeight &&
				rect.left < view!.innerWidth
			);
		}

		function captureFocus(): FocusAnchor | undefined {
			const element = document.activeElement;
			if (!(element instanceof HTMLElement) || !root.contains(element)) return;
			const row = element.closest<HTMLElement>(rowSelector);
			const entryId = row?.dataset.queueEntryId;
			if (!entryId) return;
			return { element, entryId, action: element.dataset.action };
		}

		function restoreFocus(anchor: FocusAnchor | undefined, before: QueueLayout, next: QueueLayout) {
			if (!anchor || !next.open) return;
			const active = document.activeElement;
			// A user who moved focus elsewhere while data changed owns that new focus.
			if (active && active !== document.body && active !== anchor.element) return;
			if (anchor.element.isConnected && root.contains(anchor.element)) {
				if (active !== anchor.element) anchor.element.focus({ preventScroll: true });
				return;
			}
			let fallbackId: string | undefined;
			if (before.sourceEpoch === next.sourceEpoch) {
				const previousIndex = before.ids.indexOf(anchor.entryId);
				fallbackId = next.ids.includes(anchor.entryId)
					? anchor.entryId
					: (before.ids.slice(previousIndex + 1).find((id) => next.ids.includes(id)) ??
						before.ids
							.slice(0, previousIndex)
							.reverse()
							.find((id) => next.ids.includes(id)));
			}
			const fallbackRow = rows().find((row) => row.dataset.queueEntryId === fallbackId);
			const sameAction = anchor.action
				? Array.from(fallbackRow?.querySelectorAll<HTMLElement>('[data-action]') ?? []).find(
						(element) => element.dataset.action === anchor.action
					)
				: undefined;
			const target =
				sameAction ??
				fallbackRow?.querySelector<HTMLElement>('[data-entry-id]') ??
				root.querySelector<HTMLElement>('[data-knead="disclosure"] > summary');
			target?.focus({ preventScroll: true });
		}

		function playLayout(from: Map<HTMLElement, DOMRect>, generation: number) {
			if (generation !== motionGeneration || document.hidden) return;
			const policy = untrack(read);
			if (!policy.motionAllowed || !policy.open) return;
			for (const [row, first] of from) {
				if (!row.isConnected || !root.contains(row) || !visible.has(row)) continue;
				const last = row.getBoundingClientRect();
				if (!isVisible(first) || !isVisible(last)) continue;
				// A responsive reflow or missing endpoint is a new layout, not reorder travel.
				if (Math.abs(first.width - last.width) > 1 || Math.abs(first.height - last.height) > 1) {
					continue;
				}
				const x = first.left - last.left;
				const y = first.top - last.top;
				if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue;
				// Timing comes from the row's computed animation tokens. A zero or unparsable duration,
				// unsupported WAAPI or an invalid custom easing plays nothing: the final layout stands.
				const run = motion.play(row, [
					{ transform: `translate(${x}px, ${y}px)` },
					{ transform: 'none' }
				]);
				if (run) animations.set(row, run);
			}
		}

		function prepareLayout(next: QueueLayout) {
			const before = previous;
			previous = { ...next, ids: [...next.ids] };
			const epochChanged = before?.sourceEpoch !== next.sourceEpoch;
			const orderChanged =
				before &&
				(before.ids.length !== next.ids.length ||
					before.ids.some((id, index) => id !== next.ids[index]));
			const structureChanged = orderChanged || epochChanged || before?.canMove !== next.canMove;
			if (!next.motionAllowed || !next.open || epochChanged) settle();
			if (!before || !structureChanged) return;

			const focus = captureFocus();
			const first = new Map<HTMLElement, DOMRect>();
			if (
				orderChanged &&
				!epochChanged &&
				next.sourceEpoch &&
				before.open &&
				next.open &&
				before.motionAllowed &&
				next.motionAllowed &&
				!document.hidden
			) {
				// A bounded set of visible correspondences is enough to explain a local queue move.
				for (const row of visible) {
					if (first.size >= 40) break;
					if (root.contains(row)) first.set(row, row.getBoundingClientRect());
				}
			}
			// Capture first, then cancel: a rapid reverse begins at the current visible position.
			settle();
			const motionRun = motionGeneration;
			const update = ++updateGeneration;
			void tick().then(() => {
				if (disposed || update !== updateGeneration) return;
				observeRows();
				restoreFocus(focus, before, next);
				// The just-committed content (including its receipt) is the new resting layout.
				// A later resize cancels travel; this update's own ResizeObserver delivery does not.
				rootWidth = root.clientWidth;
				rootHeight = root.clientHeight;
				playLayout(first, motionRun);
			});
		}
		prepare = prepareLayout;

		// Restriction changes consume the current transition; lifting them never schedules replay.
		const visibilityChange = () => {
			if (document.hidden) settle();
		};
		const resize =
			typeof ResizeObserver === 'function'
				? new ResizeObserver(() => {
						const width = root.clientWidth;
						const height = root.clientHeight;
						if (rootWidth !== width || rootHeight !== height) settle();
						rootWidth = width;
						rootHeight = height;
					})
				: undefined;
		resize?.observe(root);
		observeRows();
		document.addEventListener('visibilitychange', visibilityChange);
		view.addEventListener('resize', settle);
		return () => {
			if (prepare === prepareLayout) prepare = undefined;
			disposed = true;
			updateGeneration += 1;
			settle();
			resize?.disconnect();
			intersection?.disconnect();
			observed.clear();
			visible.clear();
			document.removeEventListener('visibilitychange', visibilityChange);
			view.removeEventListener('resize', settle);
		};
	};
}

/** An adapter receipt is the event. Neither a changed order nor a finished animation is one. */
export function queueReceipt(read: () => PlayerQueueState): Attachment<HTMLSpanElement> {
	return (element) => {
		let initialized = false;
		let sourceEpoch: string | undefined;
		let shownRevision: string | undefined;
		let previousPendingId: string | undefined;
		const seen = new Set<string>();
		function clear() {
			if (element.textContent) element.textContent = '';
			delete element.dataset.receiptId;
			shownRevision = undefined;
		}
		$effect(() => {
			const snapshot = read();
			const context = snapshot.queueContext;
			const receipt = snapshot.queueCommit;
			if (!initialized || sourceEpoch !== context?.sourceEpoch) {
				initialized = true;
				sourceEpoch = context?.sourceEpoch;
				previousPendingId = snapshot.pending?.id;
				seen.clear();
				if (receipt) seen.add(receipt.id);
				clear();
				return;
			}
			if (
				snapshot.error ||
				(snapshot.pending && snapshot.pending.id !== previousPendingId) ||
				(shownRevision && shownRevision !== context?.revision)
			) {
				clear();
			}
			previousPendingId = snapshot.pending?.id;
			if (!receipt || seen.has(receipt.id)) return;
			// Consume every delivered identity, including ineligible/stale events: no later replay.
			seen.add(receipt.id);
			if (
				!context ||
				!receipt.id ||
				!receipt.requestId ||
				receipt.sourceEpoch !== context.sourceEpoch ||
				receipt.resultingRevision !== context.revision ||
				snapshot.error
			) {
				return;
			}
			const index = snapshot.entries.findIndex((entry) => entry.id === receipt.entryId);
			if (index < 0) return;
			const entry = snapshot.entries[index];
			// The receipt and authoritative entries arrive atomically. Report actual placement,
			// including adapters that apply synchronously or resolve to a different destination.
			element.textContent = `Moved ${entry.title} to position ${index + 1} of ${snapshot.entries.length}.`;
			element.dataset.receiptId = receipt.id;
			shownRevision = context.revision;
		});
	};
}
