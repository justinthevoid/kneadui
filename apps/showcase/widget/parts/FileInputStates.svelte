<script lang="ts">
	import { Button, FileInput, type FileInputEntry, type FileInputSelection } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	let entries = $state.raw<FileInputEntry[]>([]);
	let photo = $state<FileInput>();
	let photoName = $state('');
	let sequence = 0;
	const example = [
		{ id: 'sample', file: new File([], 'reference.png', { type: 'image/png', lastModified: 0 }) }
	];
	function choose(selection: FileInputSelection) {
		if (selection.replaceId) {
			if (selection.files.length === 1)
				entries = entries.map((e) =>
					e.id === selection.replaceId ? { ...e, file: selection.files[0] } : e
				);
		} else {
			entries = [
				...entries,
				...selection.files.map((file) => ({ id: 'local-' + ++sequence, file }))
			];
		}
	}
</script>

{#if preview}
	<FileInput label="Reference" onfiles={() => {}} />
{:else}
	<State name="empty" wide>
		<FileInput label="Reference image" accept="image/*" onfiles={() => {}} />
	</State>
	<State name="multiple" wide>
		<FileInput
			label="References"
			multiple
			dropzone
			{entries}
			onfiles={choose}
			onremove={(id) => (entries = entries.filter((e) => e.id !== id))}
		/>
	</State>
	<State name="error" wide>
		<FileInput label="Source" required error="Choose a supported image." onfiles={() => {}} />
	</State>
	<State name="read-only" wide>
		<FileInput label="Selected source" entries={example} readonly />
	</State>
	<State name="disabled" wide>
		<FileInput
			label="References"
			disabled
			entries={example}
			onfiles={() => {}}
			onremove={() => {}}
		/>
	</State>
	<State name="app button" wide>
		<FileInput
			bind:this={photo}
			label="Studio photo"
			accept="image/*"
			hidePicker
			hideSelection
			onfiles={(selection) => (photoName = selection.files[0].name)}
		/>
		<Button onclick={() => photo?.open()}>
			{photoName ? 'Replace ' + photoName : 'Choose a photo'}
		</Button>
	</State>
{/if}
