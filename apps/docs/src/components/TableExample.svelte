<script lang="ts">
	import { Table, type TableSort } from '@kneadui/core/table';

	const orders = [
		{ id: 'a', name: 'Harbour', prints: 12 },
		{ id: 'b', name: 'Market', prints: 4 },
		{ id: 'c', name: 'Bridge', prints: 30 }
	];
	const columns = [
		{ id: 'name', label: 'Album', sortable: true, rowHeader: true },
		{ id: 'prints', label: 'Prints', sortable: true, align: 'end' as const }
	];
	let sort = $state.raw<TableSort | null>(null);

	// The table asks. Your app sorts the rows and says which sort is on.
	const rows = $derived.by(() => {
		if (!sort) return orders;
		const { column, direction } = sort;
		const up = direction === 'ascending' ? 1 : -1;
		return orders.toSorted(
			(a, b) => up * (column === 'name' ? a.name.localeCompare(b.name) : a.prints - b.prints)
		);
	});
</script>

<Table
	caption="Albums"
	{rows}
	{columns}
	rowKey={(row) => row.id}
	{sort}
	onSortChange={(next) => (sort = next)}
>
	{#snippet cell(row, column)}{column.id === 'name' ? row.name : row.prints}{/snippet}
</Table>
