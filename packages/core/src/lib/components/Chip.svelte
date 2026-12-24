<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Toggle } from 'bits-ui';

	interface Props {
		label: string;
		/**
		 * Makes the chip a toggle button (aria-pressed). Omit for a static chip.
		 * The caller owns the selected state.
		 */
		onselect?: (selected: boolean) => void;
		selected?: boolean;
		/** Leaves out the check mark. The accent edge and fill still show the selection. */
		hideCheck?: boolean;
		/** Adds a separate remove button named "Remove {label}". */
		onremove?: () => void;
		removeLabel?: string;
		disabled?: boolean;
		/** Leading status marker or icon. Pair any color with shape or text. */
		marker?: Snippet;
		size?: 'sm' | 'md';
		class?: string;
	}

	let {
		label,
		onselect,
		selected = false,
		hideCheck = false,
		onremove,
		removeLabel,
		disabled = false,
		marker,
		size = 'md',
		class: className
	}: Props = $props();
	let selectable = $derived(!!onselect);
</script>

{#snippet content()}
	{#if selectable && selected && !hideCheck}
		<svg
			class="check"
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.4"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
			focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg
		>
	{/if}
	{#if marker}<span class="marker">{@render marker()}</span>{/if}
	<span class="text">{label}</span>
{/snippet}

<span
	class={['knead-chip', className]}
	data-knead="chip"
	data-size={size}
	data-selectable={selectable}
	data-selected={selectable && selected}
	data-removable={!!onremove}
	data-disabled={disabled}
>
	{#if selectable}
		<Toggle.Root bind:pressed={() => selected, (next) => onselect?.(next)} {disabled}>
			{#snippet child({ props })}
				<button {...props} class="main">{@render content()}</button>
			{/snippet}
		</Toggle.Root>
	{:else}
		<span class="main">{@render content()}</span>
	{/if}
	{#if onremove}
		<button
			type="button"
			class="remove"
			aria-label={removeLabel ?? `Remove ${label}`}
			{disabled}
			onclick={() => onremove?.()}
		>
			<svg
				width="12"
				height="12"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				aria-hidden="true"
				focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg
			>
		</button>
	{/if}
</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-chip {
			display: inline-flex;
			align-items: stretch;
			max-inline-size: 100%;
			min-inline-size: 0;
			border: 1px solid var(--knead-border, #d2cbc0);
			border-radius: var(--knead-radius-pill, 999px);
			background: var(--knead-surface-raised, #fff);
			color: var(--knead-text, #292620);
			font-family: var(--knead-font-body, inherit);
			font-size: 0.8125rem;
			font-weight: 600;
			line-height: 1.3;
			vertical-align: middle;
		}
		.knead-chip[data-selected='true'] {
			border-color: var(--knead-accent, #684936);
			background: var(--knead-surface-muted, #e9e4dc);
			box-shadow: inset 0 0 0 1px var(--knead-accent, #684936);
		}
		.main {
			display: inline-flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
			min-block-size: 2rem;
			padding: 0.25rem 0.75rem;
			box-sizing: border-box;
			border: 0;
			border-radius: inherit;
			background: transparent;
			color: inherit;
			font: inherit;
			text-align: start;
		}
		[data-size='sm'] .main {
			min-block-size: 1.625rem;
			padding: 0.15rem 0.6rem;
			font-size: 0.75rem;
		}
		[data-removable='true'] .main {
			padding-inline-end: 0.25rem;
		}
		button.main {
			cursor: pointer;
			touch-action: manipulation;
			transition: transform var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		button.main:active:not(:disabled) {
			transform: scale(var(--knead-press-scale, 0.96));
		}
		.text {
			min-inline-size: 0;
			overflow-wrap: anywhere;
		}
		.marker {
			display: inline-flex;
			flex: none;
			align-items: center;
		}
		.check {
			flex: none;
		}
		.remove {
			display: inline-flex;
			flex: none;
			align-items: center;
			justify-content: center;
			inline-size: 2rem;
			margin: 0;
			padding: 0;
			border: 0;
			border-radius: inherit;
			background: transparent;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			cursor: pointer;
		}
		[data-size='sm'] .remove {
			inline-size: 1.625rem;
		}
		button:focus-visible {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 1px;
		}
		button:disabled {
			cursor: not-allowed;
		}
		.knead-chip[data-disabled='true'] {
			opacity: 0.45;
		}
		@media (hover: hover) {
			button.main:hover:not(:disabled),
			.remove:hover:not(:disabled) {
				background: var(--knead-surface-muted, #e9e4dc);
			}
			.remove:hover:not(:disabled) {
				color: var(--knead-text, #292620);
			}
		}
		@media (prefers-reduced-motion: reduce) {
			button.main {
				transition: none;
			}
			button.main:active {
				transform: none;
			}
		}
		@media (forced-colors: active) {
			.knead-chip[data-selected='true'] {
				border: 2px solid Highlight;
			}
			.knead-chip[data-disabled='true'] {
				color: GrayText;
				opacity: 1;
			}
		}
	}
</style>
