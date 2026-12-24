<script lang="ts">
	import { FileInput, type FileInputEntry } from '@kneadui/core/file-input';

	let entries = $state.raw<readonly FileInputEntry[]>([
		{ id: 'cover', file: new File(['A short note.'], 'cover-note.txt', { type: 'text/plain' }) }
	]);
	let next = 0;
</script>

<FileInput
	label="Attachments"
	description="Nothing is uploaded. Your app gets the files."
	multiple
	dropzone
	reselect={false}
	{entries}
	onfiles={({ files }) =>
		(entries = [...entries, ...files.map((file) => ({ id: `file-${next++}`, file }))])}
	onremove={(id) => (entries = entries.filter((entry) => entry.id !== id))}
/>
