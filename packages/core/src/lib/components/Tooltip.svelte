<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { ButtonProps } from './Button.svelte';

	export interface TooltipProps {
		/** Independent accessible button name. Also the visible label without a trigger snippet. */
		label: string;
		/** Supplementary, noninteractive description. */
		text: string;
		/** Button contents (for example, an imported icon). Not a second button. */
		trigger?: Snippet;
		iconOnly?: boolean;
		variant?: ButtonProps['variant'];
		size?: ButtonProps['size'];
		disabled?: boolean;
		/**
		 * Hides a disabled button's explanation from sight and still speaks it. Without this it shows
		 * beside the button.
		 */
		hideDisabledHint?: boolean;
		/** Makes the button a toggle, with Button's selected look when true. */
		'aria-pressed'?: ButtonProps['aria-pressed'];
		/** Class for the button; `class` goes on the root around it. */
		buttonClass?: string;
		onclick?: ButtonProps['onclick'];
		side?: 'top' | 'right' | 'bottom' | 'left';
		align?: 'start' | 'center' | 'end';
		/** Delay for pointer hover; keyboard focus opens immediately. */
		delayDuration?: number;
		class?: string;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { Tooltip as BitsTooltip } from 'bits-ui';
	import { useKneadHost } from '../host/context.svelte.js';
	import {
		inDialogOf,
		portalTarget,
		useKneadPortal,
		useKneadScope
	} from '../internal/portal.svelte.js';
	import { useMotion } from '../motion/motion.svelte.js';
	import { elementCeiling, resolveMotionPolicy } from '../motion/policy.js';
	import { observeElementCeiling } from '../motion/ceiling.js';
	import type { ResolvedMotion } from '../types.js';
	import Button from './Button.svelte';

	let {
		label,
		text,
		trigger,
		iconOnly = false,
		variant = 'secondary',
		size,
		disabled = false,
		hideDisabledHint = false,
		'aria-pressed': pressed,
		buttonClass,
		onclick,
		side = 'top',
		align = 'center',
		delayDuration = 350,
		class: className
	}: TooltipProps = $props();

	const uid = $props.id();
	const hintId = uid + '-hint';
	const popupId = uid + '-tooltip';
	const port = useKneadHost();
	const portal = useKneadPortal();
	const scope = useKneadScope();
	const motion = useMotion();
	const tether = BitsTooltip.createTether();
	let root = $state<HTMLDivElement | undefined>();
	let content = $state<HTMLElement | null>(null);
	let open = $state(false);
	let inheritedDisabled = $state(false);
	let triggerCeiling = $state<ResolvedMotion>('full');
	const popupPolicy = $derived(
		resolveMotionPolicy(motion.policy === 'full' ? 'system' : motion.policy, triggerCeiling, false)
	);
	// A disabled action cannot receive keyboard focus. Its reason remains visible instead.
	const floating = $derived(port.can('floatingPanels') && !disabled && !inheritedDisabled);
	$effect(() => {
		const element = root;
		if (!element) return;
		triggerCeiling = elementCeiling(element);
		return observeElementCeiling(element, (next) => {
			triggerCeiling = next;
		});
	});
	$effect(() => {
		void disabled;
		const element = root;
		if (!element) return;
		const measure = () => {
			inheritedDisabled = element.querySelector('button')?.matches(':disabled') ?? false;
		};
		measure();
		const observer = new MutationObserver(measure);
		for (let parent = element.parentElement; parent; parent = parent.parentElement) {
			if (parent.tagName === 'FIELDSET')
				observer.observe(parent, {
					attributes: true,
					attributeFilter: ['disabled'],
					childList: true
				});
		}
		return () => observer.disconnect();
	});
	const isOpen = $derived(floating && open);
	const delay = $derived(Number.isFinite(delayDuration) ? Math.max(0, delayDuration) : 350);
	// Text that only repeats the name is shown, never spoken a second time.
	const repeatsName = $derived(text.trim().toLowerCase() === label.trim().toLowerCase());
	const description = $derived(
		repeatsName ? undefined : isOpen && content?.isConnected ? popupId : hintId
	);
	const target = $derived.by(() => {
		void isOpen;
		return portalTarget(portal);
	});
	const inDialog = $derived(inDialogOf(root));
	const collisionPadding = $derived({ top: 8, left: 8, right: 8, bottom: 8 + port.bottomInset });

	$effect(() => {
		if (!floating) {
			// Cancel Bits' pending hover timer as well as the visible popup.
			untrack(() => tether.close());
			open = false;
		}
	});

	$effect(() => {
		const element = content;
		if (!isOpen || !element) return;
		const run = untrack(() => motion.play(element, [{ opacity: 0 }, { opacity: 1 }]));
		return () => run?.stop();
	});
</script>

<div
	bind:this={root}
	class={['knead-tooltip', className]}
	data-knead="tooltip"
	data-placement={floating ? 'floating' : 'inline'}
	data-state={isOpen ? 'open' : 'closed'}
	data-disabled-hint={hideDisabledHint ? 'hidden' : undefined}
>
	<BitsTooltip.Provider delayDuration={delay}>
		<BitsTooltip.Root bind:open disabled={!floating} {tether}>
			<BitsTooltip.Trigger {disabled} {onclick}>
				{#snippet child({ props })}
					<Button
						{...props}
						{variant}
						{size}
						{iconOnly}
						{disabled}
						class={buttonClass}
						aria-pressed={pressed}
						aria-label={label}
						aria-describedby={description}
					>
						{#if trigger}{@render trigger()}{:else}{label}{/if}
					</Button>
				{/snippet}
			</BitsTooltip.Trigger>
			{#if isOpen}
				<BitsTooltip.Portal to={target ?? undefined} disabled={!target || inDialog}>
					<BitsTooltip.Content
						id={popupId}
						bind:ref={content}
						{side}
						{align}
						sideOffset={6}
						{collisionPadding}
						hideWhenDetached={true}
						style={scope?.style}
					>
						{#snippet child({ wrapperProps, props })}
							<div {...wrapperProps}>
								<div
									{...props}
									{...scope?.attributes}
									data-knead-theme={scope?.attributes['data-knead-theme'] ??
										(triggerCeiling !== 'full' ? '' : undefined)}
									data-motion={popupPolicy}
									role="tooltip"
									class="content floating"
									data-part="content"
								>
									{text}
								</div>
							</div>
						{/snippet}
					</BitsTooltip.Content>
				</BitsTooltip.Portal>
			{/if}
		</BitsTooltip.Root>
	</BitsTooltip.Provider>
	<!-- Always-present description. Hidden elements may still name aria-describedby. -->
	<span
		id={hintId}
		hidden={floating}
		aria-hidden={repeatsName || undefined}
		class={['hint', hideDisabledHint && (disabled || inheritedDisabled) && 'visually-hidden']}
		data-part="hint">{text}</span
	>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-tooltip {
			display: inline-flex;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			max-inline-size: 100%;
			vertical-align: middle;
		}
		.hint,
		.content {
			box-sizing: border-box;
			min-inline-size: 0;
			overflow-wrap: anywhere;
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-meta-size, 0.875rem);
			line-height: var(--knead-type-body-leading, 1.45);
		}
		.hint {
			max-inline-size: 100%;
			color: var(--knead-text-secondary, GrayText);
			background-color: var(--knead-surface-desk, Canvas);
			padding: var(--knead-space-1, 0.25rem) var(--knead-space-2, 0.5rem);
			border-radius: var(--knead-radius-inner, 0.5rem);
		}
		.hint[hidden] {
			display: none !important;
		}
		.knead-tooltip:not([data-disabled-hint='hidden']):has(:global(button:disabled)) .hint[hidden] {
			display: block !important;
		}
		.knead-tooltip[data-disabled-hint='hidden'] {
			position: relative;
		}
		.hint.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.floating {
			z-index: var(--knead-layer-tooltip, 120);
			inline-size: max-content;
			max-inline-size: min(18rem, var(--bits-tooltip-content-available-width, 100vw));
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
			border: 1px solid var(--knead-border, GrayText);
			border-radius: var(--knead-radius-inner, 0.5rem);
			color: var(--knead-text, CanvasText);
			background-color: var(--knead-surface-floating, Canvas);
			background-image: var(--knead-sheen-floating, none);
			box-shadow: var(--knead-elevation-floating, none);
			animation-duration: var(--knead-duration-fast, 120ms);
			animation-timing-function: var(--knead-ease, ease);
		}
		@media (forced-colors: active) {
			.floating {
				border-color: CanvasText;
			}
		}
	}
</style>
