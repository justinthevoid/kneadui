<script lang="ts">
	// A whole home on fixture data, from the built packages: the app part of the Home template. It
	// owns the layouts, the data and what is open, and tells the template.
	import { untrack, type Snippet } from 'svelte';
	import { Button, Card, StatusBadge, Table, type Outcome, type TableColumn } from '@kneadui/core';
	import { LiveActivity } from '@kneadui/core/live-activity';
	import { Home, HomeLead, homeMore, type HomeExtra } from '@kneadui/core/templates';
	import type {
		WidgetBoardLayout,
		WidgetBoardLayoutIntent,
		WidgetBoardLayouts,
		WidgetBoardLevel
	} from '@kneadui/core/widget-board';
	import HomeWidget from './HomeWidget.svelte';
	import { activity as runningNow, manyNeeds, needs, notes, type Need } from './home';
	import {
		crowded,
		earlier,
		events,
		homeDefaults,
		homeWidgets,
		hours,
		machines,
		projects
	} from './widget-board-home';

	let {
		more = false,
		pressing = 'some',
		running = true,
		waiting = false,
		editable = true,
		start = null,
		actions: extraActions,
		onheard
	}: {
		/** Ten widgets instead of five. */
		more?: boolean;
		pressing?: 'none' | 'some' | 'many';
		running?: boolean;
		/** Starts with no data, until `load`. */
		waiting?: boolean;
		editable?: boolean;
		/** What is open from the start. */
		start?: string | null;
		actions?: Snippet;
		/** Hears each change the template made to what is open. */
		onheard?: (id: string | null) => void;
	} = $props();

	const home = untrack(() => (more ? crowded : { widgets: homeWidgets, defaults: homeDefaults }));
	const extras: readonly HomeExtra[] = [
		{ id: 'needs', label: 'Needs you' },
		{ id: 'dentist', label: 'Notes for Dentist' }
	];

	let openTile = $state<string | null>(untrack(() => start));
	let editing = $state(false);
	let layouts = $state.raw<Partial<WidgetBoardLayouts<WidgetBoardLayout>>>({});
	let changed = $state<string>();
	let layoutOutcome = $state.raw<Outcome>();
	let loading = $state(untrack(() => waiting));
	let updated = $state('9:30 AM');
	let level = $state<WidgetBoardLevel>();
	let gone = $state<string>();
	let taken = $state('');

	// New objects on every update, as an app that maps its tool result would pass.
	const widgets = $derived(
		home.widgets
			.filter((item) => item.id !== gone)
			.map((item) => (level && item.id !== 'weather' ? { ...item, level } : { ...item }))
	);
	const defaults = $derived.by(() => {
		if (!gone) return home.defaults;
		const without = (layout: WidgetBoardLayout): WidgetBoardLayout => ({
			...layout,
			order: layout.order.filter((id) => id !== gone),
			preferredSizes: Object.fromEntries(
				Object.entries(layout.preferredSizes).filter(([id]) => id !== gone)
			)
		});
		return { wide: without(home.defaults.wide), narrow: without(home.defaults.narrow) };
	});
	const cards = $derived(
		(pressing === 'none' ? [] : pressing === 'many' ? manyNeeds : needs).map((need) => ({
			...need
		}))
	);

	/** A real app saves the layout too, and puts the old one back when that fails. */
	function keep(intent: WidgetBoardLayoutIntent) {
		layouts = { ...layouts, [intent.layout.formFactor]: intent.layout };
		changed = intent.id;
	}

	/** New data for everything, with nothing asked of the page. */
	export function refresh(time = '9:45 AM') {
		updated = time;
		level = 'pressing';
	}
	export const load = () => (loading = false);
	export const open = (id: string | null) => (openTile = id);
	export const opened = () => openTile;
	export const edit = (on: boolean) => (editing = on);
	/** How saving the last layout change goes, or nothing. */
	export const outcome = (next?: Outcome) => (layoutOutcome = next);
	/** The app stops having this widget. */
	export const drop = (id: string) => (gone = id);
	export const overflow = homeMore;

	const tones = {
		now: { tone: 'error', label: 'Needs you now' },
		call: { tone: 'neutral', label: 'Your call' },
		watch: { tone: 'warning', label: 'Worth watching' },
		know: { tone: 'neutral', label: 'Just so you know' }
	} as const;
	const columns: TableColumn[] = [
		{ id: 'what', label: 'What', rowHeader: true },
		{ id: 'value', label: 'Now', align: 'end' },
		{ id: 'more', label: 'Status', align: 'end' }
	];
	const rows = (list: readonly (readonly string[])[]) =>
		list.map(([what, value, more]) => ({ what, value, more: more ?? '' }));
	const tables: Record<string, { caption: string; rows: ReturnType<typeof rows> }> = {
		weather: { caption: 'The next six hours', rows: rows(hours) },
		projects: { caption: 'Every project', rows: rows(projects) },
		today: {
			caption: 'The rest of today',
			rows: rows(events.map(([time, what, more]) => [what, time, more]))
		},
		machines: { caption: 'Every machine', rows: rows(machines) },
		earlier: {
			caption: 'Since 6 AM',
			rows: rows(earlier.map(([time, what, more]) => [what, time, more]))
		}
	};
</script>

{#snippet headline()}
	Rain from 1 PM and four things on today.
	{#if pressing !== 'none'}<strong>One needs you now.</strong>{/if}
{/snippet}

{#snippet card(need: Need)}
	<Card
		title={need.title}
		meta={need.source}
		headingLevel={3}
		tone={need.level === 'now' ? 'danger' : 'neutral'}
		tint={need.level === 'now' ? 'card' : 'none'}
		elevation={need.level === 'now' ? 'raised' : 'resting'}
	>
		{#snippet badge()}
			<StatusBadge tone={tones[need.level].tone} label={tones[need.level].label} />
		{/snippet}
		<p class="body">{need.body}</p>
		{#if need.actions.length}
			<p class="buttons">
				{#each need.actions as action, index (action)}
					<Button
						size="sm"
						variant={index ? 'quiet' : 'primary'}
						onclick={() => (taken = `${need.source}: ${action}`)}>{action}</Button
					>
				{/each}
			</p>
		{/if}
	</Card>
{/snippet}

<Home
	eyebrow="Example studio"
	title="Tuesday, March 3"
	headline={loading ? undefined : headline}
	{widgets}
	{defaults}
	{layouts}
	{changed}
	{layoutOutcome}
	{loading}
	{extras}
	leadLabel="Needs you"
	onlayout={editable ? keep : undefined}
	bind:editing
	bind:openTile
	onOpenTileChange={onheard}
>
	{#snippet activity()}{#if running}<LiveActivity records={runningNow} />{/if}{/snippet}
	{#snippet actions()}
		<span class="actions">
			<span data-field="updated">Updated {updated}</span>
			{@render extraActions?.()}
		</span>
	{/snippet}
	{#snippet lead({ folded })}
		<HomeLead
			title="Needs you"
			items={cards}
			item={card}
			summary="1 needs you now"
			{folded}
			{loading}
			onmore={() => (openTile = 'needs')}
		/>
	{/snippet}
	{#snippet widget(item, size)}<HomeWidget id={item.id} {size} />{/snippet}
	{#snippet detail(id)}
		{#if id === 'needs'}
			<div class="cards">
				{#each cards as need (need.id)}{@render card(need)}{/each}
			</div>
		{:else if id === 'dentist'}
			<ul>
				{#each notes as note (note)}<li>{note}</li>{/each}
			</ul>
		{:else}
			<p class="meta">Updated {updated}</p>
			{#if tables[id]}
				<Table
					caption={tables[id].caption}
					rows={tables[id].rows}
					{columns}
					rowKey={(row) => row.what}
				>
					{#snippet cell(row, column)}{row[column.id as keyof typeof row]}{/snippet}
				</Table>
			{:else}
				<p>Nothing new here.</p>
			{/if}
			{#if id === 'today'}
				<p><Button size="sm" onclick={() => (openTile = 'dentist')}>Notes for Dentist</Button></p>
			{/if}
		{/if}
	{/snippet}
</Home>
<span class="said" role="status" data-field="taken">{taken}</span>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	.body {
		margin: 0;
		color: var(--knead-text-secondary, inherit);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 12px 0 0;
	}
	.cards {
		display: grid;
		gap: 12px;
	}
	.meta {
		margin: 0 0 12px;
		color: var(--knead-text-secondary, inherit);
		font-size: var(--knead-type-meta-size, 0.875rem);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.said {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
