<script lang="ts">
	import { BottomSheet, Button } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import Note from './Note.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const port = useKneadHost();
	// A sheet is a floating panel: where the host allows none, the triggers explain instead.
	let floats = $derived(port.can('floatingPanels'));
	let dismissible = $state(false);
	let withActions = $state(false);
</script>

{#if preview}
	<Button>Open a sheet</Button>
{:else}
	{#if !floats}
		<Note data-field="sheet-gate">
			This view can't hold floating panels, so a sheet doesn't open here.
		</Note>
	{/if}
	<State name="dismissible">
		<Button disabled={!floats} onclick={() => (dismissible = true)}>Open a sheet</Button>
	</State>
	<State name="with actions">
		<Button disabled={!floats} onclick={() => (withActions = true)}>
			Open a sheet with actions
		</Button>
	</State>
	{#if floats}
		<BottomSheet bind:open={dismissible} title="A bottom sheet">
			<p>A sheet docks to the bottom edge. Escape or the close button dismisses it.</p>
		</BottomSheet>
		<BottomSheet bind:open={withActions} title="Choose a size">
			<p>A sheet can end with actions, as a dialog does.</p>
			{#snippet actions()}
				<Button variant="ghost" onclick={() => (withActions = false)}>Cancel</Button>
				<Button variant="primary" onclick={() => (withActions = false)}>Done</Button>
			{/snippet}
		</BottomSheet>
	{/if}
{/if}
