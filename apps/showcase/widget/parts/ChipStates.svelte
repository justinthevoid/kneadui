<script lang="ts">
	import { Chip } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	let framed = $state(false);
	let large = $state(true);
	let soft = $state(true);
	const ignore = () => {};
</script>

{#if preview}
	<Chip label="Framed" selected onselect={ignore} />
	<Chip label="Prints" />
{:else}
	<State name="static"><Chip label="Prints" /></State>
	<State name="toggle">
		<Chip label="Framed" selected={framed} onselect={(selected) => (framed = selected)} />
	</State>
	<State name="selected">
		<Chip label="Large" selected={large} onselect={(selected) => (large = selected)} />
	</State>
	<State name="without check">
		<Chip label="Soft light" hideCheck selected={soft} onselect={(selected) => (soft = selected)} />
	</State>
	<State name="removable"><Chip label="Matte paper" onremove={ignore} /></State>
	<State name="small"><Chip label="New" size="sm" /></State>
	<State name="disabled"><Chip label="Sold out" disabled onselect={ignore} /></State>
{/if}
