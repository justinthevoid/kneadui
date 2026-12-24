<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { EmptyState } from '@kneadui/core/empty-state';

	let searching = $state(true);
</script>

<EmptyState
	title={searching ? 'Nothing called “harbor”' : 'No albums yet'}
	description={searching
		? 'Check the spelling, or clear the search.'
		: 'Make one to group your pictures.'}
>
	{#snippet actions()}
		<Button onclick={() => (searching = !searching)}>
			{searching ? 'Clear the search' : 'Search again'}
		</Button>
	{/snippet}
</EmptyState>
