<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface ToolbarProps<Action extends { readonly id: string }> {
		/** Accessible name for the group. */
		label: string;
		/** In DOM and Tab order. Each action needs a unique, stable ID within the group. */
		actions: readonly Action[];
		/** Renders the caller-owned control, including its accessible name and disabled state. */
		action: Snippet<[Action]>;
	}
</script>

<script lang="ts" generics="Action extends { readonly id: string }">
	let { label, actions, action }: ToolbarProps<Action> = $props();
</script>

<div class="toolbar" data-knead="toolbar" role="group" aria-label={label}>
	{#each actions as item (item.id)}
		<div class="action">{@render action(item)}</div>
	{/each}
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	@layer knead.parts {
		.toolbar {
			display: flex;
			flex-wrap: wrap;
			align-items: start;
			gap: var(--knead-space-2, 0.5rem);
			min-inline-size: 0;
		}

		.action {
			display: grid;
			min-inline-size: 0;
		}
	}
</style>
