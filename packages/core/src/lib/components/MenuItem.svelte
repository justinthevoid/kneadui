<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface MenuItemProps {
		/** The intent: fires once when the item is chosen, by pointer or keyboard; the menu closes. */
		onSelect?: () => void;
		/** Skipped by the arrow keys; choosing it does nothing. */
		disabled?: boolean;
		/** `danger` for an item that destroys or can't be undone. */
		tone?: 'danger';
		/**
		 * Makes it one of a set of choices, and says whether it is the current one. Put the set in an
		 * element with `role="group"` and a name.
		 */
		checked?: boolean;
		/** The text typeahead matches, when the item's contents aren't plain text. */
		textValue?: string;
		children: Snippet;
		class?: string;
		/** The item's element, bindable. */
		ref?: HTMLElement | null;
	}
</script>

<script lang="ts">
	// One item of a Menu. It finds its menu through Bits UI's context, so it works floating or inline.
	import { DropdownMenu as BitsMenu } from 'bits-ui';
	import Check from '@lucide/svelte/icons/check';
	import Icon from './Icon.svelte';

	let {
		onSelect,
		disabled = false,
		tone,
		checked,
		textValue,
		children,
		class: className = '',
		ref = $bindable(null)
	}: MenuItemProps = $props();
</script>

<BitsMenu.Item
	bind:ref
	{disabled}
	{textValue}
	onSelect={() => {
		if (!disabled) onSelect?.();
	}}
>
	{#snippet child({ props })}
		<div
			{...props}
			{...checked === undefined ? {} : { role: 'menuitemradio', 'aria-checked': checked }}
			class={['knead-menu-item', className]}
			data-knead="menu-item"
			data-part="item"
			data-tone={tone}
		>
			{@render children()}
			{#if checked}<span class="check"><Icon icon={Check} size={16} /></span>{/if}
		</div>
	{/snippet}
</BitsMenu.Item>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.knead-menu-item {
			display: flex;
			align-items: center;
			gap: var(--knead-space-2, 0.5rem);
			min-block-size: 2.5rem;
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
			/* Concentric with the menu's page corner, inset by its padding. */
			border-radius: calc(var(--knead-radius-page, 0.85rem) - var(--knead-space-2, 0.5rem));
			color: var(--knead-text, #292825);
			cursor: default;
			-webkit-user-select: none;
			user-select: none;
			outline: none;
			transition: background-color var(--knead-duration-fast, 120ms) var(--knead-ease, ease);
		}
		.knead-menu-item[data-highlighted] {
			background-color: var(--knead-surface-sunk, #0000000b);
		}
		.knead-menu-item:focus-visible {
			outline: 2px solid var(--knead-focus, #7463d0);
			outline-offset: -2px;
		}
		.knead-menu-item[data-tone='danger'] {
			color: var(--knead-tone-danger-text, #b3261e);
		}
		.check {
			display: inline-flex;
			margin-inline-start: auto;
		}
		.knead-menu-item[data-disabled] {
			color: var(--knead-text-tertiary, #6b6b72);
			cursor: not-allowed;
		}
		@media (forced-colors: active) {
			.knead-menu-item[data-highlighted] {
				background-color: Highlight;
				color: HighlightText;
			}
			.knead-menu-item[data-disabled] {
				color: GrayText;
			}
		}
	}
</style>
