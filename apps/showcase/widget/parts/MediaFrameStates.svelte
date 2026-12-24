<script lang="ts">
	import { MediaFrame } from '@kneadui/core/media-frame';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#snippet sample()}
	<svg viewBox="0 0 160 90" role="img" aria-label="Two neutral gray tones">
		<rect width="160" height="90" fill="#c0c0c0" />
		<circle cx="80" cy="45" r="28" fill="#707070" />
	</svg>
{/snippet}

{#if preview}
	<div style="inline-size: 100px;">
		<MediaFrame children={sample} ratio={16 / 9} />
	</div>
{:else}
	<State name="landscape" wide>
		<MediaFrame children={sample} ratio={16 / 9} />
	</State>
	<State name="portrait">
		<div style="inline-size: 128px;">
			<MediaFrame children={sample} ratio={3 / 4} />
		</div>
	</State>
	<State name="unavailable" wide>
		<MediaFrame ratio={3}>
			<span>Reference unavailable</span>
		</MediaFrame>
	</State>
{/if}
