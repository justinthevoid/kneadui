<script lang="ts">
	import { Popover } from '@kneadui/core/popover';
	import { TextField } from '@kneadui/core/text-field';

	let note = $state('');
</script>

<Popover label="Add a note" title="Note for the printer">
	<TextField label="Note" bind:value={note} />
</Popover>
<span>{note ? `Note: ${note}` : 'No note yet'}</span>
