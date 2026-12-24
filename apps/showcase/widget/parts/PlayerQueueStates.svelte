<script lang="ts">
	import { MediaIdentity, PlayerQueue, SeekControl } from '@kneadui/core';
	import { artwork, failed, paused, pendingNext, playing } from '../fixtures.ts';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	// The gallery has no player behind it: intents go nowhere.
	const ignore = () => {};

	// The preview's track is the playing state's own, so the tile can't drift from the player.
	const current = playing.entries.find((entry) => entry.id === playing.currentEntryId)!;
</script>

{#if preview}
	<!-- A stand-in, as Dialog's button is: the whole player is too tall for a tile, so the tile
	     shows what it plays and where playback is; the panel shows the player itself. -->
	<Wide>
		<MediaIdentity
			title={current.title}
			subtitle={current.artist}
			artworkSrc={artwork}
			artworkSize="sm"
		/>
		<SeekControl
			observedPosition={playing.positionSeconds}
			duration={current.durationSeconds}
			resetKey="preview"
		/>
	</Wide>
{:else}
	<State name="playing" wide>
		<PlayerQueue state={playing} onintent={ignore} label="Player, playing" />
	</State>
	<State name="paused" wide>
		<PlayerQueue state={paused} onintent={ignore} label="Player, paused" queueOpen={false} />
	</State>
	<State name="pending" wide>
		<PlayerQueue state={pendingNext} onintent={ignore} label="Player, waiting" queueOpen={false} />
	</State>
	<State name="error" wide>
		<PlayerQueue state={failed} onintent={ignore} label="Player, failed" queueOpen={false} />
	</State>
{/if}
