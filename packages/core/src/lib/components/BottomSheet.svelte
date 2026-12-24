<script module lang="ts">
	import type { Snippet } from 'svelte';
	import type { DrawerCloseReason } from './Drawer.svelte';

	// BottomSheet's props as they were (AD-15): Dialog's, without its variant.
	interface BottomSheetProps {
		open?: boolean;
		title: string;
		description?: string;
		dismissible?: boolean;
		closeLabel?: string;
		/**
		 * Called after the sheet closes: Dialog's reasons, and `drag` when it was dragged down. A
		 * method, so a handler written for Dialog's reasons alone still fits.
		 */
		onclose?(reason: DrawerCloseReason): void;
		size?: 'sm' | 'md' | 'lg';
		initialFocus?: () => HTMLElement | null | undefined;
		children: Snippet;
		actions?: Snippet;
		class?: string;
	}
</script>

<script lang="ts">
	import { markBottomSheet } from '../internal/drawer-hook.js';
	import Drawer from './Drawer.svelte';

	// Name each compatibility prop so the public-surface guard can detect a removal.
	let {
		open = $bindable(false),
		title,
		description,
		dismissible,
		closeLabel,
		onclose,
		size,
		initialFocus,
		children,
		actions,
		class: className
	}: BottomSheetProps = $props();

	markBottomSheet();
</script>

<!-- A Drawer docked to the bottom edge, under the bottom-sheet hook. -->
<Drawer
	bind:open
	side="bottom"
	{title}
	{description}
	{dismissible}
	{closeLabel}
	{onclose}
	{size}
	{initialFocus}
	{children}
	{actions}
	class={className}
/>
