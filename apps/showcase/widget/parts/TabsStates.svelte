<script lang="ts">
	import { Tabs, type TabItem } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const tabs: TabItem[] = [
		{ id: 'prints', label: 'Prints' },
		{ id: 'frames', label: 'Frames' },
		{ id: 'notes', label: 'Notes' }
	];
	const someDisabled: TabItem[] = [
		{ id: 'prints', label: 'Prints' },
		{ id: 'frames', label: 'Frames', disabled: true },
		{ id: 'notes', label: 'Notes' }
	];
</script>

{#snippet panel(item: TabItem)}
	<p>The {item.label.toLowerCase()} panel.</p>
{/snippet}

{#if preview}
	<Tabs label="Collection" {tabs} {panel} />
{:else}
	<State name="pill" wide><Tabs label="Collection" {tabs} {panel} /></State>
	<State name="line" wide><Tabs label="Collection, lined" {tabs} {panel} variant="line" /></State>
	<State name="tab disabled" wide>
		<Tabs label="Collection, frames off" tabs={someDisabled} {panel} />
	</State>
{/if}
