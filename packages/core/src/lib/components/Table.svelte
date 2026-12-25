<script lang="ts" generics="Row">
	import { tick } from 'svelte';
	import ScrollArea from './ScrollArea.svelte';
	import Skeleton from './Skeleton.svelte';
	import EmptyState from './EmptyState.svelte';
	import { nextTableSort, tableColumns, tableRows, type TableProps } from '../internal/table.js';

	let {
		rows,
		columns,
		rowKey,
		cell,
		caption,
		sort = null,
		onSortChange,
		loading = false,
		loadingLabel = 'Loading records',
		emptyTitle = 'No records',
		emptyDescription = 'There are no records to display.',
		emptyActions,
		maxHeight,
		dir = 'ltr',
		class: className = ''
	}: TableProps<Row> = $props();

	const fields = $derived(tableColumns(columns));
	const entries = $derived(tableRows(rows, rowKey));
	const sortedColumn = $derived(fields.find((column) => column.id === sort?.column));
	const hasSortable = $derived(!!onSortChange && fields.some((column) => column.sortable));
	const announcement = $derived(
		loading
			? loadingLabel
			: sort && sortedColumn
				? `Sorted by ${sortedColumn.label}, ${sort.direction}.`
				: ''
	);
	let headerHeight = $state(0);
	let viewportHeight = $state(0);
	let horizontalTrackHeight = $state(0);
	let viewportRef = $state<HTMLDivElement | null>(null);
	let tableRef: HTMLTableElement | undefined = $state();
	let sticky = $derived(
		viewportHeight - horizontalTrackHeight >= headerHeight + 44 && headerHeight > 0
	);
	let liveMessage = $state('');
	let body = $state<HTMLTableSectionElement>();
	let focusPass = 0;
	// A keyed DOM move can blur a focused cell even though its node survives.
	// Restore only that same surviving node, never a removed row or new external focus.
	$effect.pre(() => {
		void entries;
		void fields;
		const region = body;
		const pass = ++focusPass;
		if (!region) return;
		const tree = region.getRootNode() as Document | ShadowRoot;
		const focused = tree.activeElement;
		if (!(focused instanceof HTMLElement) || !region.contains(focused)) return;
		void tick().then(() => {
			if (
				pass !== focusPass ||
				!region.isConnected ||
				!region.contains(focused) ||
				focused.matches(':disabled')
			)
				return;
			const current = tree.activeElement;
			const document = region.ownerDocument;
			if (current === focused) return;
			if (current && current !== document.body) return;
			if (
				tree !== document &&
				document.activeElement &&
				document.activeElement !== document.body &&
				document.activeElement !== (tree as ShadowRoot).host
			)
				return;
			focused.focus({ preventScroll: true });
		});
	});
	$effect(() => {
		const next = announcement;
		// Let the empty live region mount before publishing its first status.
		const frame = requestAnimationFrame(() => {
			liveMessage = next;
		});
		return () => cancelAnimationFrame(frame);
	});
	$effect(() => {
		const element = viewportRef;
		const table = tableRef;
		if (!element || !table) return;
		const root = element.parentElement;
		let track: HTMLElement | null = null;
		const measure = () => {
			const next =
				root?.querySelector<HTMLElement>(
					':scope > [data-scroll-area-scrollbar][data-orientation="horizontal"]'
				) ?? null;
			if (next !== track) {
				if (track) observer.unobserve(track);
				track = next;
				if (track) observer.observe(track);
			}
			viewportHeight = element.clientHeight;
			horizontalTrackHeight = track?.offsetHeight ?? 0;
		};
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		observer.observe(table);
		// Bits mounts overlay tracks only when content overflows.
		const trackObserver = new MutationObserver(measure);
		if (root) trackObserver.observe(root, { childList: true });
		measure();
		return () => {
			trackObserver.disconnect();
			observer.disconnect();
		};
	});
</script>

<div
	class={['table-root', className]}
	data-knead="table"
	style:--table-sticky-offset={(sticky ? headerHeight : 0) + 'px'}
	{dir}
>
	<!-- Outside aria-busy so the actual loading status is announced. -->
	<div class="sr-only" role="status" data-part="table-status">{liveMessage}</div>
	<ScrollArea
		label={caption + ' scroll region'}
		orientation="both"
		{maxHeight}
		{dir}
		bind:viewportRef
	>
		<table bind:this={tableRef} aria-busy={loading || undefined} data-part="table">
			<caption
				>{caption}{#if hasSortable}<span class="sr-only">
						(Column headers with buttons can be sorted.)</span
					>{/if}</caption
			>
			<thead bind:clientHeight={headerHeight} class:sticky>
				<tr>
					{#each fields as column (column.id)}
						<th
							scope="col"
							data-align={column.align ?? 'start'}
							aria-sort={sort?.column === column.id ? sort.direction : undefined}
						>
							{#if column.sortable && onSortChange}
								<button
									type="button"
									onclick={() => onSortChange?.(nextTableSort(column.id, sort))}
								>
									<span>{column.label}</span>
									<span class="sort-icon" aria-hidden="true">
										{sort?.column === column.id
											? sort.direction === 'ascending'
												? '▲'
												: '▼'
											: '↕'}
									</span>
								</button>
							{:else}
								<span class="head-label">
									{column.label}
									{#if sort?.column === column.id}<span class="sort-icon" aria-hidden="true"
											>{sort.direction === 'ascending' ? '▲' : '▼'}</span
										>{/if}
								</span>
							{/if}
						</th>
					{/each}
				</tr>
			</thead>
			<tbody bind:this={body}>
				{#if entries.length}
					{#each entries as entry (entry.key)}
						<tr data-part="table-row">
							{#each fields as column (column.id)}
								{#if column.rowHeader}
									<th scope="row" data-align={column.align ?? 'start'}
										>{@render cell(entry.row, column)}</th
									>
								{:else}
									<td data-align={column.align ?? 'start'}>{@render cell(entry.row, column)}</td>
								{/if}
							{/each}
						</tr>
					{/each}
				{:else if loading}
					{#each [0, 1, 2] as placeholder (placeholder)}
						<tr aria-hidden="true" data-part="table-loading-row">
							{#each fields as column (column.id)}<td><Skeleton /></td>{/each}
						</tr>
					{/each}
				{:else}
					<tr
						><td colspan={fields.length} class="empty-cell">
							<EmptyState
								title={emptyTitle}
								description={emptyDescription}
								actions={emptyActions}
							/>
						</td></tr
					>
				{/if}
			</tbody>
		</table>
	</ScrollArea>
</div>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		.table-root {
			container-type: inline-size;
			min-inline-size: 0;
			max-inline-size: 100%;
			inline-size: 100%;
			color: var(--knead-text, CanvasText);
			font-family: var(--knead-font-body, inherit);
			font-size: var(--knead-type-body-size, 1rem);
			line-height: var(--knead-type-body-leading, 1.45);
		}
		.table-root > :global([data-knead='scroll-area'] > [data-part='scroll-viewport']) {
			scroll-padding-block-start: var(--table-sticky-offset);
			scroll-padding-block-end: var(--knead-space-3, 0.75rem);
			scroll-padding-inline: var(--knead-space-3, 0.75rem);
		}
		table {
			inline-size: 100%;
			border-spacing: 0;
			text-align: start;
			background: var(--knead-surface-resting, Canvas);
			overflow-wrap: anywhere;
		}
		caption {
			text-align: start;
			padding: var(--knead-space-3, 0.75rem) var(--knead-space-4, 1rem);
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: var(--knead-type-meta-weight, 450);
			color: var(--knead-text-secondary, GrayText);
			background: var(--knead-surface-resting, Canvas);
		}
		thead.sticky {
			position: sticky;
			inset-block-start: 0;
			z-index: 1;
		}
		thead {
			background: var(--knead-surface-raised, var(--knead-surface-resting, Canvas));
		}
		thead th {
			font-size: var(--knead-type-meta-size, 0.875rem);
			font-weight: var(--knead-type-title-weight, 600);
			padding: 0;
			border-block-end: 1px solid var(--knead-border, GrayText);
		}
		thead button,
		.head-label {
			box-sizing: border-box;
			display: flex;
			align-items: center;
			gap: var(--knead-space-1, 0.25rem);
			inline-size: 100%;
			min-block-size: 44px;
			padding: var(--knead-space-2, 0.5rem) var(--knead-space-3, 0.75rem);
			text-align: inherit;
			font: inherit;
			overflow-wrap: anywhere;
			color: inherit;
		}
		thead button {
			appearance: none;
			background: none;
			border: 0;
			cursor: pointer;
			border-radius: var(--knead-radius-inner, 8px);
		}
		thead button:hover {
			background: var(--knead-surface-muted, Canvas);
		}
		thead button:focus-visible {
			outline: 2px solid var(--knead-focus, Highlight);
			outline-offset: -2px;
		}
		[data-align='start'] {
			text-align: start;
		}
		[data-align='end'] {
			text-align: end;
			font-variant-numeric: tabular-nums;
		}
		[data-align='center'] {
			text-align: center;
		}
		thead [data-align='end'] > :is(button, .head-label) {
			justify-content: flex-end;
		}
		thead [data-align='center'] > :is(button, .head-label) {
			justify-content: center;
		}
		.sort-icon {
			flex: none;
			color: var(--knead-text-secondary, GrayText);
			font-size: 0.8em;
		}
		th[aria-sort] .sort-icon {
			color: var(--knead-text, CanvasText);
		}
		tbody :is(th, td) {
			padding: var(--knead-space-3, 0.75rem);
			border-block-end: 1px solid var(--knead-border, GrayText);
			vertical-align: middle;
		}
		tbody th {
			font-weight: var(--knead-type-title-weight, 600);
		}
		thead th:last-child,
		tbody :is(th, td):last-child {
			padding-inline-end: var(--knead-space-3, 0.75rem);
		}
		tbody tr:last-child :is(th, td) {
			padding-block-end: var(--knead-space-5, 1.25rem);
		}
		.empty-cell {
			text-align: start;
		}
		.sr-only {
			position: absolute;
			inline-size: 1px;
			block-size: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		/* Column count, not just container width, can force letters into a single-column
		   stack. Keep readable widths at all sizes and let the detail viewport scroll. */
		table :is(th, td) {
			min-inline-size: max(5.5rem, 6ch);
		}
		thead button > span:first-child {
			min-inline-size: 0;
		}
		@container (max-width: 480px) {
			tbody :is(th, td) {
				padding: var(--knead-space-2, 0.5rem);
			}
			thead button,
			.head-label {
				padding-inline: var(--knead-space-2, 0.5rem);
			}
			tbody :is(th, td):last-child {
				padding-inline-end: var(--knead-space-3, 0.75rem);
			}
		}
		@media (forced-colors: active) {
			thead {
				background: Canvas;
				color: CanvasText;
			}
			thead button:focus-visible {
				outline-color: Highlight;
			}
			thead button:hover {
				text-decoration: underline;
			}
			.sort-icon {
				color: CanvasText;
			}
		}
	}
</style>
