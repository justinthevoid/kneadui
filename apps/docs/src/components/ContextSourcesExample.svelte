<script lang="ts">
	import { ContextSources } from '@kneadui/core';

	const sources = [
		{ id: 'brief', title: 'The brief', detail: 'Two pages' },
		{ id: 'captions', title: 'Last year’s captions', detail: '48 lines' },
		{ id: 'prices', title: 'Price list', detail: 'Updated Monday' }
	];
	let chosen = $state(['brief']);
</script>

<ContextSources
	label="What it may read"
	{sources}
	selected={chosen}
	onselect={(id, on) => (chosen = on ? [...chosen, id] : chosen.filter((one) => one !== id))}
/>
<span>{chosen.length} of {sources.length} chosen</span>
