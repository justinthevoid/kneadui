<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import FieldFrame from './FieldFrame.svelte';

	interface Props extends Omit<HTMLInputAttributes, 'value' | 'prefix' | 'type' | 'children'> {
		label: string;
		/** The id of your own visible label. The field then shows no label and is named by yours. */
		labelledBy?: string;
		value?: string;
		/**
		 * Text-like input type; the value is always a string. variant="search" always uses
		 * type="search". For numbers, use type="text" with inputmode="decimal".
		 */
		type?: 'text' | 'email' | 'url' | 'tel' | 'password' | 'search';
		/** search adds a leading search mark and a clear button when there is text. */
		variant?: 'text' | 'search';
		description?: string;
		/** When set, the field is invalid, its border changes and the message is announced once. */
		error?: string;
		hideLabel?: boolean;
		clearLabel?: string;
		/** Called after the search clear button empties the field. */
		onclear?: () => void;
		/** Leading decoration or short unit, such as an icon or "https://". */
		prefix?: Snippet;
		/** Trailing decoration, unit or small action. */
		suffix?: Snippet;
		class?: string;
	}

	let {
		label,
		labelledBy,
		value = $bindable(''),
		type = 'text',
		variant = 'text',
		description,
		error,
		hideLabel = false,
		clearLabel = 'Clear search',
		onclear,
		prefix,
		suffix,
		class: className,
		id,
		disabled = false,
		readonly = false,
		required = false,
		'aria-invalid': ariaInvalid,
		'aria-describedby': describedBy,
		...rest
	}: Props = $props();
	let input = $state<HTMLInputElement>();
	let search = $derived(variant === 'search');
	// aria-invalid="true" is the app's own error; 'grammar' and 'spelling' are notes on the text.
	let invalid = $derived(!!error || ariaInvalid === true || ariaInvalid === 'true');

	function clear() {
		value = '';
		input?.focus();
		onclear?.();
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
	{invalid}
	{describedBy}
	class={['knead-text-field', className].filter(Boolean).join(' ')}
	data-knead="text-field"
	{variant}
>
	{#snippet children(field)}
		{#if search}
			<svg
				class="adornment search-mark"
				width="18"
				height="18"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				stroke-linecap="round"
				aria-hidden="true"
				focusable="false"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg
			>
		{/if}
		{#if prefix}<span class="adornment">{@render prefix()}</span>{/if}
		<input
			{...rest}
			{...field.naming}
			bind:this={input}
			bind:value
			id={field.id}
			type={search ? 'search' : type}
			{disabled}
			{readonly}
			{required}
			aria-invalid={error ? true : ariaInvalid}
			aria-describedby={field.describedBy}
		/>
		{#if search && value && !disabled && !readonly}
			<button type="button" class="clear" aria-label={clearLabel} onclick={clear}>
				<span class="clear-mark">
					<svg
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						aria-hidden="true"
						focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg
					>
				</span>
			</button>
		{/if}
		{#if suffix}<span class="adornment">{@render suffix()}</span>{/if}
	{/snippet}
</FieldFrame>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		input {
			flex: 1 1 auto;
			min-inline-size: 0;
			block-size: 100%;
			margin: 0;
			padding: 0.55rem 0;
			border: 0;
			outline: none;
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: 1rem;
			line-height: 1.4;
		}
		input::placeholder {
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			opacity: 1;
		}
		input::-webkit-search-cancel-button,
		input::-webkit-search-decoration {
			appearance: none;
		}
		input:disabled {
			cursor: not-allowed;
		}
		.adornment {
			display: inline-flex;
			flex: none;
			align-items: center;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			font-size: 0.875rem;
		}
		/* The drawn circle stays 2rem. Its target grows around it for touch, into the field's own
		   padding, so neither the circle nor the field moves. */
		.clear {
			--clear-target: max(2rem, var(--knead-target-size, 0px));
			--clear-spill: calc((2rem - var(--clear-target)) / 2);
			display: inline-flex;
			flex: none;
			align-items: center;
			justify-content: center;
			inline-size: var(--clear-target);
			block-size: var(--clear-target);
			margin-block: var(--clear-spill);
			margin-inline: var(--clear-spill) calc(var(--clear-spill) - var(--knead-space-1, 0.25rem));
			padding: 0;
			border: 0;
			outline: none;
			background: transparent;
			color: var(--knead-text-secondary, var(--knead-text-muted, #696158));
			cursor: pointer;
		}
		.clear-mark {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			inline-size: 2rem;
			block-size: 2rem;
			border-radius: var(--knead-radius-pill, 999px);
		}
		.clear:focus-visible .clear-mark {
			outline: 3px solid var(--knead-focus, #805229);
			outline-offset: 0;
		}
		@media (hover: hover) {
			.clear:hover .clear-mark {
				background: var(--knead-surface-muted, #e9e4dc);
				color: var(--knead-text, #292620);
			}
		}
	}
</style>
