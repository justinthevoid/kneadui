<script lang="ts" module>
	export interface ChoiceOption {
		value: string;
		label: string;
		disabled?: boolean;
		/** Full accessible label when the visible wording is shorter. */
		ariaLabel?: string;
		/** Optional abbreviated visible label and an ordinal, not a percentage. */
		short?: string;
		number?: number;
	}
</script>

<script lang="ts">
	import { RadioGroup as BitsRadio } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import { nextRovingIndex } from '../internal/roving.js';

	interface Props {
		label: string;
		options: readonly ChoiceOption[];
		value?: string;
		onchange?: (value: string) => void;
		hideLabel?: boolean;
		disabled?: boolean;
		size?: 'sm' | 'md';
		item?: Snippet<[ChoiceOption, boolean]>;
		name?: string;
		class?: string;
		appearance: 'segmented' | 'radio';
		orientation: 'horizontal' | 'vertical';
		hideIndicator?: boolean;
		layout?: 'row' | 'stacked';
		activation?: 'automatic' | 'manual';
	}

	let {
		label,
		options,
		value = $bindable(),
		onchange,
		hideLabel = false,
		disabled = false,
		size = 'md',
		item,
		name,
		class: className,
		appearance,
		orientation,
		hideIndicator = false,
		layout = 'row',
		activation = 'automatic'
	}: Props = $props();
	const uid = $props.id();
	const groupName = $derived(name ?? uid + '-segment');
	// Keep the legacy native SegmentedControl form semantics, including generated names.
	// Explicitly named RadioGroup controls also use native form participation.
	// Bits owns the group wrapper; native inputs preserve reset and same-name exclusion.
	const native = $derived(appearance === 'segmented' || name !== undefined);
	const selected = $derived(options.find((option) => option.value === value));
	const stop = $derived(
		disabled
			? undefined
			: selected && !selected.disabled
				? selected
				: options.find((option) => !option.disabled)
	);
	// Manual activation: the tab stop follows the keyboard inside the group, else the selection.
	let focused = $state<string | undefined>();
	const manual = $derived(activation === 'manual');
	const tabStop = $derived(
		manual && !disabled && options.some((option) => option.value === focused && !option.disabled)
			? focused
			: stop?.value
	);
	const encode = (raw: string) => 'choice:' + raw;

	function select(next: string) {
		if (
			disabled ||
			next === value ||
			!options.some((option) => option.value === next && !option.disabled)
		)
			return;
		value = next;
		onchange?.(next);
	}

	/**
	 * Moves focus without choosing, which is all manual activation wants. Bits UI has no such
	 * option, and its own arrow handling chooses once a value is set. Returns whether the key was a
	 * navigation key.
	 */
	function moveFocus(event: KeyboardEvent, from: ChoiceOption) {
		if (event.ctrlKey || event.metaKey || event.altKey) return false;
		const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
		const next = nextRovingIndex(
			event.key,
			options.indexOf(from),
			options.map((option) => !!option.disabled),
			{
				orientation: /^Arrow(Up|Down)$/.test(event.key) ? 'vertical' : 'horizontal',
				rtl: !!group && getComputedStyle(group).direction === 'rtl'
			}
		);
		if (next < 0) return false;
		event.preventDefault();
		group?.querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"]').item(next)?.focus();
		return true;
	}

	/**
	 * Arrows choose as they move, as native radios do. Safari's own stop at either end instead of
	 * going round, so every browser gets the same handling.
	 */
	function moveChoice(event: KeyboardEvent, from: ChoiceOption) {
		if (!event.key.startsWith('Arrow') || !moveFocus(event, from)) return;
		const root = (event.currentTarget as HTMLElement).getRootNode() as Document | ShadowRoot;
		(root.activeElement as HTMLElement | null)?.click();
	}
</script>

{#snippet choiceVisual(option: ChoiceOption, checked: boolean)}
	<span class="visual">
		{#if appearance === 'radio' && !hideIndicator}<span class="indicator" aria-hidden="true"
			></span>{/if}
		{#if item}
			{@render item(option, checked)}
		{:else}
			{#if option.number !== undefined}<span class="ordinal" aria-hidden="true"
					>{option.number}</span
				>{/if}
			<span class="option-label">{option.short || option.label}</span>
		{/if}
	</span>
{/snippet}

<BitsRadio.Root
	bind:value={() => (selected ? encode(selected.value) : ''), (next) => select(next.slice(7))}
	{disabled}
	{orientation}
	loop
>
	{#snippet child({ props })}
		<div
			{...props}
			class={['knead-segmented', className]}
			data-knead={appearance === 'segmented' ? 'segmented-control' : 'radio-group'}
			data-appearance={appearance}
			data-size={size}
			data-indicator={hideIndicator ? 'hidden' : undefined}
			data-layout={layout === 'stacked' ? 'stacked' : undefined}
			aria-labelledby={uid + '-label'}
		>
			<span id={uid + '-label'} class={['group-label', hideLabel && 'visually-hidden']}
				>{label}</span
			>
			<div
				class="track"
				onfocusin={(event) => {
					focused = (event.target as HTMLElement).closest<HTMLElement>('[data-choice-value]')
						?.dataset.choiceValue;
				}}
				onfocusout={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null))
						focused = undefined;
				}}
			>
				{#each options as option (option.value)}
					{@const checked = option.value === value}
					{#if native}
						<label
							class="segment native"
							data-checked={checked}
							data-disabled={disabled || option.disabled ? 'true' : undefined}
							data-choice-value={appearance === 'radio' ? option.value : undefined}
						>
							<input
								type="radio"
								name={groupName}
								value={option.value}
								{checked}
								disabled={disabled || option.disabled}
								aria-label={option.ariaLabel ?? (appearance === 'radio' ? option.label : undefined)}
								tabindex={manual && focused !== undefined && focused !== option.value
									? -1
									: undefined}
								onkeydown={manual
									? (event) => {
											if (moveFocus(event, option) || event.key !== 'Enter') return;
											// A native radio leaves Enter to the form.
											event.preventDefault();
											event.currentTarget.click();
										}
									: (event) => moveChoice(event, option)}
								onchange={() => select(option.value)}
							/>
							{@render choiceVisual(option, checked)}
						</label>
					{:else}
						<BitsRadio.Item value={encode(option.value)} disabled={disabled || option.disabled}>
							{#snippet child({ props: radioProps })}
								<button
									{...radioProps}
									class="segment"
									aria-label={option.ariaLabel ??
										(appearance === 'radio' ? option.label : undefined)}
									data-checked={checked}
									data-disabled={disabled || option.disabled ? '' : undefined}
									data-choice-value={option.value}
									tabindex={option.value === tabStop ? 0 : -1}
									onkeydown={(event) => {
										if (manual) {
											// Enter chooses through the button's own click.
											if (
												!moveFocus(event, option) &&
												event.key === ' ' &&
												typeof radioProps.onkeydown === 'function'
											)
												radioProps.onkeydown(event);
											return;
										}
										const noSelection = !selected;
										if (typeof radioProps.onkeydown === 'function') radioProps.onkeydown(event);
										// Bits 2.21 moves focus but does not select on arrow focus
										// from an empty group. Keep Knead's native-radio behavior.
										if (
											noSelection &&
											event.defaultPrevented &&
											['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(
												event.key
											)
										) {
											const target = event.currentTarget.ownerDocument.activeElement;
											if (
												target instanceof HTMLButtonElement &&
												target.closest('[role="radiogroup"]') ===
													event.currentTarget.closest('[role="radiogroup"]')
											) {
												const next = target.dataset.choiceValue;
												if (next !== undefined) select(next);
											}
										}
									}}
								>
									{@render choiceVisual(option, checked)}
								</button>
							{/snippet}
						</BitsRadio.Item>
					{/if}
				{/each}
			</div>
			<!-- Preserve native form data: no selection or disabled selection submits nothing. -->
			{#if !native && selected && !disabled && !selected.disabled}
				<input type="hidden" name={groupName} value={selected.value} />
			{/if}
		</div>
	{/snippet}
</BitsRadio.Root>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-segmented {
			display: inline-grid;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
		}
		.group-label {
			font-size: var(--knead-type-label-size, 0.8rem);
			font-weight: var(--knead-type-label-weight, 650);
		}
		.visually-hidden {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.track {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			padding: var(--knead-space-1, 0.25rem);
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-md, 1rem);
			background: var(--knead-surface-muted, #e9e4dc);
		}
		.segment {
			position: relative;
			display: flex;
			flex: 1 1 auto;
			min-inline-size: var(--knead-target-size, 0px);
			min-block-size: max(
				var(--knead-control-size, 2.75rem) - 0.5rem - 2px,
				var(--knead-target-size, 0px)
			);
			border: 0;
			padding: 0;
			background: transparent;
			font: inherit;
			border-radius: calc(var(--knead-radius-md, 1rem) - 0.25rem);
			cursor: pointer;
			touch-action: manipulation;
		}

		.native input {
			position: absolute;
			inset: 0;
			margin: 0;
			opacity: 0;
			cursor: inherit;
		}
		.visual {
			display: flex;
			flex: 1;
			align-items: center;
			justify-content: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			padding: 0.35rem 0.9rem;
			border: 1px solid transparent;
			border-radius: inherit;
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: 600;
			line-height: 1.3;
			text-align: center;
			overflow-wrap: anywhere;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			/* The button owns focus and pointer activation. */
			pointer-events: none;
			transition:
				background-color var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				color var(--knead-duration-fast, 120ms) var(--knead-ease, ease),
				transform var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		[data-size='sm'] .visual {
			padding: 0.25rem 0.7rem;
			font-size: var(--knead-type-label-size, 0.8rem);
		}
		[data-size='sm'] .segment {
			min-block-size: max(
				2rem,
				var(--knead-control-size, 2.75rem) - 0.75rem,
				var(--knead-target-size, 0px)
			);
		}
		button.segment[data-checked='true'] .visual,
		.native input:checked + .visual {
			border-color: var(--knead-border, #d2cbc0);
			background: var(--knead-surface-raised, #fff);
			box-shadow: var(--knead-shadow-sm, none);
			color: var(--knead-text, #292620);
			font-weight: 700;
		}
		.segment:active:not([data-disabled]) .visual {
			transform: scale(var(--knead-press-scale, 0.96));
		}
		.segment:focus-visible .visual,
		.native input:focus-visible + .visual {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 2px;
		}
		.segment[data-disabled] {
			cursor: not-allowed;
			opacity: 0.45;
		}
		@media (hover: hover) {
			button.segment:hover:not([data-checked='true'], [data-disabled]) .visual,
			.native:hover:not([data-disabled]) input:not(:checked) + .visual {
				color: var(--knead-text, #292620);
			}
		}
		@media (prefers-reduced-motion: reduce) {
			.visual {
				transition: none;
			}
			.segment:active .visual {
				transform: none;
			}
		}
		@media (forced-colors: active) {
			button.segment[data-checked='true'] .visual,
			.native input:checked + .visual {
				border: 2px solid Highlight;
			}
			.segment[data-disabled] {
				color: GrayText;
				opacity: 1;
			}
		}

		[data-appearance='radio'] .track {
			flex-direction: column;
			padding: 0;
			border: 0;
			background: transparent;
			gap: var(--knead-space-2, 0.5rem);
		}
		[data-appearance='radio'][data-orientation='horizontal'] .track {
			flex-direction: row;
		}
		[data-appearance='radio'] .segment {
			min-block-size: var(--knead-control-size, 2.75rem);
			border-radius: var(--knead-radius-element, 0.75rem);
			flex: 0 1 auto;
		}
		[data-appearance='radio'] .visual {
			justify-content: flex-start;
			text-align: start;
			border-color: var(--knead-border, #d2cbc0);
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
		}
		.indicator {
			box-sizing: border-box;
			display: grid;
			place-items: center;
			flex: none;
			inline-size: 1.125rem;
			block-size: 1.125rem;
			border: 1px solid currentColor;
			border-radius: 50%;
		}
		button.segment[data-checked='true'] .indicator::after,
		.native input:checked + .visual .indicator::after {
			content: '';
			inline-size: 0.625rem;
			block-size: 0.625rem;
			border-radius: 50%;
			background: currentColor;
		}
		/*
		 * Without the circle, a choice is a box and takes a selected Chip's look: the muted fill inside
		 * a 2px accent edge. In a row, such boxes and stacked choices share the width equally and wrap
		 * only when their words no longer fit.
		 */
		[data-appearance='radio'][data-orientation='horizontal']:is(
				[data-indicator='hidden'],
				[data-layout='stacked']
			) {
			display: grid;
		}
		[data-orientation='horizontal']:is([data-indicator='hidden'], [data-layout='stacked'])
			.segment {
			flex: 1 1 0;
			min-inline-size: min-content;
		}
		[data-orientation='horizontal']:is([data-indicator='hidden'], [data-layout='stacked']) .visual {
			justify-content: center;
			min-inline-size: var(--knead-target-size, 0px);
			padding-inline: var(--knead-space-2, 0.5rem);
			text-align: center;
			overflow-wrap: break-word;
		}
		[data-orientation='horizontal']:is([data-indicator='hidden'], [data-layout='stacked'])
			.option-label {
			/* A long word breaks here instead of widening its box past a phone. */
			max-inline-size: min(12rem, 60vw);
			overflow-wrap: break-word;
		}
		[data-layout='stacked'] .visual {
			flex-direction: column;
			justify-content: center;
			gap: var(--knead-space-1, 0.25rem);
			text-align: center;
		}
		[data-layout='stacked'] .ordinal {
			font-size: var(--knead-type-body-size, 1.125rem);
		}
		[data-indicator='hidden'] button.segment[data-checked='true'] .visual,
		[data-indicator='hidden'] .native input:checked + .visual {
			border-color: var(--knead-accent, #684936);
			background: var(--knead-surface-muted, #e9e4dc);
			box-shadow: inset 0 0 0 1px var(--knead-accent, #684936);
		}
		@media (hover: hover) {
			[data-indicator='hidden']
				button.segment:hover:not([data-checked='true'], [data-disabled])
				.visual,
			[data-indicator='hidden'] .native:hover:not([data-disabled]) input:not(:checked) + .visual {
				background: var(--knead-surface-muted, #e9e4dc);
			}
		}
		@media (forced-colors: active) {
			/* Box shadows are dropped here, so the edge itself thickens, taking its width from the padding. */
			[data-indicator='hidden'] button.segment[data-checked='true'] .visual,
			[data-indicator='hidden'] .native input:checked + .visual {
				border: 2px solid Highlight;
				padding-block: calc(var(--knead-space-2, 0.5rem) - 1px);
			}
		}
		.ordinal {
			font-variant-numeric: tabular-nums;
			font-weight: var(--knead-type-label-weight, 650);
		}
		.option-label {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		@media (forced-colors: active) {
			button.segment[data-checked='true'] .indicator::after,
			.native input:checked + .visual .indicator::after {
				background: Highlight;
				forced-color-adjust: none;
			}
		}
	}
</style>
