<script lang="ts">
	import { Tabs } from '@kneadui/core/tabs';

	const tabs = [
		{ id: 'front', label: 'Front' },
		{ id: 'back', label: 'Back' },
		{ id: 'spine', label: 'Spine' }
	];
	const words: Record<string, string> = {
		front: 'The harbour at six in the morning.',
		back: 'A note about the paper.',
		spine: 'Title and year.'
	};
	let shown = $state('front');
</script>

<Tabs label="Cover" {tabs} bind:value={shown}>
	{#snippet panel(tab)}<p>{words[tab.id]}</p>{/snippet}
</Tabs>
