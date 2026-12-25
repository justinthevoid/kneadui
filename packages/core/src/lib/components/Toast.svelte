<script module lang="ts">
	import type { Outcome } from '../types.js';

	export interface ToastRecord {
		/** Stable, unique operation identity. Never reuse for a different operation. */
		readonly id: string;
		readonly title: string;
		readonly outcome: Outcome<void>;
		/** Terminal lifetime in milliseconds; null is sticky. Pending is always sticky. */
		readonly durationMs?: number | null;
		readonly action?: { readonly label: string; readonly disabled?: boolean };
	}
	/** Something that happened on screen, with no operation behind it to report on. */
	export interface ToastNotice extends Omit<ToastRecord, 'outcome'> {
		readonly outcome?: undefined;
		readonly message?: string;
	}
	export type ToastDismissReason = 'dismiss' | 'timeout';
	export interface ToastProps {
		records: readonly (ToastRecord | ToastNotice)[];
		onDismiss: (id: string, reason: ToastDismissReason) => void;
		onAction?: (id: string) => void;
		label?: string;
		/** Keep the stack in the surrounding layout even where the host allows floating. */
		inline?: boolean;
		/** Set to false when the app already announces these results somewhere else. Default true. */
		announce?: boolean;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { Portal } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import { useKneadPortal, useKneadScope } from '../internal/portal.svelte.js';
	import { ToastLifetimes } from '../internal/toast-lifetime.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import { elementCeiling, resolveMotionPolicy } from '../motion/policy.js';
	import { observeElementCeiling } from '../motion/ceiling.js';
	import type { ResolvedMotion } from '../types.js';
	import Button from './Button.svelte';

	let {
		records,
		onDismiss,
		onAction,
		label = 'Notifications',
		inline = false,
		announce = true
	}: ToastProps = $props();
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	const motion = useMotion();
	let anchor: HTMLDivElement | undefined = $state();
	let stack: HTMLElement | undefined;
	let ceiling = $state<ResolvedMotion>('full');
	let announced = $state(false);
	let targetConnected = $state(false);
	let viewportHeight = $state(0);
	let outsideModal = $state(false);
	let scrolls = $state(false);
	// Leave enough space for a reachable scrollport, rather than floating a stack
	// into the host's composer. Use the smaller of the actual viewport and host cap.
	const height = $derived(Math.min(viewportHeight, port.height?.px ?? viewportHeight));
	const usableHeight = $derived(height - Math.max(0, port.bottomInset || 0));
	let items = $derived([...new Map(records.map((item) => [item.id, item])).values()]);
	// The live channels have an independent deterministic order. Reordering the visual
	// stack must not move live-region nodes (a move can be reported as an addition).
	let announcements = $derived([...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
	const placement = $derived(
		Boolean(
			!inline &&
			port.can('floatingPanels') &&
			targetConnected &&
			outsideModal &&
			usableHeight >= 120
		)
	);
	const policy = $derived(
		resolveMotionPolicy(motion.policy === 'full' ? 'system' : motion.policy, ceiling, false)
	);
	let seen = new Set<string>();
	let returnFocus: HTMLElement | null = null;
	let focusedControl: { id: string; control: string } | null = null;
	let oldPlacement: boolean | undefined;
	let pendingFocus: { id: string; control: string } | null = null;
	const lifetime = new ToastLifetimes((id) => onDismiss(id, 'timeout'));

	// The document sees a shadow host rather than its focused control. Read the
	// stack's real tree first; follow open shadow roots when focus is elsewhere.
	function activeElement(element: Element | undefined): HTMLElement | null {
		if (!element) return null;
		const root = element.getRootNode() as Document | ShadowRoot;
		let active = root.activeElement ?? element.ownerDocument.activeElement;
		while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
		return active instanceof HTMLElement ? active : null;
	}

	const statusOf = (record: ToastRecord | ToastNotice) =>
		record.outcome?.status ?? ('notice' as const);
	const copy = (record: ToastRecord | ToastNotice) => {
		if (!record.outcome) return record.message ?? '';
		const outcome = record.outcome;
		if (outcome.status === 'failed') return 'Failed: ' + outcome.reason;
		if (outcome.status === 'pending')
			return 'In progress' + (outcome.message ? ' — ' + outcome.message : '');
		return 'Confirmed' + (outcome.message ? ' — ' + outcome.message : '');
	};

	$effect(() => {
		const origin = anchor;
		if (!origin) return;
		ceiling = elementCeiling(origin);
		return observeElementCeiling(origin, (next) => {
			ceiling = next;
		});
	});

	// DOM detachment and reattachment do not invalidate a Svelte property read.
	// Watch the exact owning target (not a document-level fallback) and logical origin.
	$effect(() => {
		const target = portal?.target;
		const origin = anchor;
		if (!origin) return;
		const measure = () => {
			targetConnected = Boolean(target?.isConnected);
			outsideModal = !origin.closest('dialog, [role="dialog"][aria-modal="true"]');
		};
		measure();
		const observer = new MutationObserver(measure);
		observer.observe(origin.ownerDocument, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['role', 'aria-modal']
		});
		return () => observer.disconnect();
	});

	// Parent-owned lifetimes survive a Bits Portal remount; no component state promotes an outcome.
	$effect(() => {
		const snapshots = items.map((item) => ({
			id: item.id,
			status: statusOf(item),
			durationMs: item.durationMs
		}));
		untrack(() => {
			lifetime.sync(snapshots);
			const ids = new Set(snapshots.map((item) => item.id));
			for (const id of seen) if (!ids.has(id)) seen.delete(id);
			if (pendingFocus && !ids.has(pendingFocus.id)) pendingFocus = null;
		});
	});
	$effect(() => {
		announced = true;
		return () => lifetime.dispose();
	});

	$effect.pre(() => {
		const floating = placement;
		if (oldPlacement === undefined) {
			oldPlacement = floating;
			return;
		}
		if (oldPlacement === floating) return;
		oldPlacement = floating;
		// Capture the focused control before the portal moves its visual subtree.
		untrack(() => {
			const active = activeElement(stack ?? anchor);
			const item = active?.closest<HTMLElement>('[data-toast-id]');
			if (item && active?.dataset.control && stack?.contains(active)) {
				pendingFocus = { id: item.dataset.toastId!, control: active.dataset.control };
			} else if (focusedControl && active === anchor?.ownerDocument.body) {
				// The portal's independent root can already have detached the focused node.
				pendingFocus = focusedControl;
			}
		});
	});

	// Bits Portal mounts a separate Svelte root. Its old cleanup can run after the new
	// root's bind:this, so use an instance-owned attachment with identity-checked cleanup.
	function mountStack(current: HTMLElement) {
		const previous = stack;
		stack = current;
		queueMicrotask(() => {
			if (!current.isConnected || stack !== current) return;
			const prior = pendingFocus;
			pendingFocus = null;
			const active = activeElement(current);
			if (
				prior &&
				(!active || active === current.ownerDocument.body || previous?.contains(active))
			) {
				const item = [...current.querySelectorAll<HTMLElement>('[data-toast-id]')].find(
					(element) => element.dataset.toastId === prior.id
				);
				const button = item?.querySelector<HTMLElement>('[data-control="' + prior.control + '"]');
				if (button && !button.matches(':disabled')) button.focus();
			}
			for (const item of current.querySelectorAll<HTMLElement>('[data-toast-id]')) {
				const id = item.dataset.toastId!;
				lifetime.pause(id, 'hover', item.matches(':hover'));
				lifetime.pause(id, 'focus', item.contains(activeElement(current)));
			}
		});
		return () => {
			if (stack === current) stack = undefined;
		};
	}
	/**
	 * Scrolling clips the toasts' shadows, so the floating stack scrolls only once it is too tall for
	 * its room. Reads layout boxes, which neither the entrance's movement nor a scroll changes.
	 */
	function watchFit(current: HTMLElement) {
		if (!placement || !items.length) return;
		const measure = () => {
			const last = current.lastElementChild;
			scrolls =
				last instanceof HTMLElement &&
				last.offsetTop + last.offsetHeight > current.clientHeight + 1;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(current);
		for (const item of current.children) observer.observe(item);
		return () => observer.disconnect();
	}
	function entrance(node: Element) {
		const id = (node as HTMLElement).dataset.toastId;
		if (!id || seen.has(id)) return;
		seen.add(id);
		// Scope follows the logical origin even when the visual stack is portaled.
		const run = motion.play(node, [
			{ opacity: 0, transform: 'translateY(6px)' },
			{ opacity: 1, transform: 'none' }
		]);
		return () => run?.stop();
	}

	function focusIn(id: string, event: FocusEvent) {
		const item = event.currentTarget as HTMLElement;
		const previous = event.relatedTarget;
		if (previous instanceof HTMLElement && !stack?.contains(previous)) returnFocus = previous;
		const control = (event.target as HTMLElement)?.dataset.control;
		if (control) focusedControl = { id, control };
		if (item.contains(event.target as Node)) lifetime.pause(id, 'focus', true);
	}

	function focusOut(id: string, event: FocusEvent) {
		const item = event.currentTarget as HTMLElement;
		if (!item.contains(event.relatedTarget as Node | null)) {
			lifetime.pause(id, 'focus', false);
			if (focusedControl?.id === id) focusedControl = null;
		}
	}

	function dismiss(id: string, element: HTMLElement) {
		if (!lifetime.request(id)) return;
		const item = element.closest('[data-toast-id]');
		if (item?.contains(activeElement(element))) {
			const buttons = [
				...(stack?.querySelectorAll<HTMLElement>('[data-toast-id] [data-control="dismiss"]') ?? [])
			];
			const index = buttons.findIndex((button) => item.contains(button));
			const next = buttons[index + 1] ?? buttons[index - 1];
			if (next) next.focus();
			else if (returnFocus?.isConnected && !stack?.contains(returnFocus)) returnFocus.focus();
			else anchor?.focus();
		}
		onDismiss(id, 'dismiss');
	}
</script>

<svelte:window bind:innerHeight={viewportHeight} />

<div
	class="origin"
	bind:this={anchor}
	tabindex="-1"
	data-knead="toast"
	data-placement={placement ? 'floating' : 'inline'}
>
	<!-- The announcements stay mounted at the origin even when the visual stack changes placement.
	     Only additions and changed text are announced; removing a toast isn't a new result. -->
	<div
		class="visually-hidden"
		role="status"
		aria-live="polite"
		aria-atomic="false"
		aria-relevant="additions text"
		data-part="toast-status"
	>
		{#if announced && announce}{#each announcements.filter((item) => statusOf(item) !== 'failed') as item (item.id)}
				<span aria-atomic="true">{item.title}. {copy(item)}</span>
			{/each}{/if}
	</div>
	<div
		class="visually-hidden"
		role="alert"
		aria-live="assertive"
		aria-atomic="false"
		aria-relevant="additions text"
		data-part="toast-alert"
	>
		{#if announced && announce}{#each announcements.filter((item) => statusOf(item) === 'failed') as item (item.id)}
				<span aria-atomic="true">{item.title}. {copy(item)}</span>
			{/each}{/if}
	</div>

	{#if items.length}
		<Portal to={portal?.target ?? undefined} disabled={!placement}>
			<section
				{@attach mountStack}
				{@attach watchFit}
				{...scope?.attributes}
				data-knead-theme={scope?.attributes['data-knead-theme'] ??
					(ceiling !== 'full' ? '' : undefined)}
				data-motion={policy}
				style={scope?.style}
				style:--knead-toast-inset={Math.max(0, port.bottomInset || 0) + 'px'}
				class={['stack', placement && 'floating']}
				data-part="toast-stack"
				data-scrolls={placement && scrolls ? '' : undefined}
				aria-label={label}
			>
				{#each items as item (item.id)}
					<div
						class="toast"
						data-part="toast-item"
						data-toast-id={item.id}
						data-state={statusOf(item)}
						role="group"
						aria-label={item.title}
						onpointerenter={() => lifetime.pause(item.id, 'hover', true)}
						onpointerleave={() => lifetime.pause(item.id, 'hover', false)}
						onpointercancel={() => lifetime.pause(item.id, 'hover', false)}
						onfocusin={(event) => focusIn(item.id, event)}
						onfocusout={(event) => focusOut(item.id, event)}
						{@attach entrance}
					>
						<div class="words">
							<strong>{item.title}</strong>
							{#if copy(item)}<span data-part="toast-message">{copy(item)}</span>{/if}
						</div>
						<div class="actions">
							{#if item.action}
								<Button
									size="sm"
									variant="secondary"
									data-control="action"
									disabled={item.action.disabled || !onAction}
									onclick={() => onAction?.(item.id)}>{item.action.label}</Button
								>
							{/if}
							<Button
								size="sm"
								variant="quiet"
								data-control="dismiss"
								aria-label={'Dismiss ' + item.title}
								onclick={(event) => dismiss(item.id, event.currentTarget)}>Dismiss</Button
							>
						</div>
					</div>
				{/each}
			</section>
		</Portal>
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.origin {
			position: relative;
			min-inline-size: 0;
		}
		.origin:focus-visible {
			outline: 2px solid var(--knead-focus);
			outline-offset: 2px;
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.stack {
			box-sizing: border-box;
			display: grid;
			gap: var(--knead-space-2);
			min-inline-size: 0;
			max-inline-size: 100%;
			color: var(--knead-text);
			font-family: var(--knead-font-body);
		}
		.floating {
			position: fixed;
			inset-inline-end: var(--knead-space-4);
			inset-block-end: calc(var(--knead-toast-inset) + var(--knead-space-4));
			inline-size: min(25rem, calc(100% - 2 * var(--knead-space-4)));
			max-block-size: calc(100dvh - var(--knead-toast-inset) - 2 * var(--knead-space-4));
			z-index: var(--knead-layer-toast);
			padding: var(--knead-space-1);
		}
		.floating[data-scrolls] {
			overflow: auto;
			overscroll-behavior: contain;
		}
		.toast {
			box-sizing: border-box;
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: var(--knead-space-2);
			min-inline-size: 0;
			border: 1px solid var(--knead-border);
			border-inline-start: 3px solid var(--knead-tone-info-edge);
			border-radius: var(--knead-radius-container);
			padding: var(--knead-space-3);
			color: var(--knead-text);
			background: var(--knead-surface-raised);
			box-shadow: var(--knead-elevation-raised);
			animation-duration: var(--knead-duration-medium);
			animation-timing-function: var(--knead-ease);
		}
		.floating .toast {
			background-color: var(--knead-surface-floating);
			background-image: var(--knead-sheen-floating);
			box-shadow: var(--knead-elevation-floating);
		}
		.toast[data-state='confirmed'] {
			border-inline-start-color: var(--knead-tone-success-edge);
		}
		.toast[data-state='failed'] {
			border-inline-start-color: var(--knead-tone-danger-edge);
		}
		.words {
			display: grid;
			gap: var(--knead-space-1);
			min-inline-size: 0;
			flex: 1 1 9rem;
			overflow-wrap: anywhere;
			font-size: var(--knead-type-meta-size);
			line-height: var(--knead-type-body-leading);
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-1);
			max-inline-size: 100%;
		}
	}
</style>
