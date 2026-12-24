# A home screen

Start from `Home` in `@kneadui/core/templates` for the screen an app opens on: a header, a column of what needs attention, and widgets people can move, resize and open. It needs 0.1.0-next.10 or later; on an older version, upgrade every `@kneadui` package together. For numbers and tables with nothing to rearrange, use the dashboard recipe instead.

Save this as a component, then replace the sample data, widgets and details with the consumer's own.

```svelte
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
```

- Keep each widget's `id` stable, and list every widget in both `defaults`. The board refuses a layout with a widget it doesn't know.
- Draw each widget at `S`, `M` and `L` with `Widget`, and give it a short `strip`. A widget is a button, so put no links or buttons in it. Put them in its detail or in the lead.
- The board shows only the `layouts` you pass. Apply `onlayout`'s layout at once, save it in the consumer's adapter, and put the old one back if saving fails. Pass where the save is in `layoutOutcome` (`pending`, then `confirmed` or `failed`), or the board says nothing about saving. Leave `onlayout` out when nothing can be saved.
- `detail` gets an id and draws its content. Don't build a dialog, a drawer, tabs or a host check: the template picks the panel. Handle loading and errors inside the detail and the widget they belong to, with the last updated time and a retry.
- Name anything else that opens in `extras`, such as the lead's whole list, and open it by setting `openTile`.
- Give `HomeLead` its items most pressing first; it folds from the end. Pass it `folded`, and `onmore` to open them all.
- Put `LiveActivity` in the `activity` snippet when something runs, and leave the snippet's content out when nothing does.
- Pass `loading` until the first data arrives. A refresh changes the data, never the layouts or `openTile`.
- Render it inside the app's `ThemeProvider` ([setup](setup.md)). In a host, set the host port above it, so it sees the container and the bottom inset.
