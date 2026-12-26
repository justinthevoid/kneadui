<script lang="ts">
	import { Menu, MenuItem, MenuSeparator } from '@kneadui/core';
	import { useKneadHost } from '@kneadui/core/host';
	import Note from './Note.svelte';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const port = useKneadHost();
	// The gallery's app: it only shows the last intent an item emitted.
	let chosen = $state('nothing yet');
	const choose = (name: string) => () => (chosen = name);
</script>

{#snippet items()}
	<MenuItem onSelect={choose('Rename')}>Rename</MenuItem>
	<MenuItem onSelect={choose('Duplicate')}>Duplicate</MenuItem>
	<MenuSeparator />
	<MenuItem onSelect={choose('Delete')} tone="danger">Delete</MenuItem>
{/snippet}

{#if preview}
	<Menu label="More actions">{@render items()}</Menu>
{:else}
	<Note data-field="menu-placement">
		{port.can('floatingPanels')
			? 'This host allows floating panels, so the menu floats over the panel.'
			: "This view can't hold floating panels, so the menu opens inline, after its button."}
	</Note>
	<Note>Last chosen: <strong data-field="menu-chosen">{chosen}</strong>.</Note>
	<State name="actions">
		<Menu label="More actions">{@render items()}</Menu>
	</State>
	<State name="item disabled">
		<Menu label="Share">
			<MenuItem onSelect={choose('Copy link')}>Copy link</MenuItem>
			<MenuItem onSelect={choose('Email')} disabled>Email</MenuItem>
			<MenuItem onSelect={choose('Export')}>Export</MenuItem>
		</Menu>
	</State>
	<State name="small trigger">
		<Menu label="Sort" size="sm" variant="quiet">
			<MenuItem onSelect={choose('Newest first')}>Newest first</MenuItem>
			<MenuItem onSelect={choose('Oldest first')}>Oldest first</MenuItem>
		</Menu>
	</State>
{/if}
