<script lang="ts">
	import { TaskComposer } from '@kneadui/core';
	import { brief } from '../fixtures.ts';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	// Local drafts only: preparing one changes nothing anywhere.
	let empty = $state('');
	let written = $state(brief);
	const ignore = () => {};
</script>

{#if preview}
	<!-- The tile shows a shorter field, so the whole composer fits; the panel shows it full size. -->
	<Wide>
		<div class="short">
			<TaskComposer value={brief} oninput={ignore} onsubmit={ignore} />
		</div>
	</Wide>
{:else}
	<State name="empty" wide>
		<TaskComposer
			value={empty}
			oninput={(value) => (empty = value)}
			onsubmit={ignore}
			canSubmit={!!empty.trim()}
			label="New brief"
		/>
	</State>
	<State name="with brief" wide>
		<TaskComposer
			value={written}
			oninput={(value) => (written = value)}
			onsubmit={ignore}
			hint="Preparing keeps the brief here for review."
			label="Brief"
		/>
	</State>
	<State name="busy" wide>
		<TaskComposer value={brief} oninput={ignore} onsubmit={ignore} busy label="Brief, preparing" />
	</State>
	<State name="read only" wide>
		<TaskComposer value={brief} oninput={ignore} onsubmit={ignore} readOnly label="Brief, sent" />
	</State>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the part's layer. */
	.short :global(textarea) {
		box-sizing: border-box;
		block-size: 2.75rem;
		min-block-size: 0;
		padding-block: 0.5rem;
		overflow: hidden;
	}
</style>
