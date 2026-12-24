<script lang="ts">
	import { TaskComposer } from '@kneadui/core';

	let brief = $state('');
	let prepared = $state('');
</script>

<TaskComposer
	label="What should it write?"
	placeholder="Captions for the harbour pictures…"
	action="Prepare"
	hint="Nothing is sent yet."
	value={brief}
	canSubmit={brief.trim() !== ''}
	oninput={(value) => (brief = value)}
	onsubmit={() => (prepared = brief)}
/>
{#if prepared}<p>Ready to send: {prepared}</p>{/if}
