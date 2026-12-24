<script lang="ts">
	import { MetadataList, type MetadataListRow } from '@kneadui/core/metadata-list';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const variants: readonly MetadataListRow[] = [
		{ id: 'width', label: 'Width', value: 320, unit: 'px' },
		{ id: 'seed', label: 'Seed', value: 0, copyLabel: 'Copy seed' },
		{ id: 'note', label: 'Note', value: '' },
		{ id: 'duration', label: 'Duration' }
	];
	let requested = $state(false);
</script>

{#if preview}
	<MetadataList rows={variants.slice(0, 1)} />
{:else}
	<State name="facts" wide>
		<MetadataList rows={variants} />
	</State>
	<State name="copy intent" wide>
		<MetadataList rows={variants.slice(1, 2)} oncopy={() => (requested = true)} />
		<span role="status">
			{#if requested}Clipboard unavailable. Select the value to copy it.{/if}
		</span>
	</State>
{/if}
