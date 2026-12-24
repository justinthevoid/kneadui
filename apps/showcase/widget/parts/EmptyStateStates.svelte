<script lang="ts">
	import { Button, EmptyState } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<EmptyState title="No prints yet" description="Prints you save show up here." />
{:else}
	<State name="empty" wide>
		<EmptyState title="No prints yet" description="Prints you save show up here.">
			{#snippet actions()}<Button size="sm">Browse prints</Button>{/snippet}
		</EmptyState>
	</State>
	<State name="unavailable" wide>
		<EmptyState
			kind="unavailable"
			title="The shop is closed"
			description="It opens again on Monday."
		/>
	</State>
	<State name="permission" wide>
		<EmptyState
			kind="permission"
			title="Ask for access"
			description="Only the collection's owner can see its orders."
		/>
	</State>
	<State name="error" wide>
		<EmptyState kind="error" title="The list didn't load" description="Nothing was changed." />
	</State>
{/if}
