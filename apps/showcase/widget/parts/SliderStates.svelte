<script lang="ts">
	import { Slider } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	let volume = $state(40);
</script>

{#if preview}
	<Slider label="Volume" value={40} />
{:else}
	<State name="default" wide>
		<Slider label="Volume" value={volume} oncommit={(value) => (volume = value)} />
	</State>
	<State name="busy" wide><Slider label="Brightness" value={70} busy /></State>
	<State name="disabled" wide><Slider label="Balance" value={50} disabled /></State>
{/if}
