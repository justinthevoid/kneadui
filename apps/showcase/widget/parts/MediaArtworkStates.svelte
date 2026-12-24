<script lang="ts">
	import { MediaArtwork } from '@kneadui/core';
	import { artwork } from '../fixtures.ts';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<MediaArtwork src={artwork} />
	<MediaArtwork />
{:else}
	<State name="image">
		<MediaArtwork src={artwork} decorative={false} alt="A dusk gradient over a low hill" />
	</State>
	<State name="fallback"><MediaArtwork /></State>
	<State name="small"><MediaArtwork src={artwork} size="sm" /></State>
	<State name="square"><MediaArtwork src={artwork} shape="square" size="lg" /></State>
{/if}
