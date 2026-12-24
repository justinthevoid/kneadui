<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { ButtonProps } from './Button.svelte';
	import type { DialogCloseReason } from './Dialog.svelte';

	/** Why a drawer closed: Dialog's reasons, and `drag` when it was dragged to its edge. */
	export type DrawerCloseReason = DialogCloseReason | 'drag';

	/** The edge a drawer docks to, and is dragged toward to dismiss it. */
	export type DrawerSide = 'bottom' | 'right' | 'left';

	export interface DrawerProps {
		/** Controls visibility. Bind it, or update it from onclose. */
		open?: boolean;
		/** Visible heading and accessible name. */
		title: string;
		description?: string;
		/** The edge it docks to. */
		side?: DrawerSide;
		/** Escape, a press on the scrim, the close button and a drag dismiss when true. */
		dismissible?: boolean;
		closeLabel?: string;
		/** Called after the drawer closes for any reason. */
		onclose?: (reason: DrawerCloseReason) => void;
		size?: 'sm' | 'md' | 'lg';
		/** Element to focus on open. Defaults to the first focusable control. */
		initialFocus?: () => HTMLElement | null | undefined;
		/** Text for a built-in trigger Button, when the app doesn't drive `open` itself. */
		label?: string;
		/** Contents for a built-in trigger Button, in place of `label`. */
		trigger?: Snippet;
		/** The built-in trigger Button's variant. */
		variant?: ButtonProps['variant'];
		children: Snippet;
		/** Footer actions, such as Cancel and Confirm buttons. */
		actions?: Snippet;
		class?: string;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { Dialog as BitsDialog } from 'bits-ui';
	import X from '@lucide/svelte/icons/x';
	import { useKneadHost } from '../host/context.svelte.js';
	import { takeBottomSheetMark } from '../internal/drawer-hook.js';
	import {
		inDialogOf,
		portalTarget,
		useKneadPortal,
		useKneadScope
	} from '../internal/portal.svelte.js';
	import { useDrag } from '../motion/drag.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	let {
		open = $bindable(false),
		title,
		description,
		side = 'bottom',
		dismissible = true,
		closeLabel = 'Close',
		onclose,
		size = 'md',
		initialFocus,
		label,
		trigger,
		variant = 'secondary',
		children,
		actions,
		class: className = ''
	}: DrawerProps = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const descriptionId = `${uid}-description`;
	const regionId = `${uid}-drawer`;
	// BottomSheet renders this Drawer under its own hook (AD-15).
	const sheet = takeBottomSheetMark();
	// Parts read only the port (AD-6): the drawer floats over a scrim where the host allows floating
	// panels, and opens inline in place, as a labelled region, where it forbids them.
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	// The motion module plays the entrance and owns the drag's spring and its policy branches.
	const motion = useMotion();

	let floating = $derived(port.can('floatingPanels'));
	let anchor: HTMLElement | null = $state(null);
	let content: HTMLElement | null = $state(null);
	let panel: HTMLElement | null = $state(null);
	let region: HTMLElement | null = $state(null);
	let scrim: HTMLElement | null = $state(null);
	// Looked up again on each opening, as Popover does: a remounted Knead root's target is found and
	// a detached one never used. With no provider above: the first Knead root's target, if any.
	let target: HTMLElement | null = $derived.by(() => {
		void open;
		return portalTarget(portal);
	});
	// Inside a native modal <dialog> everything outside the top layer is inert, so the drawer stays
	// in place there, still over its scrim.
	let inDialog = $derived.by(() => {
		void open;
		return inDialogOf(anchor);
	});
	// Kept clear of what the host covers at the bottom of the frame (ChatGPT's composer).
	let inset = $derived(Math.max(0, port.bottomInset || 0));
	let hasTrigger = $derived(Boolean(trigger || label));

	let pendingReason: DrawerCloseReason = 'programmatic';
	let wasOpen = false;
	let returnTarget: HTMLElement | null = null;

	const drag = useDrag(motion, {
		side: () => side,
		panel: () => panel,
		enabled: () => floating && open && dismissible,
		ondismiss: () => requestClose('drag')
	});

	function requestClose(reason: DrawerCloseReason) {
		if (!open) return;
		pendingReason = reason;
		open = false;
	}

	// Every opening starts at rest; every closing reports its reason once.
	$effect(() => {
		const now = open;
		untrack(() => {
			if (now && !wasOpen) {
				drag.reset();
				pendingReason = 'programmatic';
				const active = document.activeElement;
				returnTarget = active instanceof HTMLElement ? active : null;
				// Bits moves focus into the floating drawer; inline, the drawer does.
				if (!floating) {
					void tick().then(() => {
						if (!open) return;
						(initialFocus?.() ?? region)?.focus({ preventScroll: true });
					});
				}
			} else if (!now && wasOpen) {
				const reason = pendingReason;
				pendingReason = 'programmatic';
				// Bits returns focus when the floating drawer closes; inline, the drawer does.
				const back = returnTarget;
				returnTarget = null;
				if (!floating && back?.isConnected) back.focus({ preventScroll: true });
				onclose?.(reason);
			}
			wasOpen = now;
		});
	});

	// Each opening plays the entrance once the panel exists: the panel rises from its edge and the
	// scrim fades in. Reduced turns both into the 120ms fade; none shows them at once.
	$effect(() => {
		const element = panel;
		const veil = scrim;
		if (!open || !floating || !element) return;
		const runs = untrack(() => {
			const values = motion.values(element);
			const from =
				side === 'bottom'
					? 'translateY(100%)'
					: side === 'right'
						? 'translateX(100%)'
						: 'translateX(-100%)';
			return [
				motion.play(
					element,
					[
						{ transform: from, opacity: 0, offset: 0 },
						{ opacity: 1, offset: 0.3 },
						{ transform: 'none', opacity: 1, offset: 1 }
					],
					{ duration: values.slow, easing: values.springCss }
				),
				veil
					? motion.play(veil, [{ opacity: 0 }, { opacity: 1 }], {
							duration: values.medium,
							easing: values.ease
						})
					: undefined
			];
		});
		return () => runs.forEach((run) => run?.stop());
	});

	// Inline there is no trap, but Escape inside the region still closes it. Handled here (default
	// prevented), so a native dialog around it doesn't close too.
	function escapeInline(element: HTMLElement) {
		const onkeydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented || !dismissible) return;
			event.preventDefault();
			requestClose('escape');
		};
		element.addEventListener('keydown', onkeydown);
		return () => element.removeEventListener('keydown', onkeydown);
	}

	function toggleInline() {
		if (open) requestClose('programmatic');
		else open = true;
	}
</script>

{#snippet surface()}
	<div
		bind:this={panel}
		class="surface"
		data-part="surface"
		data-draggable={floating && dismissible ? '' : undefined}
		data-dragging={drag.dragging ? '' : undefined}
		style:translate={floating ? drag.translate : undefined}
		style:opacity={floating ? drag.opacity : undefined}
	>
		<!-- A drag starts on the handle or the header, never in the body, so scrolling never drags. -->
		<div class="grip" data-part="grip" {...drag.handlers}>
			{#if side === 'bottom'}<span class="handle" data-part="handle" aria-hidden="true"></span>{/if}
			<header class="header">
				<div class="heading">
					<h2 id={titleId} class="title" data-part="title">{title}</h2>
					{#if description}
						<p id={descriptionId} class="description" data-part="description">{description}</p>
					{/if}
				</div>
				{#if dismissible}
					<button
						type="button"
						class="close"
						data-part="close"
						aria-label={closeLabel}
						onclick={() => requestClose('close-button')}
					>
						<span class="close-visual"><Icon icon={X} size={18} /></span>
					</button>
				{/if}
			</header>
		</div>
		<div class="body" data-part="body">{@render children()}</div>
		{#if actions}<footer class="footer" data-part="footer">{@render actions()}</footer>{/if}
	</div>
{/snippet}

{#snippet triggerContents()}
	{#if trigger}{@render trigger()}{:else}{label}{/if}
{/snippet}

<div
	bind:this={anchor}
	class="knead-drawer-anchor"
	data-placement={floating ? 'floating' : 'inline'}
>
	{#if floating}
		<BitsDialog.Root bind:open>
			{#if hasTrigger}
				<BitsDialog.Trigger>
					{#snippet child({ props })}
						<Button {...props} {variant} data-part="trigger">{@render triggerContents()}</Button>
					{/snippet}
				</BitsDialog.Trigger>
			{/if}
			<!-- Into the Knead root's one target; in place inside a dialog or with no target. -->
			<BitsDialog.Portal to={target ?? undefined} disabled={!target || inDialog}>
				<BitsDialog.Overlay bind:ref={scrim} style={scope?.style}>
					{#snippet child({ props })}
						<div {...props} {...scope?.attributes} class="scrim" data-part="scrim"></div>
					{/snippet}
				</BitsDialog.Overlay>
				<BitsDialog.Content
					bind:ref={content}
					style={scope?.style}
					preventBodyPointerEvents={false}
					onEscapeKeydown={(event) => {
						// Bits would close; the drawer closes itself, so it knows the reason.
						event.preventDefault();
						if (dismissible) requestClose('escape');
					}}
					onInteractOutside={(event) => {
						event.preventDefault();
						if (dismissible) requestClose('backdrop');
					}}
					onOpenAutoFocus={(event) => {
						const element = initialFocus?.();
						if (!element) return;
						event.preventDefault();
						element.focus();
					}}
				>
					{#snippet child({ props })}
						<!-- The nearest provider's scope, so tokens and the motion policy resolve here
						     whatever provider the target sits under (AD-14). -->
						<div
							{...props}
							{...scope?.attributes}
							class={['knead-drawer', 'floating', className]}
							data-knead={sheet ? 'bottom-sheet' : 'drawer'}
							data-side={side}
							data-size={size}
							data-placement="floating"
							aria-labelledby={titleId}
							aria-describedby={description ? descriptionId : undefined}
							style:--inset="{inset}px"
							style:contain="none"
						>
							{@render surface()}
						</div>
					{/snippet}
				</BitsDialog.Content>
			</BitsDialog.Portal>
		</BitsDialog.Root>
	{:else}
		{#if hasTrigger}
			<Button
				{variant}
				data-part="trigger"
				aria-expanded={open}
				aria-controls={open ? regionId : undefined}
				onclick={toggleInline}>{@render triggerContents()}</Button
			>
		{/if}
		{#if open}
			<!-- In the page's flow, in place: a labelled region with no scrim, no portal and no trap. -->
			<section
				bind:this={region}
				id={regionId}
				tabindex="-1"
				{@attach escapeInline}
				class={['knead-drawer', 'inline', className]}
				data-knead={sheet ? 'bottom-sheet' : 'drawer'}
				data-side={side}
				data-size={size}
				data-placement="inline"
				data-state="open"
				aria-labelledby={titleId}
				aria-describedby={description ? descriptionId : undefined}
			>
				{@render surface()}
			</section>
		{/if}
	{/if}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-drawer-anchor {
			display: contents;
		}
		.scrim {
			position: fixed;
			inset: 0;
			z-index: var(--knead-layer-drawer, 150);
			/* The scrim the house look puts behind a floating panel, softly blurred (DESIGN.md). */
			background: var(--knead-scrim, rgb(0 0 0 / 0.45));
			backdrop-filter: blur(var(--knead-scrim-blur, 6px));
		}
		.knead-drawer {
			box-sizing: border-box;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, system-ui, sans-serif);
		}
		.floating {
			position: fixed;
			z-index: var(--knead-layer-drawer, 150);
			display: flex;
			outline: none;
		}
		/* Bits focuses the panel itself when it holds nothing tabbable; inline focuses the region. */
		.knead-drawer:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.floating[data-side='bottom'] {
			inset-inline: 0;
			inset-block-end: var(--inset, 0px);
			margin-inline: auto;
			inline-size: min(100%, 36rem);
		}
		.floating[data-side='bottom'][data-size='sm'] {
			inline-size: min(100%, 28rem);
		}
		.floating[data-side='bottom'][data-size='lg'] {
			inline-size: min(100%, 48rem);
		}
		.floating:is([data-side='right'], [data-side='left']) {
			inset-block: 0 var(--inset, 0px);
			inline-size: min(100% - 2rem, 24rem);
		}
		.floating[data-side='right'] {
			inset-inline-end: 0;
		}
		.floating[data-side='left'] {
			inset-inline-start: 0;
		}
		.floating:is([data-side='right'], [data-side='left'])[data-size='sm'] {
			inline-size: min(100% - 2rem, 20rem);
		}
		.floating:is([data-side='right'], [data-side='left'])[data-size='lg'] {
			inline-size: min(100% - 2rem, 32rem);
		}

		.surface {
			position: relative;
			isolation: isolate;
			box-sizing: border-box;
			display: flex;
			flex-direction: column;
			inline-size: 100%;
			min-inline-size: 0;
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-page, var(--knead-radius-lg, 1.75rem));
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.5);
			overflow-wrap: anywhere;
		}
		/* Floating: the floating layer over the scrim, its sheen and its still grain (DESIGN.md). */
		.floating .surface {
			background-color: var(--knead-elevation-floating-surface, #ffffff);
			background-image: var(--knead-sheen-floating, none);
			box-shadow: var(--knead-elevation-floating, 0 12px 32px #0000002e);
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
			animation: none !important;
			pointer-events: none;
		}
		.floating[data-side='bottom'] .surface {
			max-block-size: calc(100dvh - var(--inset, 0px) - 1.5rem);
			border-block-end-width: 0;
			border-end-start-radius: 0;
			border-end-end-radius: 0;
			padding-block-end: env(safe-area-inset-bottom, 0px);
		}
		.floating:is([data-side='right'], [data-side='left']) .surface {
			block-size: 100%;
		}
		.floating[data-side='right'] .surface {
			border-inline-end-width: 0;
			border-start-end-radius: 0;
			border-end-end-radius: 0;
		}
		.floating[data-side='left'] .surface {
			border-inline-start-width: 0;
			border-start-start-radius: 0;
			border-end-start-radius: 0;
		}
		@media (min-width: 40rem) {
			.floating[data-side='bottom'] {
				padding-block-end: var(--knead-space-4, 1rem);
			}
			.floating[data-side='bottom'] .surface {
				border-block-end-width: 1px;
				border-radius: var(--knead-radius-page, var(--knead-radius-lg, 1.75rem));
			}
		}
		/* Inline: a raised panel in the page's flow. */
		.inline {
			display: block;
			inline-size: 100%;
			max-inline-size: 36rem;
		}
		.inline .surface {
			border-radius: var(--knead-radius-container, var(--knead-radius-md, 1rem));
			background-color: var(--knead-elevation-raised-surface, #ffffff);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-raised, 0 1px 3px #0000001f);
		}

		.grip {
			display: flex;
			flex-direction: column;
			flex: none;
		}
		[data-draggable] > .grip {
			cursor: grab;
			/* The grip is the drag's input: the browser neither scrolls nor selects from it. */
			touch-action: none;
			-webkit-user-select: none;
			user-select: none;
		}
		[data-dragging] > .grip {
			cursor: grabbing;
		}
		.handle {
			align-self: center;
			inline-size: 2.5rem;
			block-size: 0.3rem;
			margin-block-start: var(--knead-space-2, 0.5rem);
			border-radius: var(--knead-radius-full, var(--knead-radius-pill, 999px));
			background: var(--knead-border, #d2cbc0);
		}
		.header {
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: var(--knead-space-3, 0.75rem);
			padding: var(--knead-space-5, 1.25rem) var(--knead-space-5, 1.25rem)
				var(--knead-space-3, 0.75rem);
		}
		.heading {
			min-inline-size: 0;
		}
		.title {
			margin: 0;
			font-size: var(--knead-type-section-size, 1.125rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		.description {
			margin: var(--knead-space-1, 0.25rem) 0 0;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: 1.5;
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
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			cursor: pointer;
		}
		.close-visual {
			display: flex;
			flex: 1;
			align-items: center;
			justify-content: center;
			border-radius: inherit;
			transition: transform var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		.close:active .close-visual {
			transform: scale(var(--knead-press-scale, 0.96));
		}
		.close:focus-visible {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 0;
		}
		.body {
			flex: 1 1 auto;
			min-block-size: 0;
			overflow: auto;
			overscroll-behavior: contain;
			padding: 0 var(--knead-space-5, 1.25rem) var(--knead-space-5, 1.25rem);
		}
		.footer {
			display: flex;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: var(--knead-space-2, 0.5rem);
			padding: var(--knead-space-3, 0.75rem) var(--knead-space-5, 1.25rem)
				var(--knead-space-5, 1.25rem);
			border-block-start: 1px solid var(--knead-border, #d2cbc0);
		}
		@media (prefers-reduced-motion: reduce) {
			.close-visual {
				transition: none;
			}
			.close:active .close-visual {
				transform: none;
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
