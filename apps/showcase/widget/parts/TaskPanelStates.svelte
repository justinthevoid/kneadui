<script lang="ts">
	import { Button, StatusBadge, TaskPanel } from '@kneadui/core';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Wide>
		<TaskPanel title="Collection introduction">
			A short introduction for a print collection.
		</TaskPanel>
	</Wide>
{:else}
	<State name="default" wide>
		<TaskPanel
			title="Collection introduction"
			description="A short introduction for a fictional print collection."
			eyebrow="Agent task"
		>
			<p>The brief goes here.</p>
		</TaskPanel>
	</State>
	<State name="with status and actions" wide>
		<TaskPanel title="Print captions" eyebrow="Agent task">
			{#snippet status()}<StatusBadge label="Working" tone="working" />{/snippet}
			<p>Writing a caption for each of the twelve prints.</p>
			{#snippet actions()}<Button size="sm">Stop</Button>{/snippet}
		</TaskPanel>
	</State>
{/if}
