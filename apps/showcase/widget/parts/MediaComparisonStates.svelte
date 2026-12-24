<script lang="ts">
	import { MediaComparison, MediaFrame } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
</script>

{#snippet reference()}
	<svg viewBox="0 0 160 90" role="img" aria-label="Original gray sample">
		<rect width="160" height="90" fill="#c0c0c0" />
		<circle cx="80" cy="45" r="28" fill="#707070" />
	</svg>
{/snippet}
{#snippet candidate()}
	<svg viewBox="0 0 160 90" role="img" aria-label="Candidate gray sample">
		<rect width="160" height="90" fill="#606060" />
		<circle cx="80" cy="45" r="28" fill="#b0b0b0" />
	</svg>
{/snippet}

{#snippet missing()}<span>Candidate missing</span>{/snippet}

{#if preview}
	<div style="inline-size: 76px;">
		<MediaFrame ratio={16 / 9} children={reference} />
	</div>
	<div style="inline-size: 76px;">
		<MediaFrame ratio={16 / 9} children={candidate} />
	</div>
{:else}
	<State name="unaligned" wide>
		<MediaComparison {reference} {candidate} description="Alignment is not established." />
	</State>
	<State name="aligned reveal" wide>
		<MediaComparison
			{reference}
			{candidate}
			aligned
			description="Choose Wipe to inspect the aligned static samples."
		/>
	</State>
	<State name="unavailable" wide>
		<MediaComparison {reference} candidate={missing} candidateState="missing" />
	</State>
{/if}
