<script lang="ts">
	import { TextArea } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	let caption = $state('Soft light across the studio.');
</script>

{#if preview}
	<TextArea label="Caption" value="Morning light" rows={2} maxRows={2} />
{:else}
	<State name="growing" wide>
		<TextArea label="Caption" description="Describe the shot." bind:value={caption} required />
	</State>
	<State name="error" wide>
		<TextArea label="Prompt" error="Add a description." rows={2} />
	</State>
	<State name="read-only JSON" wide>
		<TextArea label="Export" variant="mono" value={'{\n  "seed": 42\n}'} readonly />
	</State>
	<State name="disabled" wide>
		<TextArea label="Notes" value="Waiting for a reference." disabled rows={2} />
	</State>
{/if}
