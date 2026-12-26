<script lang="ts">
	import { ActionNotice, Button } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<ActionNotice
		tone="warning"
		title="Check the original task"
		description="Sending again could duplicate work."
	/>
{:else}
	<State name="neutral" wide>
		<ActionNotice
			title="Waiting for an observation"
			description="The part shows the phase its adapter supplies."
		/>
	</State>
	<State name="warning" wide>
		<ActionNotice
			tone="warning"
			title="Check the original task"
			description="Sending again could duplicate work."
		/>
	</State>
	<State name="error" wide>
		<ActionNotice tone="error" title="The draft didn't save" description="Nothing was sent." />
	</State>
	<State name="with actions" wide>
		<ActionNotice title="A newer draft exists" description="Open it, or keep this one.">
			{#snippet actions()}
				<Button size="sm" variant="primary">Open the newer one</Button>
				<Button size="sm" variant="quiet">Keep this one</Button>
			{/snippet}
		</ActionNotice>
	</State>
{/if}
