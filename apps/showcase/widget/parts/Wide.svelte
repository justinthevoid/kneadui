<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!-- A preview that takes the tile's whole width: parts that size to their container (a container
     query) have no width of their own to shrink to. -->
<div class="wide">{@render children()}</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.wide {
		inline-size: 100%;
		min-inline-size: 0;
	}
</style>
