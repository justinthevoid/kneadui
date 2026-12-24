<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import PhotoReview from '../web/demo/PhotoReview.svelte';

	let {
		ref = $bindable(),
		blockSize,
		onback
	}: { ref?: HTMLElement; blockSize: string; onback: () => void } = $props();

	const port = useKneadHost();

	$effect(() => port.onBack(onback));
	// The view replaced the button that opened it, so the keyboard carries on from the way back.
	onMount(() => ref?.querySelector<HTMLElement>('[data-review-back] button')?.focus());
</script>

<!-- The template as an app shows it: the whole frame, scrolling only when it doesn't fit. -->
<main
	class="view"
	data-review-view
	bind:this={ref}
	style:max-inline-size={port.width?.kind === 'max' ? `${port.width.px}px` : undefined}
	style:inline-size={port.width?.kind === 'exact' ? `${port.width.px}px` : '100%'}
	style:block-size={blockSize}
>
	<PhotoReview start="list">
		{#snippet actions()}
			<span data-review-back>
				<Button size="sm" variant="quiet" onclick={onback}>Leave</Button>
			</span>
		{/snippet}
	</PhotoReview>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.view {
		overflow: auto;
	}
</style>
