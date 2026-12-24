<script module lang="ts">
	import type { BoardSize } from './widget-board-plan.js';
	import type { WidgetBoardPreferredSize } from './widget-board-layout.js';
	import type { BoardStep } from './widget-board-move.svelte.js';

	/** The widget a menu is for. */
	export interface WidgetMenuTarget {
		readonly name: string;
		/** The size it has on screen. */
		readonly size: BoardSize;
		readonly first: boolean;
		readonly last: boolean;
	}
	export interface WidgetMenuProps {
		open: boolean;
		/** The widget it is for, once one has been asked for. */
		target: WidgetMenuTarget | undefined;
		/** Where it opens. */
		anchor: { getBoundingClientRect: () => DOMRect } | undefined;
		/** The board, to tell whether it is in a dialog. */
		origin: HTMLElement | null | undefined;
		/** Already in edit mode, so there is nothing to enter. */
		editing: boolean;
		onclosefocus: () => void;
		onedit: () => void;
		onsize: (size: WidgetBoardPreferredSize) => void;
		onmove: (step: BoardStep) => void;
		onhide: () => void;
	}
</script>

<script lang="ts">
	// A widget's context menu: the single-pointer way to do what a drag does (WCAG 2.5.7). It is a
	// Menu with no trigger, opened by the board at the pointer or at the widget.
	import { DropdownMenu as BitsMenu } from 'bits-ui';
	import MenuItem from '../components/MenuItem.svelte';
	import MenuSeparator from '../components/MenuSeparator.svelte';
	import MenuPanel from './MenuPanel.svelte';
	import { boardSizes, sizeNames } from './widget-board-edit.js';

	let {
		open = $bindable(),
		target,
		anchor,
		origin,
		editing,
		onclosefocus,
		onedit,
		onsize,
		onmove,
		onhide
	}: WidgetMenuProps = $props();
	const uid = $props.id();
</script>

<!-- The root is here before any menu: it tells a keyboard opening, which focuses the first item, from
     a pointer's by watching for the key press that opens it. -->
<BitsMenu.Root bind:open>
	{#if target}
		<MenuPanel
			{open}
			naming={{ 'aria-label': target.name }}
			{anchor}
			{origin}
			onclosefocus={(event) => {
				event.preventDefault();
				onclosefocus();
			}}
			onkeydown={(event) => {
				if (event.key !== 'Tab') return;
				// Bits goes on from the trigger, and there is none. Back to the widget, then.
				event.preventDefault();
				open = false;
			}}
		>
			{#if !editing}
				<MenuItem onSelect={onedit}>Edit home</MenuItem>
				<MenuSeparator />
			{/if}
			<div class="sizes" role="group" aria-labelledby="{uid}-size">
				<span class="label" id="{uid}-size">Size</span>
				{#each boardSizes as size (size)}
					<MenuItem
						checked={target.size === size}
						textValue={sizeNames[size]}
						onSelect={() => onsize(size)}>{sizeNames[size]}</MenuItem
					>
				{/each}
			</div>
			<MenuSeparator />
			<MenuItem disabled={target.first} onSelect={() => onmove('earlier')}>Move earlier</MenuItem>
			<MenuItem disabled={target.last} onSelect={() => onmove('later')}>Move later</MenuItem>
			<MenuSeparator />
			<MenuItem onSelect={onhide}>Hide</MenuItem>
		</MenuPanel>
	{/if}
</BitsMenu.Root>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.sizes {
			display: grid;
			gap: 2px;
		}
		.label {
			padding: var(--knead-space-1, 0.25rem) var(--knead-space-3, 0.75rem) 0;
			color: var(--knead-text-secondary, inherit);
			font-size: var(--knead-type-label-size, 0.75rem);
			font-weight: var(--knead-type-label-weight, 650);
			line-height: 1.4;
		}
	}
</style>
