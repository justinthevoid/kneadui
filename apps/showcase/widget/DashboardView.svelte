<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import RoasteryDashboard from '../web/demo/RoasteryDashboard.svelte';

	let {
		ref = $bindable(),
		blockSize,
		onback
	}: { ref?: HTMLElement; blockSize: string; onback: () => void } = $props();

	const port = useKneadHost();

	$effect(() => port.onBack(onback));
	// The view replaced the button that opened it, so the keyboard carries on from the way back.
	onMount(() => ref?.querySelector('button')?.focus());
</script>

<!-- The template as an app shows it: the whole frame, scrolling only when it doesn't fit. -->
<main
	class="view"
	data-dashboard-view
	bind:this={ref}
	style:max-inline-size={port.width?.kind === 'max' ? `${port.width.px}px` : undefined}
	style:inline-size={port.width?.kind === 'exact' ? `${port.width.px}px` : '100%'}
	style:block-size={blockSize}
>
	<RoasteryDashboard>
		{#snippet actions()}<Button size="sm" onclick={onback}>Back to the gallery</Button>{/snippet}
	</RoasteryDashboard>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.view {
		overflow: auto;
	}
</style>
