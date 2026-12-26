<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Button, Card, Dialog, ThemeProvider } from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	// Private proof of the packaged internal implementation. Do not add a
	// public export or import a source copy of the component.
	import WidgetBoard, {
		type BoardOpenIntent
	} from '../../../../../../packages/core/dist/internal/WidgetBoard.svelte';
	import type {
		BoardFitInput,
		WideAllocation
	} from '../../../../../../packages/core/dist/internal/widget-board-plan.js';
	import type {
		WidgetBoardLayout,
		WidgetBoardPreferredSize
	} from '../../../../../../packages/core/dist/internal/widget-board-layout.js';

	let { url }: { url: URL } = $props();
	const query = untrack(() => url.searchParams);
	const direction = query.get('dir') === 'rtl' ? 'rtl' : 'ltr';
	const mode = query.get('mode') === 'dark' ? 'dark' : 'light';
	const motion =
		query.get('motion') === 'system'
			? 'system'
			: query.get('motion') === 'reduced'
				? 'reduced'
				: 'none';
	type Scenario =
		'roomy' | 'compact' | 'priority' | 'overflow' | 'tiny' | 'unknown' | 'narrow' | 'future';
	const scenarios: Scenario[] = [
		'roomy',
		'compact',
		'priority',
		'overflow',
		'tiny',
		'unknown',
		'narrow',
		'future'
	];
	const titles: Record<string, string> = {
		a: 'Weather',
		b: 'Projects',
		c: 'Today',
		d: 'Machines',
		e: 'History',
		f: 'Notes'
	};
	const labels: Record<string, string> = {
		a: 'Cloudy',
		b: '2 active',
		c: '3 events',
		d: '3 online',
		e: '4 updates',
		f: 'Reference'
	};
	const all = Object.keys(titles);
	function snapshot(
		formFactor: WidgetBoardLayout['formFactor'],
		ids: string[],
		sizes: WidgetBoardPreferredSize[],
		hidden: string[] = []
	): WidgetBoardLayout {
		return {
			version: 1,
			formFactor,
			order: ids,
			preferredSizes: Object.fromEntries(ids.map((id, i) => [id, sizes[i]])),
			hidden
		};
	}
	const wide: WideAllocation = {
		width: 560,
		height: 320,
		columns: 4,
		rows: 2,
		leadColumns: 0,
		columnGap: 16,
		rowGap: 12,
		minLogicalWidth: 120,
		minHeaderHeight: 44
	};
	function fitFor(s: Scenario): BoardFitInput {
		if (s === 'narrow') {
			const defaults = snapshot('narrow', all, ['S', 'L', 'S', 'S', 'M', 'S'], ['f']);
			return {
				form: 'narrow',
				defaults,
				saved: defaults,
				allocation: { width: 430, columnGap: 12, rowGap: 12, minLogicalWidth: 100 }
			};
		}
		const defaults =
			s === 'overflow'
				? snapshot('wide', all, ['L', 'M', 'L', 'M', 'S', 'L'], ['b'])
				: snapshot('wide', all.slice(0, 4), ['M', 'S', 'S', 'S']);
		const allocation =
			s === 'roomy'
				? { ...wide, width: 1000, height: 380, columns: 8, rows: 2, leadColumns: 2 }
				: s === 'overflow'
					? { ...wide, height: 160, rows: 1 }
					: s === 'tiny'
						? { ...wide, width: 40, height: 80 }
						: wide;
		return {
			form: 'wide',
			allocation,
			defaults,
			saved: s === 'future' ? { ...defaults, version: 99 } : defaults,
			priorities: defaults.order.filter((id) => !defaults.hidden.includes(id)).reverse(),
			headers: s === 'priority' ? 'priority' : 'last-resort',
			stateBudget: s === 'unknown' ? 0 : 10000
		};
	}
	const initial = scenarios.find((s) => s === query.get('case')) ?? 'roomy';
	let scenario = $state(initial);
	let fit = $state.raw(fitFor(initial));
	let ready = $state(false);
	let contentVersion = $state(0);
	let longContent = $state(false);
	let smallContainer = $state(false);
	let selected = $state.raw<BoardOpenIntent | null>(null);
	let detailOpen = $state(false);
	let intentCount = $state(0);
	let hasLead = $derived(fit.form === 'narrow' || fit.allocation.leadColumns > 0);
	let detailIds = $derived(
		selected ? (selected.kind === 'widget' ? [selected.id] : selected.ids) : []
	);
	function change(event: Event) {
		const next = (event.currentTarget as HTMLSelectElement).value as Scenario;
		if (!scenarios.includes(next)) return;
		scenario = next;
		fit = fitFor(next);
	}
	function refit() {
		fit = fitFor(scenario);
	}
	function open(intent: BoardOpenIntent) {
		selected = intent;
		intentCount++;
		detailOpen = true;
	}
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>Canonical WidgetBoard — internal construction</title></svelte:head>
<ThemeProvider {mode} {motion} desk>
	<main data-ready={ready} dir={direction}>
		<h1>Canonical WidgetBoard construction</h1>
		<p>Explicit synthetic allocation; internal built component, no host defaults or saves.</p>
		<div class="controls">
			<label
				>Scenario
				<select value={scenario} onchange={change}>
					{#each scenarios as s (s)}<option value={s}>{s}</option>{/each}
				</select>
			</label>
			<Button size="sm" onclick={() => contentVersion++}>Update content</Button>
			<Button size="sm" onclick={() => (longContent = !longContent)}
				>{longContent ? 'Restore short content' : 'Oversize content'}</Button
			>
			<Button size="sm" onclick={refit}>New fit event</Button>
			<Button size="sm" onclick={() => (smallContainer = !smallContainer)}
				>{smallContainer ? 'Restore allocation' : 'Shrink container'}</Button
			>
		</div>
		<p>Open intents: <span data-testid="intent-count">{intentCount}</span></p>
		<div class="allocation" class:small={smallContainer}>
			{#snippet summary(id: string, size: 'H' | 'S' | 'M' | 'L')}
				{#if size !== 'H'}
					<span>{labels[id]} · {contentVersion}</span>
					{#if longContent && id === 'a'}<span>{'Long fictional summary '.repeat(100)}</span>{/if}
				{/if}
			{/snippet}
			{#snippet lead()}
				<Card title="Needs you" elevation="resting"><p>One fictional action</p></Card>
			{/snippet}
			<WidgetBoard
				label="Canonical widget board"
				{fit}
				name={(id) => titles[id]}
				{summary}
				lead={hasLead ? lead : undefined}
				onopen={open}
			/>
		</div>
		<Dialog title="Widget details" bind:open={detailOpen} size="sm">
			<p data-testid="intent-kind">{selected?.kind}</p>
			<ul>
				{#each detailIds as id (id)}<li data-detail-id={id}>{titles[id]}</li>{/each}
			</ul>
		</Dialog>
	</main>
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		:global(html),
		:global(body) {
			margin: 0;
		}
		main {
			box-sizing: border-box;
			min-inline-size: 0;
			padding: var(--knead-space-3, 0.75rem);
		}
		h1 {
			font-size: 1.25rem;
			margin: 0;
		}
		p {
			margin: var(--knead-space-2, 0.5rem) 0;
		}
		.controls {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2, 0.5rem);
			align-items: center;
		}
		label {
			display: flex;
			gap: 0.4rem;
			align-items: center;
			flex-wrap: wrap;
			min-inline-size: 0;
		}
		select {
			font: inherit;
			max-inline-size: 100%;
			min-block-size: 44px;
			color: inherit;
			background: var(--knead-surface-resting, Canvas);
		}
		.allocation {
			min-inline-size: 0;
		}
		.allocation.small {
			max-inline-size: 180px;
		}
	}
</style>
