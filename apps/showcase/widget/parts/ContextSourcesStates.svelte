<script lang="ts">
	import { ContextSources } from '@kneadui/core';
	import { sources } from '../fixtures.ts';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	let none = $state<string[]>([]);
	let some = $state<string[]>(['brief']);
	const toggle = (list: string[], id: string, checked: boolean) =>
		checked ? [...list, id] : list.filter((value) => value !== id);
</script>

{#if preview}
	<Wide>
		<ContextSources sources={sources.slice(0, 1)} selected={['brief']} />
	</Wide>
{:else}
	<State name="none selected" wide>
		<ContextSources
			{sources}
			selected={none}
			onselect={(id, checked) => (none = toggle(none, id, checked))}
			label="Sources"
		/>
	</State>
	<State name="some selected" wide>
		<ContextSources
			{sources}
			selected={some}
			onselect={(id, checked) => (some = toggle(some, id, checked))}
			label="Sources, one chosen"
		/>
	</State>
	<State name="disabled" wide>
		<ContextSources {sources} selected={['prints']} disabled label="Sources, locked" />
	</State>
	<State name="empty" wide><ContextSources sources={[]} label="No sources" /></State>
{/if}
