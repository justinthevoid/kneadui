<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { Outcome } from '../types.js';

	export type DialogCloseReason = 'escape' | 'backdrop' | 'close-button' | 'programmatic';

	export interface DialogProps {
		open?: boolean;
		title: string;
		description?: string;
		dismissible?: boolean;
		closeLabel?: string;
		onclose?: (reason: DialogCloseReason) => void;
		/** `page` is a steady 70rem by 47.5rem panel, smaller where the space above the bottom inset is. */
		size?: 'sm' | 'md' | 'lg' | 'page';
		variant?: 'dialog' | 'sheet' | 'confirm';
		initialFocus?: () => HTMLElement | null | undefined;
		/**
		 * The element that opens the dialog, such as a tile. A floating dialog grows from it, returns
		 * to it and gives it focus back. Read on opening and on closing; when it is missing, removed or
		 * hidden, the usual entrance or exit plays.
		 */
		origin?: () => HTMLElement | null | undefined;
		children: Snippet;
		actions?: Snippet;
		class?: string;
		/** Adapter-owned immutable snapshot for the confirm variant. */
		outcome?: Outcome;
		/** Intent only; the owner supplies a new outcome snapshot. */
		onconfirm?: () => void;
		confirmLabel?: string;
		cancelLabel?: string;
	}

	// Bits blocks body pointers, but an explicitly pointer-enabled background layer
	// can override inheritance. Guard trusted outside events at the active document
	// modal. Scoped to live panels and released with the last panel, never on SSR.
	type ModalPointer = { panel: HTMLElement; veil: () => HTMLElement | null; slot: HTMLElement };
	type PointerScope = { stack: ModalPointer[]; dispose: () => void };
	const pointerScopes = new WeakMap<Document, PointerScope>();
	function guardPointers(panel: HTMLElement, veil: () => HTMLElement | null, slot: HTMLElement) {
		const document = panel.ownerDocument;
		let scope = pointerScopes.get(document);
		if (!scope) {
			const stack: ModalPointer[] = [];
			const types = [
				'pointerdown',
				'pointerup',
				'mousedown',
				'mouseup',
				'click',
				'dblclick',
				'auxclick',
				'contextmenu',
				'touchstart'
			];
			const guard = (event: Event) => {
				if (!event.isTrusted) return;
				const active = stack.at(-1);
				if (!active) return;
				const path = event.composedPath();
				if (path.includes(active.panel) || (active.veil() && path.includes(active.veil()!))) return;
				event.preventDefault();
				event.stopImmediatePropagation();
			};
			for (const type of types)
				document.addEventListener(type, guard, { capture: true, passive: false });
			scope = {
				stack,
				dispose: () => {
					for (const type of types) document.removeEventListener(type, guard, true);
				}
			};
			pointerScopes.set(document, scope);
		}
		const current = scope;
		const entry = { panel, veil, slot };
		current.stack.push(entry);
		// Match paint order to acquisition order even if no host portal is available.
		// Containing modals also stay above unrelated siblings while a child owns focus.
		const updatePaintOrder = () => {
			current.stack.forEach((item, index) => {
				const rank = current.stack.reduce(
					(highest, child, childIndex) =>
						item.panel.contains(child.panel) ? Math.max(highest, childIndex) : highest,
					index
				);
				item.slot.style.setProperty('--knead-dialog-order', String(rank));
			});
		};
		updatePaintOrder();
		return () => {
			const index = current.stack.indexOf(entry);
			if (index < 0) return;
			current.stack.splice(index, 1);
			slot.style.removeProperty('--knead-dialog-order');
			updatePaintOrder();
			if (current.stack.length) return;
			current.dispose();
			pointerScopes.delete(document);
		};
	}

	const LOCK_ATTRIBUTE = 'data-knead-scroll-lock';
	function lockScroll(doc: Document) {
		const root = doc.documentElement;
		const count = Number(root.getAttribute(LOCK_ATTRIBUTE) ?? '0');
		if (count === 0) {
			root.dataset.kneadScrollRestore = root.style.overflow;
			root.style.overflow = 'hidden';
		}
		root.setAttribute(LOCK_ATTRIBUTE, String(count + 1));
		return () => {
			const remaining = Number(root.getAttribute(LOCK_ATTRIBUTE) ?? '1') - 1;
			if (remaining > 0) root.setAttribute(LOCK_ATTRIBUTE, String(remaining));
			else {
				root.removeAttribute(LOCK_ATTRIBUTE);
				root.style.overflow = root.dataset.kneadScrollRestore ?? '';
				delete root.dataset.kneadScrollRestore;
			}
		};
	}
</script>

<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { Dialog as BitsDialog } from 'bits-ui';
	import X from '@lucide/svelte/icons/x';
	import { useKneadHost } from '../host/context.svelte.js';
	import {
		inDialogOf,
		portalTarget,
		useKneadPortal,
		useKneadScope
	} from '../internal/portal.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import { observeElementCeiling } from '../motion/ceiling.js';
	import { createOriginMove, originBox } from '../motion/origin.js';
	import { elementCeiling, resolveMotionPolicy } from '../motion/policy.js';
	import type { ResolvedMotion } from '../types.js';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	let {
		open = $bindable(false),
		title,
		description,
		dismissible = true,
		closeLabel = 'Close',
		onclose,
		size = 'md',
		variant = 'dialog',
		initialFocus,
		origin,
		children,
		actions,
		class: className,
		outcome,
		onconfirm,
		confirmLabel = 'Confirm',
		cancelLabel = 'Cancel'
	}: DialogProps = $props();

	const uid = $props.id();
	const titleId = uid + '-title';
	const descriptionId = uid + '-description';
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	const motion = useMotion();
	const move = createOriginMove(motion);
	let anchor = $state<HTMLElement>();
	let panel = $state<HTMLElement | null>(null);
	let mountTarget = $state<HTMLElement>();
	let surfaceElement = $state<HTMLElement>();
	let scrim = $state<HTMLElement | null>(null);
	let ceiling = $state<ResolvedMotion>('full');
	const policy = $derived(
		resolveMotionPolicy(motion.policy === 'full' ? 'system' : motion.policy, ceiling, false)
	);
	const floating = $derived(port.can('floatingPanels'));
	const inset = $derived(Math.max(0, port.bottomInset || 0));
	const confirm = $derived(variant === 'confirm');
	// Closed, but still on its way back to its origin: shown and inert.
	let leaving = $state(false);
	const shown = $derived(open || (leaving && floating));
	let awaiting = $state(false);
	let baseline: Outcome | undefined;
	const pending = $derived(confirm && (awaiting || outcome?.status === 'pending'));
	const canDismiss = $derived(dismissible && !pending);
	const feedback = $derived(
		pending
			? outcome?.status === 'pending'
				? (outcome.message ?? 'Pending confirmation…')
				: 'Pending confirmation…'
			: outcome?.status === 'failed' && confirm
				? outcome.reason
				: ''
	);
	const target = $derived.by(() => {
		void open;
		return portalTarget(portal);
	});
	const inDialog = $derived.by(() => {
		void open;
		return inDialogOf(anchor);
	});

	let wasOpen = false;
	let wasFloating = false;
	let cycle = 0;
	let returnTarget: HTMLElement | null = null;
	let transferFocus: HTMLElement | null = null;
	let openedFrom: HTMLElement | null = null;
	let entering = false;
	let reason: DialogCloseReason = 'programmatic';
	let backdropPointer: number | undefined;

	function requestClose(next: DialogCloseReason) {
		if (!open || (next !== 'programmatic' && !canDismiss)) return;
		reason = next;
		open = false;
	}

	function requestConfirm() {
		if (!open || !confirm || pending || !onconfirm) return;
		baseline = outcome;
		awaiting = true;
		onconfirm();
	}

	// An unchanged confirmation from a previous operation is not a receipt for this one.
	$effect(() => {
		const shown = open;
		const isConfirm = confirm;
		const next = outcome;
		const status = next?.status;
		const waiting = awaiting;
		untrack(() => {
			if (!shown || !isConfirm) {
				awaiting = false;
				baseline = undefined;
			} else if (status === 'pending') {
				if (!waiting) {
					baseline = next;
					awaiting = true;
				}
			} else if (waiting && next && next !== baseline) {
				if (status === 'failed') {
					awaiting = false;
					baseline = undefined;
				} else if (status === 'confirmed') {
					awaiting = false;
					baseline = undefined;
					requestClose('programmatic');
				}
			}
		});
	});

	/** Where focus goes on closing: the opener inside the origin, else the origin, else the opener. */
	function focusOrder(from: HTMLElement | null, opener: HTMLElement | null) {
		return from && !(opener && from.contains(opener)) ? [from, opener] : [opener];
	}
	/** Focuses the first candidate that takes focus. */
	function giveFocus(candidates: (HTMLElement | null)[]) {
		for (const candidate of candidates) {
			if (!candidate?.isConnected) continue;
			candidate.focus({ preventScroll: true });
			if (candidate.matches(':focus')) return;
		}
	}
	/** Whether closing now returns to `from`, rather than going at once. */
	function canReturn(from: HTMLElement | null) {
		return Boolean(
			floating &&
			surfaceElement &&
			policy !== 'none' &&
			elementCeiling(anchor) !== 'none' &&
			// A modal still open inside would keep its focus trap for the length of the move.
			!panel?.querySelector('[aria-modal="true"]') &&
			originBox(from)
		);
	}

	$effect.pre(() => {
		const now = open;
		const floats = floating;
		untrack(() => {
			if (now && !wasOpen) {
				cycle++;
				reason = 'programmatic';
				const root = anchor?.getRootNode() as Document | ShadowRoot | undefined;
				const active = root?.activeElement ?? document.activeElement;
				returnTarget = active instanceof HTMLElement ? active : null;
				openedFrom = origin?.() ?? null;
				entering = true;
				leaving = false;
			}
			if (now && wasOpen && floats !== wasFloating) {
				const active = panel?.ownerDocument.activeElement;
				transferFocus = active instanceof HTMLElement && panel?.contains(active) ? active : null;
			}
			if (now && !floats && (!wasOpen || wasFloating)) {
				const opening = cycle;
				void tick().then(() => {
					if (!open || floating || opening !== cycle || !panel) return;
					const initial = transferFocus ?? initialFocus?.();
					transferFocus = null;
					(initial && panel.contains(initial) ? initial : panel).focus({ preventScroll: true });
				});
			}
			if (!now && wasOpen) {
				const closing = cycle;
				const from = origin?.() ?? openedFrom;
				const candidates = focusOrder(from, returnTarget);
				const closedBy = reason;
				leaving = canReturn(from);
				openedFrom = leaving ? from : null;
				returnTarget = null;
				reason = 'programmatic';
				backdropPointer = undefined;
				void tick().then(() => {
					if (!open && closing === cycle) giveFocus(candidates);
					onclose?.(closedBy);
				});
			}
			wasOpen = now;
			wasFloating = floats;
		});
	});

	// A stable target keeps the same mounted Svelte subtree when the host changes
	// presentation. Move the owned container, not the consumer's input or snippet.
	function createPlacement(element: HTMLElement) {
		const slot = element.ownerDocument.createElement('div');
		slot.style.display = 'contents';
		element.append(slot);
		mountTarget = slot;
		return () => slot.remove();
	}
	$effect(() => {
		const slot = mountTarget;
		const local = anchor;
		const destination = shown && floating && target?.isConnected && !inDialog ? target : local;
		if (!slot || !destination || slot.parentElement === destination) return;
		const active = slot.ownerDocument.activeElement;
		const focused = active instanceof HTMLElement && slot.contains(active) ? active : null;
		destination.append(slot);
		if (focused?.isConnected && slot.ownerDocument.activeElement !== focused) {
			focused.focus({ preventScroll: true });
		}
	});
	onDestroy(() => {
		const candidates = focusOrder(openedFrom, returnTarget);
		const previous = candidates.find((candidate) => candidate?.isConnected);
		if (!wasOpen || !previous) return;
		const active = previous.ownerDocument.activeElement;
		if (active && active !== previous.ownerDocument.body && !panel?.contains(active)) return;
		void tick().then(() => {
			if (!previous.isConnected) return;
			const current = previous.ownerDocument.activeElement;
			// A replacement view may have deliberately claimed focus during teardown.
			if (
				current &&
				current !== previous.ownerDocument.body &&
				current !== previous.ownerDocument.documentElement
			)
				return;
			giveFocus(candidates);
		});
	});

	$effect(() => {
		const el = anchor;
		if (!el) return;
		ceiling = elementCeiling(el);
		return observeElementCeiling(el, (next) => {
			ceiling = next;
		});
	});

	// Keep the legacy document-root lock as well as Bits' body lock for modal scroll isolation.
	$effect(() => {
		const el = panel;
		if (!open || !floating || !el) return;
		const slot = mountTarget;
		if (!slot) return;
		const unlock = lockScroll(el.ownerDocument);
		const releasePointers = guardPointers(el, () => scrim, slot);
		return () => {
			releasePointers();
			unlock();
		};
	});

	// The one place the surface and its scrim are animated, opening and closing alike.
	$effect(() => {
		if (!floating) {
			entering = false;
			move.stop();
			return;
		}
		const surface = surfaceElement;
		const frame = panel;
		const veil = scrim;
		const now = open;
		if (!shown || !surface || !frame || !veil) return;
		untrack(() => {
			const parts = { surface, frame, veil };
			if (now) {
				const from = entering ? (origin?.() ?? openedFrom) : null;
				entering = false;
				if (elementCeiling(anchor) === 'none') return;
				const entrance =
					variant === 'sheet' ? 'translateY(100%)' : 'translateY(0.5rem) scale(0.98)';
				move.enter(parts, from, entrance);
			} else if (openedFrom) {
				move.leave(parts, openedFrom, () => {
					leaving = false;
					if (!open) openedFrom = null;
				});
			}
		});
	});

	function inlineEscape(element: HTMLElement) {
		const handler = (event: KeyboardEvent) => {
			if (floating || event.key !== 'Escape' || event.defaultPrevented) return;
			event.preventDefault();
			if (canDismiss) requestClose('escape');
		};
		element.addEventListener('keydown', handler);
		return () => element.removeEventListener('keydown', handler);
	}
</script>

{#snippet body()}
	<div class="surface" data-part="surface" bind:this={surfaceElement}>
		{#if variant === 'sheet'}<span class="handle" aria-hidden="true"></span>{/if}
		<header>
			<div class="heading">
				<h2 id={titleId}>{title}</h2>
				{#if description}<p id={descriptionId}>{description}</p>{/if}
			</div>
			{#if dismissible}
				<button
					type="button"
					class="close"
					data-part="close"
					aria-label={closeLabel}
					aria-disabled={!canDismiss || undefined}
					onclick={() => {
						if (canDismiss) requestClose('close-button');
					}}
				>
					<span class="close-visual"><Icon icon={X} size={18} /></span>
				</button>
			{/if}
		</header>
		<div class="body" data-part="body">{@render children()}</div>
		{#if confirm}
			<p
				role="status"
				aria-atomic="true"
				class="feedback"
				data-part="outcome"
				data-outcome={pending ? 'pending' : outcome?.status === 'failed' ? 'failed' : 'idle'}
			>
				{feedback}
			</p>
		{/if}
		{#if actions || confirm}
			<footer data-part="footer">
				{#if actions}{@render actions()}{/if}
				{#if confirm}
					{#if dismissible}
						<Button
							variant="ghost"
							aria-disabled={!canDismiss || undefined}
							onclick={() => {
								if (canDismiss) requestClose('programmatic');
							}}>{cancelLabel}</Button
						>
					{/if}
					<Button
						variant="primary"
						aria-disabled={pending || !onconfirm || undefined}
						onclick={requestConfirm}>{confirmLabel}</Button
					>
				{/if}
			</footer>
		{/if}
	</div>
{/snippet}

<div class="anchor" bind:this={anchor} {@attach createPlacement}>
	{#if shown && mountTarget}
		<BitsDialog.Root open={floating && open}>
			<BitsDialog.Portal to={mountTarget}>
				{#if floating}
					<BitsDialog.Overlay forceMount bind:ref={scrim} style={scope?.style}>
						{#snippet child({ props })}
							<div
								{...props}
								{...scope?.attributes}
								data-knead-theme={scope?.attributes['data-knead-theme'] ?? ''}
								data-motion={policy}
								class="scrim"
								data-part="scrim"
								data-state={open ? 'open' : 'closed'}
								inert={!open}
								aria-hidden="true"
								role="presentation"
								onpointerdown={(event) => {
									backdropPointer = event.button === 0 ? event.pointerId : undefined;
								}}
								onpointercancel={() => (backdropPointer = undefined)}
								onclick={(event) => {
									if (
										backdropPointer !== undefined &&
										event.target === event.currentTarget &&
										canDismiss
									)
										requestClose('backdrop');
									backdropPointer = undefined;
								}}
							></div>
						{/snippet}
					</BitsDialog.Overlay>
				{/if}
				<BitsDialog.Content
					forceMount
					bind:ref={panel}
					style={scope?.style}
					preventBodyPointerEvents={true}
					onEscapeKeydown={(event) => {
						event.preventDefault();
						if (canDismiss) requestClose('escape');
					}}
					onInteractOutside={(event) => event.preventDefault()}
					onOpenAutoFocus={(event) => {
						const initial = transferFocus ?? initialFocus?.();
						transferFocus = null;
						if (initial && panel?.contains(initial)) {
							event.preventDefault();
							initial.focus({ preventScroll: true });
						}
					}}
					onCloseAutoFocus={(event) => event.preventDefault()}
				>
					{#snippet child({ props })}
						<div
							{...props}
							{...scope?.attributes}
							data-knead-theme={scope?.attributes['data-knead-theme'] ?? ''}
							data-motion={policy}
							class={['knead-dialog', floating ? 'floating' : 'inline', className]}
							data-knead={variant === 'sheet' ? 'bottom-sheet' : 'dialog'}
							data-variant={variant}
							data-size={size}
							data-placement={floating ? 'floating' : 'inline'}
							data-state={open ? 'open' : 'closed'}
							inert={!open}
							role={floating ? 'dialog' : 'region'}
							aria-modal={floating && open ? 'true' : undefined}
							tabindex="-1"
							{@attach inlineEscape}
							aria-labelledby={titleId}
							aria-describedby={description ? descriptionId : undefined}
							style:--inset={(floating ? inset : 0) + 'px'}
							style:contain="none"
						>
							{@render body()}
						</div>
					{/snippet}
				</BitsDialog.Content>
			</BitsDialog.Portal>
		</BitsDialog.Root>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.anchor {
			display: contents;
		}
		.scrim {
			position: fixed;
			inset: 0;
			z-index: calc(var(--knead-layer-dialog, 160) + var(--knead-dialog-order, 0));
			background: var(--knead-scrim, rgb(0 0 0 / 0.45));
			backdrop-filter: blur(var(--knead-scrim-blur, 6px));
		}
		.knead-dialog {
			box-sizing: border-box;
			min-inline-size: 0;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, system-ui, sans-serif);
		}
		.floating {
			position: fixed;
			inset: 0 0 var(--inset, 0px);
			margin: auto;
			z-index: calc(var(--knead-layer-dialog, 160) + var(--knead-dialog-order, 0));
			inline-size: min(100% - 2rem, 32rem);
			block-size: fit-content;
			max-block-size: calc(100dvh - var(--inset, 0px) - 2rem);
			display: flex;
		}
		.floating[data-size='sm'] {
			inline-size: min(100% - 2rem, 24rem);
		}
		.floating[data-size='lg'] {
			inline-size: min(100% - 2rem, 44rem);
		}
		/* Page size is steady: its content scrolls inside it rather than changing its height. */
		.floating[data-size='page']:not([data-variant='sheet']) {
			inline-size: min(100% - 2rem, 70rem);
			block-size: min(100% - var(--inset, 0px) - 2rem, 47.5rem);
		}
		/* Going back to its origin, the resting state is gone, so no frame can show it at the end. */
		.scrim[data-state='closed'],
		.floating[data-state='closed'] .surface {
			opacity: 0;
		}
		.knead-dialog:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.surface {
			box-sizing: border-box;
			position: relative;
			isolation: isolate;
			display: flex;
			flex-direction: column;
			inline-size: 100%;
			min-inline-size: 0;
			max-block-size: min(calc(100dvh - var(--inset, 0px) - 2rem), 48rem);
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-page, var(--knead-radius-lg, 1.75rem));
			background: var(--knead-elevation-floating-surface, var(--knead-surface));
			background-image: var(--knead-sheen-floating, none);
			box-shadow: var(--knead-elevation-floating, 0 12px 32px #0000002e);
			overflow-wrap: anywhere;
		}
		.floating .surface::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			background-image: var(--knead-grain-tile, none);
			background-size: 220px;
			opacity: var(--knead-grain-floating, 0);
			mix-blend-mode: var(--knead-grain-blend, normal);
			pointer-events: none;
		}
		.inline {
			inline-size: 100%;
			max-inline-size: 44rem;
		}
		.inline[data-size='page'] {
			max-inline-size: 70rem;
		}
		.inline .surface {
			max-block-size: none;
			border-radius: var(--knead-radius-container, var(--knead-radius-md, 1rem));
			background: var(--knead-elevation-raised-surface, var(--knead-surface));
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-raised, 0 1px 3px #0000001f);
		}
		header {
			display: flex;
			flex: none;
			align-items: flex-start;
			justify-content: space-between;
			gap: var(--knead-space-3, 0.75rem);
			padding: var(--knead-space-5, 1.25rem) var(--knead-space-5, 1.25rem)
				var(--knead-space-3, 0.75rem);
		}
		.heading {
			min-inline-size: 0;
		}
		h2 {
			margin: 0;
			font-size: var(--knead-type-section-size, 1.125rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		header p {
			margin: var(--knead-space-1, 0.25rem) 0 0;
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: 1.55;
			color: var(--knead-text-secondary, #696158);
		}
		.close {
			display: inline-flex;
			flex: none;
			min-inline-size: var(--knead-control-size, 2.75rem);
			min-block-size: var(--knead-control-size, 2.75rem);
			margin: calc(var(--knead-space-2, 0.5rem) * -1) calc(var(--knead-space-2, 0.5rem) * -1) 0 0;
			padding: 0;
			border: 0;
			border-radius: var(--knead-radius-full, 999px);
			background: transparent;
			color: var(--knead-text-secondary, #696158);
			cursor: pointer;
		}
		.close-visual {
			display: flex;
			flex: 1;
			align-items: center;
			justify-content: center;
			border-radius: inherit;
		}
		.close:focus-visible {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 0;
		}
		.close[aria-disabled='true'] {
			opacity: 0.5;
			cursor: not-allowed;
		}
		.body {
			flex: 1 1 auto;
			min-block-size: 0;
			overflow: auto;
			overscroll-behavior: contain;
			padding: 0 var(--knead-space-5, 1.25rem) var(--knead-space-5, 1.25rem);
			line-height: var(--knead-type-body-leading, 1.5);
		}
		.inline .body {
			overflow: visible;
		}
		.feedback {
			margin: 0;
			padding-inline: var(--knead-space-5, 1.25rem);
			color: var(--knead-text-secondary);
			font-size: var(--knead-type-meta-size, 0.875rem);
		}
		.feedback:not(:empty) {
			padding-block-end: var(--knead-space-3, 0.75rem);
		}
		.feedback[data-outcome='failed'] {
			color: var(--knead-danger, var(--knead-text));
		}
		footer {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: var(--knead-space-2, 0.5rem);
			padding: var(--knead-space-3, 0.75rem) var(--knead-space-5, 1.25rem)
				var(--knead-space-5, 1.25rem);
			border-block-start: 1px solid var(--knead-border, #d2cbc0);
		}
		.floating[data-variant='sheet'] {
			inline-size: min(100%, 36rem);
			margin-block-end: 0;
		}
		.floating[data-variant='sheet'] .surface {
			border-block-end-width: 0;
			border-end-start-radius: 0;
			border-end-end-radius: 0;
			padding-block-end: env(safe-area-inset-bottom, 0px);
		}
		.handle {
			align-self: center;
			inline-size: 2.5rem;
			block-size: 0.3rem;
			margin-block-start: var(--knead-space-2, 0.5rem);
			border-radius: var(--knead-radius-full, 999px);
			background: var(--knead-border, #d2cbc0);
		}
		@media (min-width: 40rem) {
			.floating[data-variant='sheet'] {
				margin-block-end: var(--knead-space-4, 1rem);
			}
			.floating[data-variant='sheet'] .surface {
				border-block-end-width: 1px;
				border-radius: var(--knead-radius-page, 1.75rem);
			}
		}
		@media (forced-colors: active) {
			.surface {
				border: 2px solid CanvasText;
			}
			.scrim {
				background: transparent;
				backdrop-filter: none;
			}
		}
	}
</style>
