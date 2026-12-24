import type { Snippet } from 'svelte';

export type TableSortDirection = 'ascending' | 'descending';
export interface TableSort {
	column: string;
	direction: TableSortDirection;
}
export interface TableColumn {
	id: string;
	label: string;
	sortable?: boolean;
	align?: 'start' | 'center' | 'end';
	/** A cell in this column identifies its row (native th scope="row"). */
	rowHeader?: boolean;
}
export interface TableProps<Row> {
	/** Already ordered data. Knead does not sort or fetch it. */
	rows: readonly Row[];
	columns: readonly TableColumn[];
	rowKey: (row: Row) => string | number;
	cell: Snippet<[Row, TableColumn]>;
	caption: string;
	sort?: TableSort | null;
	onSortChange?: (intent: TableSort) => void;
	/** Actual loading state; existing rows stay visible. */
	loading?: boolean;
	loadingLabel?: string;
	emptyTitle?: string;
	emptyDescription?: string;
	emptyActions?: Snippet;
	maxHeight?: string;
	dir?: 'ltr' | 'rtl';
	class?: string;
}

export function tableColumns(columns: readonly TableColumn[]): readonly TableColumn[] {
	if (!columns.length) throw new Error('Table requires at least one column');
	const ids = new Set<string>();
	for (const column of columns) {
		if (!column.id.trim() || !column.label.trim() || ids.has(column.id))
			throw new Error('Table column IDs must be unique and IDs and labels must be nonempty');
		ids.add(column.id);
	}
	return columns;
}

export function tableRows<Row>(rows: readonly Row[], keyOf: (row: Row) => string | number) {
	const keys = new Set<string | number>();
	return rows.map((row) => {
		const key = keyOf(row);
		if (
			(typeof key === 'number' && !Number.isFinite(key)) ||
			(typeof key === 'string' && !key.trim()) ||
			(typeof key !== 'string' && typeof key !== 'number') ||
			keys.has(key)
		)
			throw new Error('Table row keys must be unique, nonempty strings or finite numbers');
		keys.add(key);
		return { row, key };
	});
}

/** Intent is based on the last confirmed sort, which the caller may decline. */
export function nextTableSort(column: string, confirmed: TableSort | null): TableSort {
	return {
		column,
		direction:
			confirmed?.column === column && confirmed.direction === 'ascending'
				? 'descending'
				: 'ascending'
	};
}
