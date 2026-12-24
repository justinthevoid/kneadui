<script lang="ts">
	// The home page's opening example: the Home template with an invented day in it.
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';
	import { LiveActivity, type ActivityRecord } from '@kneadui/core/live-activity';
	import { Meter } from '@kneadui/core/meter';
	import { Sparkline } from '@kneadui/core/sparkline';
	import { Home, HomeLead } from '@kneadui/core/templates';
	import { WeatherIcon } from '@kneadui/core/weather';
	import rain from '@kneadui/core/weather/icons/mostly-clear-day-rain';
	import { Widget, type WidgetBoardLayout } from '@kneadui/core/widget-board';

	import Room from './Room.svelte';

	const start = [
		{
			id: 'cover',
			title: 'Pick a cover for issue 12',
			body: 'Two drafts are ready.',
			do: 'Pick one'
		},
		{ id: 'invoice', title: 'An invoice is overdue', body: 'Ferry Books, $420.', do: 'Remind them' }
	];
	const events = [
		['10:00', 'Call the printer'],
		['1:30', 'Proofread chapter 4'],
		['4:00', 'Pack the mail orders']
	];
	const week = [31, 38, 36, 44, 47, 52, 64];

	const widgets = [
		{ id: 'weather', label: 'Weather' },
		{ id: 'sales', label: 'Prints sold' },
		{ id: 'today', label: 'Today' },
		{ id: 'press', label: 'Press 2' }
	];
	const board = {
		version: 1,
		order: ['weather', 'sales', 'today', 'press'],
		preferredSizes: { weather: 'M', sales: 'M', today: 'S', press: 'S' },
		hidden: []
	} as const;
	const defaults = {
		wide: { ...board, formFactor: 'wide' },
		narrow: { ...board, formFactor: 'narrow' }
	} as const;

	let layouts = $state.raw<{ wide?: WidgetBoardLayout; narrow?: WidgetBoardLayout }>({});
	let changed = $state<string>();
	let openTile = $state<string | null>(null);
	let needs = $state.raw(start);

	const printing: ActivityRecord = {
		id: 'catalogue',
		who: 'Press 2',
		what: 'Printing the catalogue',
		startedAt: 1,
		outcome: { status: 'pending' },
		progress: { done: 14, total: 40 }
	};
</script>

{#snippet need(item: (typeof start)[number])}
	<Card title={item.title} headingLevel={3} elevation="resting" tint="none">
		<p>{item.body}</p>
		<Button size="sm" onclick={() => (needs = needs.filter(({ id }) => id !== item.id))}>
			{item.do}
		</Button>
	</Card>
{/snippet}
{#snippet lines(rows: string[][])}
	{#each rows as [first, second] (first)}
		<span class="line"><span>{first}</span><span>{second}</span></span>
	{/each}
{/snippet}

<Room height={760}>
	<Home
		eyebrow="Pressroom"
		title="Tuesday, March 3"
		headline={needs.length
			? `Rain from 1 PM, and ${needs.length === 1 ? 'one thing needs' : 'two things need'} you.`
			: 'Rain from 1 PM. Nothing needs you.'}
		headingLevel={2}
		{widgets}
		{defaults}
		{layouts}
		{changed}
		onlayout={(intent) => {
			layouts = { ...layouts, [intent.layout.formFactor]: intent.layout };
			changed = intent.id;
		}}
		leadLabel="Needs you"
		bind:openTile
	>
		{#snippet activity()}<LiveActivity records={[printing]} />{/snippet}
		{#snippet lead({ folded })}
			<HomeLead
				title="Needs you"
				items={needs}
				item={need}
				empty="All quiet"
				summary={`${needs.length} need you`}
				{folded}
			/>
		{/snippet}
		{#snippet widget({ id }, size)}
			<Widget {size}>
				{#snippet small()}
					{#if id === 'weather'}<span class="number">52°</span>
					{:else if id === 'sales'}<span class="number">312</span>
					{:else if id === 'today'}
						<span class="number">{events[0][0]}</span>{events[0][1]}, then two more
					{:else}
						<span class="number">14 of 40</span>
						<Meter label="Sheets printed" value={14} max={40} />
					{/if}
				{/snippet}
				{#snippet medium()}
					{#if id === 'weather'}
						<span class="row">
							<WeatherIcon icon={rain} label="Rain later" size={84} />
							<span><span class="number large">52°</span>Rain from 1 PM</span>
						</span>
					{:else if id === 'sales'}
						<span class="row">
							<span><span class="number large">312</span>Up 24 from last week</span>
							<span class="line-chart"
								><Sparkline points={week} label="Prints sold each day" /></span
							>
						</span>
					{:else if id === 'today'}{@render lines(events)}
					{:else}
						<span class="number">14 of 40 sheets</span>
						<Meter label="Sheets printed" value={14} max={40} />
					{/if}
				{/snippet}
				{#snippet strip()}{id === 'sales' ? '312' : id === 'weather' ? '52°' : ''}{/snippet}
			</Widget>
		{/snippet}
		{#snippet detail(id)}
			{#if id === 'weather'}<p>52° now, and rain from 1 PM until the evening.</p>
			{:else if id === 'sales'}<p>312 prints this week. Saturday was the best day, with 64.</p>
			{:else if id === 'today'}{#each events as [time, what] (time)}<p>{time} {what}</p>{/each}
			{:else}<p>14 of 40 sheets are printed.</p>{/if}
		{/snippet}
	</Home>
</Room>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.number {
		display: block;
		font-size: var(--knead-type-number-m-size);
		font-weight: var(--knead-type-number-m-weight);
		font-variant-numeric: tabular-nums;
		line-height: 1.2;
	}
	.large {
		font-size: 2.75rem;
		font-weight: 400;
		letter-spacing: -0.03em;
		line-height: 1.05;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.line-chart {
		flex: 1;
		min-inline-size: 0;
	}
	.line {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}
	.line > :last-child {
		color: var(--knead-text-secondary);
	}
</style>
