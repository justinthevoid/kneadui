<script lang="ts">
	import { Table, type TableColumn, type TableSort } from '@kneadui/core/table';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();

	type RecordRow = { id: string; name: string; size: number };
	const initial: RecordRow[] = [
		{ id: 'a', name: 'Reference set', size: 24 },
		{ id: 'b', name: 'Render output', size: 16 },
		{ id: 'c', name: 'Review export', size: 42 }
	];
	const columns: TableColumn[] = [
		{ id: 'name', label: 'Name', sortable: true, rowHeader: true },
		{ id: 'size', label: 'MB', sortable: true, align: 'end' }
	];
	let rows = $state([...initial]);
	let sort = $state<TableSort | null>(null);
	function confirm(next: TableSort) {
		sort = next;
		const sign = next.direction === 'ascending' ? 1 : -1;
		rows = [...initial].sort(
			(a, b) => sign * (next.column === 'name' ? a.name.localeCompare(b.name) : a.size - b.size)
		);
	}
</script>

{#snippet recordCell(row: RecordRow, column: TableColumn)}
	{column.id === 'name' ? row.name : row.size}
{/snippet}

{#if preview}
	<div class="table-preview" aria-hidden="true">
		<span>Name</span><span>MB</span>
		<span>Reference</span><strong>24</strong>
		<span>Render</span><strong>16</strong>
	</div>
{:else}
	<State name="sortable" wide>
		<Table
			caption="Review files"
			{rows}
			{columns}
			rowKey={(row) => row.id}
			cell={recordCell}
			{sort}
			onSortChange={confirm}
			maxHeight="15rem"
		/>
	</State>
	<State name="loading" wide>
		<Table
			caption="Loading files"
			rows={[] as RecordRow[]}
			{columns}
			rowKey={(row) => row.id}
			cell={recordCell}
			loading
			maxHeight="12rem"
		/>
	</State>
	<State name="empty" wide>
		<Table
			caption="Archived files"
			rows={[] as RecordRow[]}
			{columns}
			rowKey={(row) => row.id}
			cell={recordCell}
			emptyTitle="No archived files"
			emptyDescription="Saved exports appear here."
		/>
	</State>
{/if}

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	.table-preview {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--knead-space-1) var(--knead-space-2);
		font-size: var(--knead-type-meta-size, 0.8rem);
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
	.table-preview :nth-child(even) {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.table-preview :nth-child(-n + 2) {
		color: var(--knead-text-secondary);
	}
</style>
