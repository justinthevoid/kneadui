<script lang="ts">
	import { Button, Drawer, type DrawerCloseReason } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import Note from './Note.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const port = useKneadHost();
	// The gallery's app: it only shows why the last drawer closed.
	let reason = $state<string>('not closed yet');
	let withActions = $state(false);
	const closed = (next: DrawerCloseReason) => (reason = next);
</script>

{#if preview}
	<Button>Open a drawer</Button>
{:else}
	<Note data-field="drawer-placement">
		{port.can('floatingPanels')
			? 'This host allows floating panels, so a drawer slides over a scrim. Drag it to its edge, press Escape or the scrim to close it.'
			: "This view can't hold floating panels, so a drawer opens inline, after its button."}
	</Note>
	<Note>Last closed by: <strong data-field="drawer-reason">{reason}</strong>.</Note>
	<State name="bottom">
		<Drawer
			label="Open the bottom drawer"
			title="A bottom drawer"
			description="Drag the handle down to close it."
			onclose={closed}
		>
			<p>A drawer docks to an edge, above whatever the host covers at the bottom.</p>
		</Drawer>
	</State>
	<State name="with actions">
		<Drawer
			bind:open={withActions}
			label="Open a drawer with actions"
			title="Choose a size"
			onclose={closed}
		>
			<p>A drawer can end with actions, as a dialog does.</p>
			{#snippet actions()}
				<Button variant="quiet" onclick={() => (withActions = false)}>Cancel</Button>
				<Button variant="primary" onclick={() => (withActions = false)}>Done</Button>
			{/snippet}
		</Drawer>
	</State>
	<State name="right">
		<Drawer label="Open the right drawer" title="A right drawer" side="right" onclose={closed}>
			<p>From the right edge. Drag its header right to close it.</p>
		</Drawer>
	</State>
	<State name="left">
		<Drawer label="Open the left drawer" title="A left drawer" side="left" onclose={closed}>
			<p>From the left edge. Drag its header left to close it.</p>
		</Drawer>
	</State>
{/if}
