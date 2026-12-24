<script lang="ts">
	import { MediaIdentity } from '@kneadui/core';
	import { artwork } from '../fixtures.ts';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<MediaIdentity title="As the city slows" subtitle="June & the Satellites" artworkSrc={artwork} />
{:else}
	<State name="default" wide>
		<MediaIdentity
			title="As the city slows"
			subtitle="June & the Satellites"
			supporting="Small hours"
			artworkSrc={artwork}
		/>
	</State>
	<State name="current" wide>
		<MediaIdentity title="Open window" subtitle="Soft Current" artworkSrc={artwork} current />
	</State>
	<State name="selected" wide>
		<MediaIdentity title="In a quiet orbit" subtitle="Mira Sol" artworkSrc={artwork} selected />
	</State>
	<State name="pending" wide>
		<MediaIdentity title="Afterglow, again" subtitle="The Paper Hours" pending />
	</State>
	<State name="no artwork" wide>
		<MediaIdentity title="As the city slows" subtitle="June & the Satellites" showArtwork={false} />
	</State>
{/if}
