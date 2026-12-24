<script lang="ts">
	import { Skeleton } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Skeleton lines={3} width="12rem" />
{:else}
	<State name="line" wide><Skeleton lines={3} /></State>
	<State name="block" wide><Skeleton variant="block" height="4rem" /></State>
	<State name="circle"><Skeleton variant="circle" height="3rem" /></State>
{/if}
