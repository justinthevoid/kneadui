<script lang="ts">
	import { Sparkline } from '@kneadui/core';
	import { week } from '../fixtures.ts';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Sparkline points={week} label="Last 7 days" />
{:else}
	<State name="solid" wide><Sparkline points={week} label="Last 7 days" /></State>
	<State name="dashed" wide>
		<Sparkline points={week} label="Last 7 days, out of date" dashed />
	</State>
{/if}
