<script lang="ts">
	import { ScrollArea } from '@kneadui/core/scroll-area';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	const entries = [
		'Morning review',
		'Export settings',
		'Reference images',
		'Scene details',
		'Render history',
		'Output files'
	];
</script>

{#if preview}
	<!-- The board preview is not a scroll container. -->
	<div class="scroll-preview" aria-hidden="true">
		<span>Review history</span><span>More in detail</span><span class="rail"></span>
	</div>
{:else}
	<State name="vertical" wide>
		<ScrollArea label="Review sections" maxHeight="8rem">
			<ul>
				{#each entries as entry (entry)}<li>{entry}</li>{/each}
			</ul>
		</ScrollArea>
	</State>
	<State name="horizontal" wide>
		<ScrollArea label="Reference names" orientation="horizontal">
			<div class="strip">
				{#each entries as entry (entry)}<span>{entry}</span>{/each}
			</div>
		</ScrollArea>
	</State>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	.scroll-preview {
		position: relative;
		display: grid;
		gap: var(--knead-space-1);
		padding-inline-end: var(--knead-space-3);
		font-size: var(--knead-type-meta-size, 0.8rem);
		max-inline-size: 100%;
		overflow-wrap: anywhere;
	}
	.rail {
		position: absolute;
		inset-inline-end: 0;
		inset-block: 0;
		inline-size: 4px;
		border-radius: var(--knead-radius-full);
		background: var(--knead-surface-muted);
	}
	.rail::before {
		content: '';
		display: block;
		block-size: 45%;
		background: var(--knead-text-secondary);
		border-radius: inherit;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li,
	.strip span {
		padding: var(--knead-space-2);
		border-block-end: 1px solid var(--knead-border);
	}
	.strip {
		display: flex;
		inline-size: max-content;
		gap: var(--knead-space-2);
	}
</style>
