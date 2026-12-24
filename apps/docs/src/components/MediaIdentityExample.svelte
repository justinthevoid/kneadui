<script lang="ts">
	import { MediaIdentity } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';

	let chosen = $state(false);
	let opened = $state(false);
</script>

<MediaIdentity
	title="Slow harbour"
	subtitle="The Night Ferries"
	supporting="From Low tide"
	selected={chosen}
	onopen={() => (opened = !opened)}
>
	{#snippet actions()}
		<Button size="sm" aria-pressed={chosen} onclick={() => (chosen = !chosen)}>Choose</Button>
	{/snippet}
</MediaIdentity>
{#if opened}<p>Recorded in one take, 4 minutes and 8 seconds.</p>{/if}
