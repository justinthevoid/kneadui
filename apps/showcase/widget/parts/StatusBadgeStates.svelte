<script lang="ts">
	import { StatusBadge } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<StatusBadge label="Working" tone="working" />
	<StatusBadge label="Done" tone="success" />
{:else}
	<State name="neutral"><StatusBadge label="Draft" /></State>
	<State name="working"><StatusBadge label="Working" tone="working" /></State>
	<State name="success"><StatusBadge label="Done" tone="success" /></State>
	<State name="warning"><StatusBadge label="Check it" tone="warning" /></State>
	<State name="error"><StatusBadge label="Failed" tone="error" /></State>
	<State name="saved">
		<StatusBadge label="Saved" state="saved" />
		<StatusBadge label="Review stored" state="saved" hideState />
	</State>
	<State name="pending"><StatusBadge label="Pending" state="pending" /></State>
	<State name="offline"><StatusBadge label="Offline" state="offline" /></State>
	<State name="reported error"><StatusBadge label="Error" state="error" /></State>
	<State name="live"><StatusBadge label="Live" state="live" /></State>
{/if}
