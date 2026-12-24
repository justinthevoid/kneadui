<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Drawer } from '@kneadui/core/drawer';

	let open = $state(false);
	let paper = $state('Matte');
</script>

<Drawer
	label="Choose paper"
	title="Paper"
	description="Used for the whole order."
	side="right"
	bind:open
>
	<p>The paper is {paper.toLowerCase()} now.</p>
	{#snippet actions()}
		{#each ['Matte', 'Gloss'] as name (name)}
			<Button
				onclick={() => {
					paper = name;
					open = false;
				}}>{name}</Button
			>
		{/each}
	{/snippet}
</Drawer>
<span>Paper: {paper}</span>
