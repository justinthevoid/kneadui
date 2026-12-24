<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';
	import { Home, HomeLead, type HomeProps } from '@kneadui/core/templates';
	import { Widget, type WidgetBoardLayout } from '@kneadui/core/widget-board';

	// Inside a page that has its own h1, pass 2.
	let { headingLevel }: { headingLevel?: HomeProps['headingLevel'] } = $props();

	// Replace these with your adapter's data.
	const needs = [
		{ id: 'invoice', title: 'An invoice is overdue', body: 'Ferry Books, $420, since Monday.' },
		{ id: 'cover', title: 'Pick a cover', body: 'Two drafts are ready.' }
	];
	const events = [
		{ time: '10:00', what: 'Call the printer' },
		{ time: '1:30', what: 'Proofread chapter 4' },
		{ time: '4:00', what: 'Pack the mail orders' }
	];
	const sales = [
		{ shop: 'Web shop', total: '$1,284' },
		{ shop: 'Market stall', total: '$612' }
	];
	const parcels = ['Paper, out for delivery', 'Ink, arrives Thursday'];

	const widgets = [
		{ id: 'today', label: 'Today' },
		{ id: 'sales', label: 'Sales' },
		{ id: 'parcels', label: 'Parcels', shrinkFirst: true }
	];
	const start = {
		version: 1,
		order: ['today', 'sales', 'parcels'],
		preferredSizes: { today: 'L', sales: 'M', parcels: 'M' },
		hidden: []
	} as const;
	const defaults = {
		wide: { ...start, formFactor: 'wide' },
		narrow: { ...start, formFactor: 'narrow' }
	} as const;

	// Read the saved layouts here, save each new one in `onlayout`, and put the old one back if
	// saving fails.
	let layouts = $state.raw<{ wide?: WidgetBoardLayout; narrow?: WidgetBoardLayout }>({});
	let changed = $state<string>();
	let openTile = $state<string | null>(null);
</script>

{#snippet need(item: (typeof needs)[number])}
	<Card title={item.title} headingLevel={3} elevation="resting" tint="none">
		<p>{item.body}</p>
		<Button size="sm" onclick={() => (openTile = 'needs')}>Look into it</Button>
	</Card>
{/snippet}

<Home
	eyebrow="Pressroom"
	title="Tuesday, March 3"
	headline="Three things on today, and two need you."
	{headingLevel}
	{widgets}
	{defaults}
	{layouts}
	{changed}
	onlayout={(intent) => {
		layouts = { ...layouts, [intent.layout.formFactor]: intent.layout };
		changed = intent.id;
	}}
	extras={[{ id: 'needs', label: 'Needs you' }]}
	leadLabel="Needs you"
	bind:openTile
>
	{#snippet actions()}Updated 9:30 AM{/snippet}
	{#snippet lead({ folded })}
		<HomeLead
			title="Needs you"
			items={needs}
			item={need}
			summary="2 need you"
			{folded}
			onmore={() => (openTile = 'needs')}
		/>
	{/snippet}
	{#snippet widget({ id }, size)}
		<Widget {size}>
			{#snippet small()}
				{#if id === 'today'}{events[0].time} {events[0].what}
				{:else if id === 'sales'}$1,896
				{:else}{parcels.length} on the way{/if}
			{/snippet}
			{#snippet medium()}
				{#if id === 'today'}
					{#each events as { time, what } (time)}<span>{time} {what}</span>{/each}
				{:else if id === 'sales'}
					{#each sales as { shop, total } (shop)}<span>{shop} {total}</span>{/each}
				{:else}
					{#each parcels as parcel (parcel)}<span>{parcel}</span>{/each}
				{/if}
			{/snippet}
			{#snippet strip()}{id === 'sales' ? '$1,896' : ''}{/snippet}
		</Widget>
	{/snippet}
	{#snippet detail(id)}
		{#if id === 'needs'}
			{#each needs as item (item.id)}<p><strong>{item.title}.</strong> {item.body}</p>{/each}
		{:else if id === 'today'}
			{#each events as { time, what } (time)}<p>{time} {what}</p>{/each}
		{:else if id === 'sales'}
			{#each sales as { shop, total } (shop)}<p>{shop}: {total} this week</p>{/each}
		{:else}
			{#each parcels as parcel (parcel)}<p>{parcel}</p>{/each}
		{/if}
	{/snippet}
</Home>
