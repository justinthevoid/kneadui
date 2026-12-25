<script lang="ts">
	import { Switch as BitsSwitch, Checkbox as BitsCheckbox } from 'bits-ui';
	import type { Outcome } from '../types.js';
	import { observed, outcomeCaption } from '../internal/setting-outcome.js';
	import FieldFrame from './FieldFrame.svelte';
	import SettingStatus from './SettingStatus.svelte';

	let {
		kind,
		label,
		labelledBy,
		outcome,
		onchange,
		id,
		description,
		error,
		hideLabel = false,
		required = false,
		disabled = false,
		readonly = false,
		describedBy,
		class: className,
		layout = 'field',
		onLabel,
		offLabel,
		mixedLabel,
		hideState = false
	}: {
		kind: 'switch' | 'checkbox';
		label: string;
		labelledBy?: string;
		outcome: Outcome<boolean | 'mixed'>;
		onchange?: (value: boolean) => void;
		id?: string;
		description?: string;
		error?: string;
		hideLabel?: boolean;
		required?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		describedBy?: string;
		class?: string;
		layout?: 'field' | 'inline';
		onLabel?: string;
		offLabel?: string;
		mixedLabel?: string;
		hideState?: boolean;
	} = $props();

	const uid = $props.id();
	let control = $state<HTMLButtonElement | null>(null);
	let value = $derived(observed(outcome));
	let pending = $derived(outcome.status === 'pending');
	let locked = $derived(disabled || readonly || pending || value === undefined || !onchange);
	const format = (v: boolean | 'mixed') =>
		v === 'mixed'
			? (mixedLabel ?? 'Mixed')
			: v
				? (onLabel ?? (kind === 'switch' ? 'On' : 'Checked'))
				: (offLabel ?? (kind === 'switch' ? 'Off' : 'Unchecked'));
	let current = $derived(value === undefined ? 'No confirmed value' : format(value));
	let showState = $derived(!hideState || value === undefined);
	// An unconfirmed control is a plain button, so its name also says that nothing is confirmed.
	let controlLabelledBy = $derived(
		labelledBy && value === undefined ? labelledBy + ' ' + uid + '-current' : labelledBy
	);
	let caption = $derived(outcomeCaption(outcome, format));
	const getChecked = () => value === true;
	const getMixed = () => value === 'mixed';
	const ignoreMixed = (_next: boolean) => {};
	function request(next: boolean) {
		if (locked || control?.matches(':disabled') || next === value) return;
		onchange?.(next);
	}
</script>

<div class={['setting-boolean', className]} data-layout={layout} data-outcome={outcome.status}>
	<FieldFrame
		{label}
		{labelledBy}
		{id}
		{description}
		{error}
		{hideLabel}
		{required}
		{disabled}
		describedBy={[describedBy, uid + '-outcome'].filter(Boolean).join(' ')}
		data-knead={kind}
		variant={layout === 'inline' ? 'inline' : 'setting'}
	>
		{#snippet children(field)}
			{#if kind === 'switch'}
				<BitsSwitch.Root
					id={field.id}
					bind:ref={control}
					{disabled}
					bind:checked={getChecked, request}
				>
					{#snippet child({ props })}
						<button
							{...props}
							type="button"
							role={value === undefined ? 'button' : 'switch'}
							aria-checked={value === undefined ? undefined : value === true}
							aria-label={value === undefined ? label + ': ' + current : label}
							aria-labelledby={controlLabelledBy}
							aria-describedby={field.describedBy}
							aria-invalid={value !== undefined && error ? true : undefined}
							aria-disabled={locked || undefined}
							aria-busy={pending || undefined}
							aria-required={value !== undefined && required ? true : undefined}
							class="toggle"
							data-state={value === undefined ? 'unknown' : props['data-state']}
							data-observed={value === undefined ? 'unknown' : value}
						>
							{#if value !== undefined}
								<span class="track" aria-hidden="true"><BitsSwitch.Thumb /></span>
							{/if}
							<span id={uid + '-current'} class="current">{current}</span>
						</button>
					{/snippet}
				</BitsSwitch.Root>
			{:else}
				<!-- An isolated group prevents an enclosing Bits group from owning this intent-only field. -->
				<BitsCheckbox.Group value={[]}>
					{#snippet child()}
						<BitsCheckbox.Root
							value=""
							id={field.id}
							bind:ref={control}
							{disabled}
							{readonly}
							bind:checked={getChecked, request}
							bind:indeterminate={getMixed, ignoreMixed}
							{required}
						>
							{#snippet child({ props })}
								<button
									{...props}
									type="button"
									role={value === undefined ? 'button' : 'checkbox'}
									aria-checked={value === undefined ? undefined : value}
									aria-label={value === undefined ? label + ': ' + current : label}
									aria-labelledby={controlLabelledBy}
									aria-describedby={field.describedBy}
									aria-invalid={value !== undefined && error ? true : undefined}
									aria-disabled={locked || undefined}
									aria-busy={pending || undefined}
									aria-readonly={value === undefined ? undefined : readonly}
									aria-required={value !== undefined && required ? true : undefined}
									class="toggle"
									data-state={value === undefined ? 'unknown' : props['data-state']}
									data-observed={value === undefined ? 'unknown' : value}
								>
									{#if value !== undefined}
										<span class="mark" aria-hidden="true"
											>{#if value === true}✓{:else if value === 'mixed'}−{/if}</span
										>
									{/if}
									{#if showState}<span id={uid + '-current'} class="current">{current}</span>{/if}
								</button>
							{/snippet}
						</BitsCheckbox.Root>
					{/snippet}
				</BitsCheckbox.Group>
			{/if}
		{/snippet}
	</FieldFrame>
	<SettingStatus id={uid + '-outcome'} status={outcome.status} {caption} />
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.setting-boolean {
			display: grid;
			gap: var(--knead-space-1, 0.25rem);
			min-inline-size: 0;
			position: relative;
		}
		.setting-boolean :global([data-disabled='true'] .control) {
			opacity: 1;
		}
		.setting-boolean :global(.control) {
			padding-inline: 0;
		}
		.toggle {
			display: flex;
			align-items: center;
			gap: var(--knead-space-3, 0.75rem);
			flex: 1 1 auto;
			min-inline-size: 0;
			min-block-size: var(--knead-control-size, 2.75rem);
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
			border: 0;
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: max(1rem, var(--knead-type-body-size, 1rem));
			text-align: start;
			border-radius: inherit;
			cursor: pointer;
			outline: none;
		}
		.toggle[aria-disabled='true'],
		.toggle:disabled {
			cursor: not-allowed;
		}
		.current {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.track,
		.mark {
			display: inline-flex;
			align-items: center;
			flex: none;
			box-sizing: border-box;
			border: 1px solid var(--knead-text-secondary, #696158);
			background: var(--knead-surface-muted, #e9e4dc);
			color: var(--knead-text, #292620);
		}
		.track {
			inline-size: 2.5rem;
			block-size: 1.5rem;
			border-radius: 999px;
			padding: 0.15rem;
		}
		.track :global([data-switch-thumb]) {
			display: block;
			block-size: 1rem;
			inline-size: 1rem;
			border-radius: 50%;
			background: currentColor;
			flex: none;
		}
		.toggle[data-observed='true'] .track {
			justify-content: flex-end;
			background: var(--knead-accent, #292620);
			color: var(--knead-on-accent, #fff);
			border-color: var(--knead-accent, #292620);
		}
		.mark {
			justify-content: center;
			inline-size: 1.375rem;
			block-size: 1.375rem;
			border-radius: 0.3rem;
			font-size: 1rem;
			font-weight: 700;
			line-height: 1;
		}
		.toggle[data-observed='true'] .mark,
		.toggle[data-observed='mixed'] .mark {
			background: var(--knead-accent, #292620);
			color: var(--knead-on-accent, #fff);
			border-color: var(--knead-accent, #292620);
		}
		/* Inline (FieldFrame's inline variant): the box, the label's column, then any state text. */
		[data-layout='inline'] .toggle {
			grid-column: 1 / -1;
			display: grid;
			grid-template-columns: subgrid;
			align-items: start;
			/* One line tall: a label that wraps lies over the row and passes its own clicks on. */
			align-self: start;
			min-block-size: var(--inline-row);
			min-inline-size: var(--inline-row);
			padding: calc((var(--inline-row) - 1.375rem) / 2) 0;
		}
		[data-layout='inline'] .current {
			grid-column: 3;
			color: var(--knead-text-secondary, #696158);
			font-size: max(0.8rem, var(--knead-type-meta-size, 0.8rem));
			line-height: 1.375rem;
		}
		[data-layout='inline'] .toggle:focus-visible .mark,
		[data-layout='inline'] .toggle:focus-visible:not(:has(.mark)) .current {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 2px;
		}
		[data-layout='inline'] .toggle[aria-busy='true'] .mark {
			border: 2px dashed var(--knead-tone-info-edge, #0068cc);
		}
		[data-layout='inline'] .toggle[aria-invalid='true'] .mark {
			border: 2px solid var(--knead-tone-danger-text, #a52d2b);
		}
		[data-layout='inline'] .toggle:disabled .mark {
			opacity: 0.55;
		}
		/* The outcome lines up under the label, past the box. */
		[data-layout='inline'] > :global([data-part='outcome']) {
			margin-inline-start: calc(1.375rem + var(--knead-space-2, 0.5rem));
		}
		@media (pointer: coarse) {
			.toggle {
				min-block-size: 44px;
			}
		}
		@media (forced-colors: active) {
			.track,
			.mark {
				border-color: ButtonText;
				color: ButtonText;
				background: Canvas;
			}
			.toggle[data-observed='true'] .track,
			.toggle[data-observed='true'] .mark,
			.toggle[data-observed='mixed'] .mark {
				forced-color-adjust: none;
				background: Highlight;
				color: HighlightText;
				border-color: Highlight;
			}
			[data-layout='inline'] .toggle[aria-busy='true'] .mark {
				border-color: ButtonText;
			}
			[data-layout='inline'] .toggle[aria-invalid='true'] .mark {
				border: 3px double ButtonText;
			}
			[data-layout='inline'] .toggle:disabled .mark {
				border-color: GrayText;
				opacity: 1;
			}
		}
	}
</style>
