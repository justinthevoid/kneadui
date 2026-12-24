<script module lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { NumberInputCommitReason, NumberInputDraft } from '../internal/number-input.js';

	export interface NumberInputProps extends Omit<
		HTMLInputAttributes,
		'type' | 'value' | 'defaultValue' | 'min' | 'max' | 'step' | 'children'
	> {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		/** Last owner-supplied raw value. Edits are delivered through intents. */
		value?: string;
		min?: number;
		max?: number;
		step?: number | 'any';
		unit?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		stepButtons?: boolean;
		increaseLabel?: string;
		decreaseLabel?: string;
		/** Change this key to explicitly replace even a focused draft. */
		resetKey?: string | number;
		ondraft?: (draft: NumberInputDraft) => void;
		oncommit?: (draft: NumberInputDraft, reason: NumberInputCommitReason) => void;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import FieldFrame from './FieldFrame.svelte';
	import { readNumberDraft } from '../internal/number-input.js';

	let {
		label,
		labelledBy,
		value = '',
		min,
		max,
		step = 1,
		unit,
		description,
		error,
		hideLabel = false,
		stepButtons = true,
		increaseLabel,
		decreaseLabel,
		resetKey,
		ondraft,
		oncommit,
		id,
		name,
		required = false,
		disabled = false,
		readonly = false,
		class: className,
		'aria-describedby': describedBy,
		'aria-invalid': ariaInvalid,
		oninput,
		onchange,
		onkeydown,
		onblur,
		...rest
	}: NumberInputProps = $props();

	const uid = $props.id();
	const initial = untrack(() => value);
	let input = $state<HTMLInputElement>();
	let stepGroup = $state<HTMLDivElement>();
	let pendingReset: Event | undefined;
	let ownerValue = initial;
	let ownerReset = untrack(() => resetKey);
	let editing = false;
	let dirty = false;
	let showSteps = $derived(stepButtons && step !== 'any' && Number.isFinite(step) && step > 0);

	function settleReset() {
		const event = pendingReset;
		if (!event || event.eventPhase !== Event.NONE) return;
		pendingReset = undefined;
		if (!event.defaultPrevented) {
			dirty = false;
			editing = false;
		}
	}

	// The form owner can appear or change after mount without changing our props.
	// Observe reset in the input's tree, and check its live native form owner.
	$effect(() => {
		const el = input;
		if (!el) return;
		const tree = el.getRootNode();
		function onReset(event: Event) {
			if (event.target !== el?.form) return;
			pendingReset = event;
			queueMicrotask(() => settleReset());
		}
		tree.addEventListener('reset', onReset, true);
		return () => tree.removeEventListener('reset', onReset, true);
	});

	// Keep focus on the native control when the currently focused step button
	// is about to disappear or become read-only.
	$effect.pre(() => {
		if ((!showSteps || readonly) && !disabled && stepGroup?.matches(':focus-within')) {
			input?.focus();
		}
	});

	// The native number editor owns transient input, including browser-hidden invalid text.
	// Only synchronize an idle editor or an explicit reset; don't bind numeric value.
	$effect(() => {
		const el = input;
		const next = value;
		const key = resetKey;
		if (!el) return;
		const reset = key !== ownerReset;
		const changed = next !== ownerValue;
		ownerValue = next;
		ownerReset = key;
		if (reset || (changed && !(el.matches(':focus') && (editing || el.validity.badInput)))) {
			el.value = next;
			dirty = false;
			editing = false;
		}
	});

	function draft(el: HTMLInputElement) {
		settleReset();
		if (disabled || readonly) return;
		dirty = true;
		editing = true;
		ondraft?.(readNumberDraft(el));
	}

	function commit(el: HTMLInputElement, reason: NumberInputCommitReason) {
		settleReset();
		if (!dirty || disabled || readonly) return;
		dirty = false;
		oncommit?.(readNumberDraft(el), reason);
	}

	function stepBy(direction: -1 | 1) {
		const el = input;
		if (!el || !showSteps || disabled || readonly) return;
		const before = readNumberDraft(el);
		if (direction === 1) el.stepUp();
		else el.stepDown();
		const after = readNumberDraft(el);
		if (before.raw === after.raw && before.badInput === after.badInput) return;
		draft(el);
		commit(el, 'step');
	}
</script>

<FieldFrame
	{label}
	{labelledBy}
	{id}
	{description}
	{error}
	{hideLabel}
	{required}
	{disabled}
	invalid={!!error || (!!ariaInvalid && ariaInvalid !== 'false')}
	{describedBy}
	class={['knead-number-input', className].filter(Boolean).join(' ')}
	data-knead="number-input"
	variant="number"
>
	{#snippet children(field)}
		<div class="number-editor">
			<input
				{...rest}
				{...field.naming}
				bind:this={input}
				type="number"
				id={field.id}
				{name}
				{min}
				{max}
				{step}
				{required}
				{disabled}
				{readonly}
				value={initial}
				defaultValue={initial}
				data-custom-stepper={showSteps}
				aria-invalid={error ? true : ariaInvalid}
				aria-describedby={[field.describedBy, unit && uid + '-unit'].filter(Boolean).join(' ') ||
					undefined}
				oninput={(event) => {
					oninput?.(event);
					draft(event.currentTarget);
				}}
				onchange={(event) => {
					onchange?.(event);
					commit(event.currentTarget, 'change');
				}}
				onkeydown={(event) => {
					onkeydown?.(event);
					settleReset();
					if (
						event.key === 'Enter' &&
						!event.isComposing &&
						!event.defaultPrevented &&
						oncommit &&
						dirty &&
						!disabled &&
						!readonly
					) {
						event.preventDefault();
						commit(event.currentTarget, 'enter');
					}
				}}
				onblur={(event) => {
					onblur?.(event);
					commit(event.currentTarget, 'blur');
					editing = false;
				}}
			/>
			{#if unit}<span id={uid + '-unit'} class="unit">{unit}</span>{/if}
			{#if showSteps}
				<div class="steps" bind:this={stepGroup}>
					<button
						type="button"
						aria-label={decreaseLabel ?? 'Decrease ' + label}
						disabled={disabled || readonly}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => stepBy(-1)}>−</button
					>
					<button
						type="button"
						aria-label={increaseLabel ?? 'Increase ' + label}
						disabled={disabled || readonly}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => stepBy(1)}>+</button
					>
				</div>
			{/if}
		</div>
	{/snippet}
</FieldFrame>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.number-editor {
			display: flex;
			flex: 1 1 auto;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			max-inline-size: 100%;
		}
		input {
			flex: 1 1 6ch;
			inline-size: 0;
			min-inline-size: min(6ch, 100%);
			padding: var(--knead-space-2, 0.5rem) 0;
			border: 0;
			outline: none;
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			font-variant-numeric: tabular-nums;
		}
		input[data-custom-stepper='true'] {
			appearance: textfield;
		}
		input[data-custom-stepper='true']::-webkit-inner-spin-button,
		input[data-custom-stepper='true']::-webkit-outer-spin-button {
			appearance: none;
			margin: 0;
		}
		.unit {
			flex: 0 1 auto;
			min-inline-size: 0;
			overflow-wrap: anywhere;
			font-size: max(0.8rem, var(--knead-type-meta-size, 0.8rem));
			color: var(--knead-text-secondary, #696158);
		}
		.steps {
			display: flex;
			flex: 0 0 auto;
			gap: var(--knead-space-1, 0.25rem);
			max-inline-size: 100%;
			flex-wrap: wrap;
		}
		button {
			display: grid;
			place-items: center;
			inline-size: min(var(--knead-control-size, 2.75rem), 52px);
			min-block-size: min(var(--knead-control-size, 2.75rem), 52px);
			padding: 0;
			border: 1px solid transparent;
			border-radius: var(--knead-radius-element, 0.75rem);
			background: transparent;
			color: inherit;
			font: inherit;
			cursor: pointer;
		}
		button:focus-visible {
			outline: 2px solid var(--knead-focus, #805229);
			outline-offset: -2px;
		}
		button:disabled,
		input:disabled {
			cursor: not-allowed;
		}
		@media (hover: hover) {
			button:not(:disabled):hover {
				background: var(--knead-surface-muted, #e9e4dc);
			}
		}
		@media (pointer: coarse) {
			button {
				min-inline-size: 44px;
				min-block-size: 44px;
			}
		}
		@media (forced-colors: active) {
			button {
				border-color: ButtonText;
			}
			button:focus-visible {
				outline-color: Highlight;
			}
		}
	}
</style>
