<script lang="ts">
	import { Menu, MenuItem, MenuSeparator } from '@kneadui/core/menu';

	let last = $state('nothing yet');
	let sort = $state('Newest');
</script>

<Menu label="Albums">
	<MenuItem onSelect={() => (last = 'Duplicate')}>Duplicate</MenuItem>
	<MenuItem disabled>Export</MenuItem>
	<MenuItem tone="danger" onSelect={() => (last = 'Delete')}>Delete</MenuItem>
	<MenuSeparator />
	<div role="group" aria-label="Sort by">
		{#each ['Newest', 'Oldest'] as order (order)}
			<MenuItem checked={sort === order} onSelect={() => (sort = order)}>{order} first</MenuItem>
		{/each}
	</div>
</Menu>
<span>Last chosen: {last}. {sort} first.</span>
