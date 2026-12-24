<script lang="ts">
	import { Meter } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Meter label="Storage" value={62} description="412 GB free" />
{:else}
	<State name="meter" wide><Meter label="Storage" value={62} description="412 GB free" /></State>
	<State name="high" wide>
		<Meter label="Disk use" value={92} high={80} optimum={20} description="80 GB free" />
	</State>
	<State name="progress" wide><Meter label="Upload" kind="progress" value={40} /></State>
	<State name="indeterminate" wide><Meter label="Preparing" kind="progress" /></State>
	<State name="small" wide><Meter label="Battery" value={78} size="sm" /></State>
{/if}
