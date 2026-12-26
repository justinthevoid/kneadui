<script lang="ts">
	import { mount, onMount, unmount, untrack } from 'svelte';
	import {
		ThemeProvider,
		Button,
		Table as RootTable,
		Skeleton as RootSkeleton,
		EmptyState as RootEmptyState,
		type MotionPreference
	} from '@kneadui/core';
	import { Table, type TableColumn, type TableSort } from '@kneadui/core/table';
	import { Skeleton } from '@kneadui/core/skeleton';
	import { EmptyState } from '@kneadui/core/empty-state';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(asked) ? createHostStub(asked) : undefined;
	if (stub) setKneadHost(stub.port);
	const mode =
		params.get('mode') === 'dark'
			? 'dark'
			: params.get('mode') === 'light'
				? 'light'
				: stub
					? 'host'
					: 'light';
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	const motion = motions.find((value) => value === params.get('motion')) ?? 'system';
	const narrow = params.get('narrow') === '1';
	const many = params.get('many') === '1';
	const tiny = params.get('tiny') === '1';
	const short = params.get('short') === '1';
	const readonlySort = params.get('readonly') === '1';
	const initialLoading = params.get('initialLoading') === '1';
	const domReduced = params.get('domReduced') === '1';
	const shadowSkeleton = params.get('shadowSkeleton') === '1';
	const legacyReduced = params.get('domReduced') === 'legacy';
	const dir = params.get('dir') === 'rtl' ? 'rtl' : 'ltr';
	type Row = { id: number; name: string; size: number; status: string };
	const initial: Row[] = Array.from({ length: 16 }, (_, i) => ({
		id: i + 1,
		name:
			i === 0
				? 'Reference Z'
				: i === 1
					? 'Reference A'
					: i === 2 && narrow
						? 'VeryLongUnbrokenReferenceName'.repeat(4)
						: 'Reference ' + String(i).padStart(2, '0'),
		size: (17 - i) * 3,
		status: i % 2 ? 'Queued' : 'Ready'
	}));
	const columns: TableColumn[] = [
		{ id: 'name', label: 'Name', rowHeader: true, sortable: true },
		{ id: 'size', label: 'Size (MB)', align: 'end', sortable: true },
		{ id: 'status', label: 'State' },
		{ id: 'action', label: 'Action' },
		...(many
			? Array.from({ length: 4 }, (_, i) => ({ id: 'detail-' + i, label: 'Detail ' + (i + 1) }))
			: [])
	];
	let rows = $state<Row[]>(
		initialLoading
			? []
			: readonlySort
				? [...initial].sort((a, b) => b.name.localeCompare(a.name))
				: [...initial]
	);
	let sort = $state<TableSort | null>(
		readonlySort ? { column: 'name', direction: 'descending' } : null
	);
	let requested = $state<TableSort | null>(null);
	let intents = $state(0);
	let loading = $state(initialLoading);
	let selected = $state('');
	let recoveries = $state(0);
	let ready = $state(false);
	let preference = $state<MotionPreference>(motion);
	let showSkeleton = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
	function mountShadowSkeleton(host: HTMLDivElement) {
		const shadow = host.attachShadow({ mode: 'open' });
		const styles = document.createElement('style');
		styles.textContent = '.shadow-caller { opacity: 0.45; --knead-duration-slow: 1200ms; }';
		const target = document.createElement('div');
		shadow.append(styles, target);
		const instance = mount(Skeleton, {
			target,
			props: { label: 'Loading shadow metadata', lines: 3, class: 'shadow-caller' }
		});
		return () => {
			void unmount(instance);
		};
	}
	function request(next: TableSort) {
		requested = next;
		intents += 1;
	}
	function confirm() {
		if (!requested) return;
		const next = requested;
		const sign = next.direction === 'ascending' ? 1 : -1;
		rows = [...rows].sort(
			(a, b) => sign * (next.column === 'name' ? a.name.localeCompare(b.name) : a.size - b.size)
		);
		sort = next;
		requested = null;
	}
	function reset() {
		rows = [...initial];
		sort = null;
		requested = null;
		loading = false;
	}
</script>

<svelte:head><title>Table — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Table</h1>
	<p data-testid="same-exports">
		Same exports: {Table === RootTable &&
			Skeleton === RootSkeleton &&
			EmptyState === RootEmptyState}
	</p>
	<ThemeProvider {mode} motion={preference}>
		<div class="fixture">
			<h2>Review records</h2>
			<div class="controls">
				<Button onclick={confirm}>Confirm sort</Button>
				<Button onclick={() => (requested = null)}>Reject sort</Button>
				<Button
					onclick={() => {
						rows = [];
						sort = null;
						requested = null;
						loading = true;
					}}>Load empty</Button
				>
				<Button onclick={() => (loading = true)}>Load with retained rows</Button>
				<Button onclick={() => (loading = false)}>Finish loading</Button>
				<Button onclick={reset}>Restore rows</Button>
			</div>
			<p data-testid="intent">
				Intents: {intents}; pending: {requested
					? requested.column + ' ' + requested.direction
					: 'none'}
			</p>
			<p data-testid="selected">Last selected: {selected}</p>
			<p data-testid="recoveries">Recovery clicks: {recoveries}</p>
			<div class={['table-frame', narrow && 'narrow', many && 'many']}>
				<Table
					caption="Render records"
					{rows}
					{columns}
					rowKey={(row) => row.id}
					{sort}
					onSortChange={readonlySort ? undefined : request}
					{loading}
					loadingLabel="Loading render records"
					emptyTitle="No render records"
					emptyDescription="Choose a different filter."
					maxHeight={tiny ? '40px' : short ? '90px' : '18rem'}
					{dir}
				>
					{#snippet cell(row, column)}
						{#if column.id === 'action'}
							<button class="row-action" onclick={() => (selected = row.name)}>Open {row.id}</button
							>
						{:else if column.id === 'name'}{row.name}
						{:else if column.id === 'size'}{row.size}
						{:else}{row.status}{/if}
					{/snippet}
					{#snippet emptyActions()}<Button onclick={() => (recoveries += 1)}>Clear filters</Button
						>{/snippet}
				</Table>
			</div>
			<h2>Standalone fallback parts</h2>
			<div class="controls">
				<Button onclick={() => (showSkeleton = !showSkeleton)}>Toggle skeleton</Button>
				<Button onclick={() => (preference = 'none')}>Motion none</Button>
				<Button onclick={() => (preference = 'system')}>Motion system</Button>
			</div>
			{#if showSkeleton}
				{#if shadowSkeleton}
					<div data-testid="shadow-skeleton-host" {@attach mountShadowSkeleton}></div>
				{:else}
					<div
						data-testid="standalone-skeleton"
						data-knead-theme={domReduced ? '' : undefined}
						data-motion={domReduced || legacyReduced ? 'reduced' : undefined}
					>
						<Skeleton label="Loading metadata" lines={domReduced ? 101 : 3} />
					</div>
				{/if}
			{/if}
			<div data-testid="elliptical-skeleton">
				<Skeleton variant="circle" width="64px" height="32px" />
			</div>
			<EmptyState title="Access required" description="Ask the collection owner." kind="permission">
				{#snippet icon()}<span data-testid="custom-empty-icon">?</span>{/snippet}
				{#snippet actions()}<Button onclick={() => (recoveries += 1)}>Request access</Button
					>{/snippet}
			</EmptyState>
			<EmptyState title="No items" description="Nothing matches." />
			<EmptyState
				title="Temporarily unavailable"
				description="Try another view."
				kind="unavailable"
			/>
			<EmptyState title="Could not load" description="No data was changed." kind="error" />
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	main {
		max-inline-size: 56rem;
		margin: 1rem auto;
		padding: 1rem;
		min-inline-size: 0;
		font-family: system-ui;
	}
	.fixture {
		display: grid;
		gap: var(--knead-space-3);
		min-inline-size: 0;
		padding: var(--knead-space-3);
		background: var(--knead-surface-resting);
		color: var(--knead-text);
	}
	.controls {
		display: flex;
		gap: var(--knead-space-2);
		flex-wrap: wrap;
		min-inline-size: 0;
	}
	p,
	h2 {
		margin: 0;
	}
	.table-frame {
		min-inline-size: 0;
		max-inline-size: 100%;
	}
	.many {
		inline-size: 481px;
		max-inline-size: 100%;
	}
	.narrow {
		inline-size: 320px;
	}
	.row-action {
		min-block-size: 44px;
		color: inherit;
		background: var(--knead-surface-resting);
		border: 1px solid var(--knead-border);
		border-radius: var(--knead-radius-inner);
		padding: var(--knead-space-2);
		white-space: nowrap;
	}
	.row-action:focus-visible {
		outline: 2px solid var(--knead-focus);
	}
</style>
