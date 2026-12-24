<script lang="ts">
	import { TextField } from '@kneadui/core/text-field';

	let name = $state('');
	let query = $state('harbour');
	const error = $derived(name.includes('/') ? 'A name can’t have a slash in it.' : undefined);
</script>

<TextField
	label="Album name"
	description="People see this when you share it."
	bind:value={name}
	{error}
	required
/>
<TextField label="Search albums" variant="search" bind:value={query} />
