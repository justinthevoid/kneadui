<script lang="ts">
	// The menu a Menu or the widget board's context menu opens: Bits UI's menu content in the house
	// look, floating where the host allows it and inline in the page where it doesn't. It belongs
	// inside a DropdownMenu.Root, which owns whether it is open.
	import { untrack, type ComponentProps, type Snippet } from 'svelte';
	import { DropdownMenu as BitsMenu } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import { inDialogOf, portalTarget, useKneadPortal, useKneadScope } from './portal.svelte.js';

	type ContentProps = ComponentProps<typeof BitsMenu.Content>;
	interface Props {
		open: boolean;
		/** The menu's accessible name, as attributes. */
		naming: { 'aria-label': string } | { 'aria-labelledby': string };
		side?: ContentProps['side'];
		align?: ContentProps['align'];
		/** Where it opens when that isn't a trigger. */
		anchor?: ContentProps['customAnchor'];
		/** The element that opens it, to tell whether that is inside a dialog. */
		origin: HTMLElement | null | undefined;
		/** Runs as the menu closes. Prevent the event to put focus somewhere other than the trigger. */
		onclosefocus?: (event: Event) => void;
		onkeydown?: (event: KeyboardEvent) => void;
		children: Snippet;
	}
	let {
		open,
		naming,
		side = 'bottom',
		align = 'start',
		anchor,
		origin,
		onclosefocus,
		onkeydown,
		children
	}: Props = $props();

	// Parts read only the port (AD-6): the menu floats where the host allows floating panels, and
	// sits inline after its trigger where it forbids them or doesn't say.
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	// The motion module skips the entrance while restricted and completes it when policy tightens.
	const motion = useMotion();

	let floating = $derived(port.can('floatingPanels'));
	// Looked up again on each opening, as Popover does: a remounted Knead root's target is found and
	// a detached one never used. With no provider above: the first Knead root's target, if any.
	let target: HTMLElement | null = $derived.by(() => {
		void open;
		return portalTarget(portal);
	});
	// Inside a native modal <dialog> everything outside the top layer is inert, so the menu stays in
	// place there: still floating, positioned by Bits.
	let inDialog = $derived.by(() => {
		void open;
		return inDialogOf(origin);
	});
	// Kept clear of what the host covers at the bottom of the frame (ChatGPT's composer).
	let collisionPadding = $derived({ top: 8, right: 8, bottom: 8 + port.bottomInset, left: 8 });
	let content: HTMLElement | null = $state(null);

	// Each opening plays the entrance once its content exists; closing is instant.
	$effect(() => {
		const element = content;
		if (!open || !element) return;
		const run = untrack(() =>
			motion.play(element, [
				{ opacity: 0, transform: 'scale(0.96)' },
				{ opacity: 1, transform: 'none' }
			])
		);
		return () => run?.stop();
	});
</script>

{#if floating}
	<!-- Into the Knead root's one target; in place inside a dialog or with no target. -->
	<BitsMenu.Portal to={target ?? undefined} disabled={!target || inDialog}>
		<BitsMenu.Content
			bind:ref={content}
			{side}
			{align}
			sideOffset={6}
			preventScroll={false}
			{collisionPadding}
			customAnchor={anchor}
			onCloseAutoFocus={onclosefocus}
			{onkeydown}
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
						data-part="content"
					>
						{@render children()}
					</div>
				</div>
			{/snippet}
		</BitsMenu.Content>
	</BitsMenu.Portal>
{:else}
	<!-- In the page's flow after the trigger, with the same keyboard pattern. -->
	<!-- Like Popover, an open menu leaves the page scrollable (Bits locks it by default). -->
	<BitsMenu.ContentStatic
		bind:ref={content}
		preventScroll={false}
		onCloseAutoFocus={onclosefocus}
		{onkeydown}
	>
		{#snippet child({ props })}
			<div {...props} {...naming} class="content inline" data-part="content">
				{@render children()}
			</div>
		{/snippet}
	</BitsMenu.ContentStatic>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.content {
			box-sizing: border-box;
			display: grid;
			gap: 2px;
			min-inline-size: 12rem;
			padding: var(--knead-space-2, 0.5rem);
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
		.floating {
			/* Bits copies this onto its floating wrapper: the shared order for floating parts. */
			z-index: var(--knead-layer-menu, 100);
			inline-size: max-content;
			max-inline-size: min(22rem, var(--bits-dropdown-menu-content-available-width, 100vw));
			max-block-size: var(--bits-dropdown-menu-content-available-height, none);
			overflow-y: auto;
			background-color: var(--knead-elevation-floating-surface, #fffefa);
			background-image: var(--knead-sheen-floating, none);
			box-shadow: var(--knead-elevation-floating, 0 12px 32px #0000002e);
			transform-origin: var(--bits-dropdown-menu-content-transform-origin, top left);
		}
		.inline {
			position: static;
			min-inline-size: min(12rem, 100%);
			max-inline-size: min(22rem, 100%);
			background-color: var(--knead-elevation-raised-surface, #fffefa);
			background-image: var(--knead-sheen-raised, none);
			box-shadow: var(--knead-elevation-raised, 0 1px 3px #0000001f);
			transform-origin: top left;
		}
		@media (forced-colors: active) {
			.content {
				border-color: CanvasText;
			}
		}
	}
</style>
