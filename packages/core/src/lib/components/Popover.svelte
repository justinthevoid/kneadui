<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { ButtonProps } from './Button.svelte';

	export interface PopoverProps {
		/**
		 * The trigger's text, or its accessible name when `iconOnly`; it names the popover unless
		 * `title` is set.
		 */
		label: string;
		/** A heading at the top of the content that names the popover. */
		title?: string;
		open?: boolean;
		/** Fires with the new state on every open and close. */
		onOpenChange?: (open: boolean) => void;
		/** The trigger Button's variant. */
		variant?: ButtonProps['variant'];
		/** The trigger Button's size. */
		size?: ButtonProps['size'];
		/** Where a floating popover opens from its trigger. */
		side?: 'top' | 'right' | 'bottom' | 'left';
		align?: 'start' | 'center' | 'end';
		/** The close button's accessible name and text. */
		closeLabel?: string;
		/** Trigger contents in place of `label`. */
		trigger?: Snippet;
		/** An imported icon component shown in the trigger, decorative beside or in place of `label`. */
		icon?: ButtonProps['icon'];
		/** Shows only `icon` or `trigger`; `label` becomes the trigger's accessible name. */
		iconOnly?: boolean;
		children: Snippet;
		class?: string;
		/** The popover's root element, bindable. */
		ref?: HTMLElement | null;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { Popover as BitsPopover } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import {
		inDialogOf,
		portalTarget,
		useKneadPortal,
		useKneadScope
	} from '../internal/portal.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import Button from './Button.svelte';

	let {
		label,
		title,
		open = $bindable(false),
		onOpenChange,
		variant = 'secondary',
		size,
		side = 'bottom',
		align = 'start',
		closeLabel = 'Close',
		trigger,
		icon,
		iconOnly = false,
		children,
		class: className = '',
		ref = $bindable(null)
	}: PopoverProps = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	// Parts read only the port (AD-6): a panel floats where the host allows floating panels, and
	// sits inline after its trigger where it forbids them or doesn't say.
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	// The motion module skips the entrance while restricted and completes it when policy tightens.
	const motion = useMotion();

	let floating = $derived(port.can('floatingPanels'));
	// Looked up again on each opening (both read `open`), so a Knead root mounted or remounted
	// since is found and a detached target is never used. With no provider above: the first Knead
	// root's target in the document, if there is one.
	let target: HTMLElement | null = $derived.by(() => {
		void open;
		return portalTarget(portal);
	});
	// Inside a native modal <dialog> (Dialog uses showModal()) everything outside the top layer is
	// inert, so the content stays in place there: still floating, positioned by Bits.
	let inDialog = $derived.by(() => {
		void open;
		return inDialogOf(ref);
	});
	// Kept clear of what the host covers at the bottom of the frame (ChatGPT's composer).
	let collisionPadding = $derived({ top: 8, right: 8, bottom: 8 + port.bottomInset, left: 8 });
	let naming = $derived(title ? { 'aria-labelledby': titleId } : { 'aria-label': label });
	let content: HTMLElement | null = $state(null);

	// Each opening plays the entrance once its content exists; closing is instant, so a close
	// stops it where it is (the CSS resting state shows).
	$effect(() => {
		const element = content;
		if (!open || !element) return;
		// Timing comes from the content's computed animation-duration and timing function.
		const run = untrack(() =>
			motion.play(element, [
				{ opacity: 0, transform: 'scale(0.96)' },
				{ opacity: 1, transform: 'none' }
			])
		);
		return () => run?.stop();
	});
</script>

{#snippet body()}
	{#if title}<h2 class="title" id={titleId} data-part="title">{title}</h2>{/if}
	<div class="body">{@render children()}</div>
	<div class="footer">
		<BitsPopover.Close>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="sm" data-part="close">{closeLabel}</Button>
			{/snippet}
		</BitsPopover.Close>
	</div>
{/snippet}

<div
	bind:this={ref}
	class={['knead-popover', className]}
	data-knead="popover"
	data-placement={floating ? 'floating' : 'inline'}
	data-state={open ? 'open' : 'closed'}
>
	<BitsPopover.Root bind:open onOpenChange={(next) => onOpenChange?.(next)}>
		<BitsPopover.Trigger>
			{#snippet child({ props })}
				<Button {...props} {variant} {size} {icon} {iconOnly} {label}>
					{#if trigger}{@render trigger()}{:else if !iconOnly || !icon}{label}{/if}
				</Button>
			{/snippet}
		</BitsPopover.Trigger>
		{#if floating}
			<!-- Into the Knead root's one target; in place inside a dialog or with no target. -->
			<BitsPopover.Portal to={target ?? undefined} disabled={!target || inDialog}>
				<BitsPopover.Content
					bind:ref={content}
					{side}
					{align}
					sideOffset={6}
					{collisionPadding}
					style={scope?.style}
				>
					{#snippet child({ wrapperProps, props })}
						<div {...wrapperProps}>
							<!-- The nearest provider's scope, so tokens and the motion policy resolve here
							     whatever provider the target sits under (AD-14). -->
							<div
								{...props}
								{...scope?.attributes}
								{...naming}
								class="content floating"
								role="dialog"
								data-part="content"
							>
								{@render body()}
							</div>
						</div>
					{/snippet}
				</BitsPopover.Content>
			</BitsPopover.Portal>
		{:else}
			<!-- In the page's flow, tabbable in and out like a disclosure: no trap, no autofocus. -->
			<BitsPopover.ContentStatic
				bind:ref={content}
				trapFocus={false}
				onOpenAutoFocus={(event) => event.preventDefault()}
			>
				{#snippet child({ props })}
					<div {...props} {...naming} class="content inline" role="dialog" data-part="content">
						{@render body()}
					</div>
				{/snippet}
			</BitsPopover.ContentStatic>
		{/if}
	</BitsPopover.Root>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-popover {
			display: inline-flex;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		.content {
			box-sizing: border-box;
			display: grid;
			gap: var(--knead-space-3, 0.75rem);
			min-inline-size: 0;
			padding: var(--knead-space-card-pad-block, var(--knead-space-4, 1rem))
				var(--knead-space-card-pad-inline, var(--knead-space-4, 1rem));
			border: 1px solid var(--knead-border, #d9d4cb);
			/* A floating panel takes the page corner (DESIGN.md). */
			border-radius: var(--knead-radius-page, var(--knead-radius-md, 0.85rem));
			color: var(--knead-text, #292825);
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.5);
			overflow-wrap: anywhere;
			/* Resolve public timing tokens through CSS without assigning an animation name. */
			animation-duration: var(--knead-duration-normal, 200ms);
			animation-timing-function: var(--knead-ease, ease);
		}
		.content:focus-visible {
			outline: 3px solid var(--knead-focus, #7463d0);
			outline-offset: 3px;
		}
		.floating {
			/* Bits copies this onto its floating wrapper: the shared order for floating parts. */
			z-index: var(--knead-layer-popover, 110);
			inline-size: max-content;
			max-inline-size: min(22rem, var(--bits-popover-content-available-width, 100vw));
			background-color: var(--knead-elevation-floating-surface, #fffefa);
			background-image: var(--knead-sheen-floating, none);
			box-shadow: var(--knead-elevation-floating, 0 12px 32px #0000002e);
			transform-origin: var(--bits-popover-content-transform-origin, top left);
		}
		.inline {
			position: static;
			max-inline-size: min(22rem, 100%);
			background-color: var(--knead-elevation-raised-surface, #fffefa);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-raised, 0 1px 3px #0000001f);
			transform-origin: top left;
		}
		.title {
			margin: 0;
			font-size: var(--knead-type-section-size, 0.95rem);
			font-weight: var(--knead-type-section-weight, 650);
			line-height: 1.3;
		}
		.body {
			min-inline-size: 0;
		}
		.body > :global(:first-child) {
			margin-block-start: 0;
		}
		.body > :global(:last-child) {
			margin-block-end: 0;
		}
		.footer {
			display: flex;
			justify-content: flex-end;
		}
		@media (forced-colors: active) {
			.content {
				border-color: CanvasText;
			}
		}
	}
</style>
