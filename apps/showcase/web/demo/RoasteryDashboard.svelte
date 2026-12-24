<script lang="ts">
	// The Dashboard template filled with a synthetic roaster's week, from the built packages only.
	import type { Snippet } from 'svelte';
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';
	import { StatusBadge } from '@kneadui/core/status-badge';
	import { Table } from '@kneadui/core/table';
	import { Dashboard, type DashboardProps, type DashboardTile } from '@kneadui/core/templates';
	import { TrendCard } from '@kneadui/core/trend-card';
	import {
		dayColumns,
		days,
		figures,
		orderColumns,
		orders,
		roastColumns,
		roasts
	} from './dashboard';

	let {
		height,
		loading = false,
		extra = 0,
		openTile = $bindable(null),
		onOpenTileChange,
		without,
		actions
	}: {
		height?: DashboardProps['height'];
		/** No figures and no rows yet. */
		loading?: boolean;
		/** Added to the revenue, as a later reading of it. */
		extra?: number;
		openTile?: DashboardProps['openTile'];
		onOpenTileChange?: DashboardProps['onOpenTileChange'];
		/** The id of a tile to leave out. */
		without?: string;
		actions?: Snippet;
	} = $props();

	let addressed = $state(false);

	const all: DashboardTile[] = [
		{ id: 'revenue', content: revenue, detail: { label: 'Revenue by day', content: byDay } },
		{
			id: 'orders',
			content: ordersCount,
			detail: { label: 'How orders arrived', content: channels, panel: 'popover' }
		},
		{ id: 'subscribers', content: subscribers },
		{ id: 'refunds', content: refunds },
		{
			id: 'roasts',
			span: 'half',
			content: bestSellers,
			detail: { label: 'About these roasts', content: roastNotes }
		},
		{
			id: 'recent',
			span: 'half',
			content: recentOrders,
			detail: { label: 'The order that needs an address', content: heldOrder }
		}
	];
	const tiles = $derived(all.filter((tile) => tile.id !== without));
</script>

{#snippet figure(index: number, added = 0)}
	{@const { label, value, format, change, points } = figures[index]}
	<TrendCard
		layout="tile"
		{label}
		outcome={loading ? undefined : { status: 'confirmed', value: value + added }}
		empty="Loading"
		{format}
		{change}
		{points}
		pointsLabel="Last 7 days"
	/>
{/snippet}
{#snippet revenue()}{@render figure(0, extra)}{/snippet}
{#snippet ordersCount()}{@render figure(1)}{/snippet}
{#snippet subscribers()}{@render figure(2)}{/snippet}
{#snippet refunds()}{@render figure(3)}{/snippet}

{#snippet bestSellers()}
	<Card title="Best sellers" elevation="resting" tint="none">
		<Table
			caption="Bags sold in the last 7 days"
			rows={loading ? [] : roasts}
			columns={roastColumns}
			rowKey={(roast) => roast.name}
			{loading}
		>
			{#snippet cell(roast, column)}
				{column.id === 'name' ? roast.name : column.id === 'bags' ? roast.bags : roast.revenue}
			{/snippet}
		</Table>
	</Card>
{/snippet}
{#snippet recentOrders()}
	<Card title="Recent orders" elevation="resting" tint="none">
		<Table
			caption="The latest four orders"
			rows={loading ? [] : orders}
			columns={orderColumns}
			rowKey={(order) => order.id}
			{loading}
		>
			{#snippet cell(order, column)}
				{#if column.id === 'state'}
					<StatusBadge
						label={order.state}
						tone={order.state === 'Address missing' ? 'warning' : 'neutral'}
					/>
				{:else}
					{column.id === 'customer' ? order.customer : order.total}
				{/if}
			{/snippet}
		</Table>
	</Card>
{/snippet}

{#snippet byDay()}
	<Table
		caption="Orders and revenue on each of the last 7 days"
		rows={days}
		columns={dayColumns}
		rowKey={(day) => day.name}
	>
		{#snippet cell(day, column)}
			{column.id === 'name' ? day.name : column.id === 'orders' ? day.orders : day.revenue}
		{/snippet}
	</Table>
	{#if extra}<p data-late>A late order added ${extra}.</p>{/if}
{/snippet}
{#snippet channels()}
	<p>902 came from the web shop, 311 from subscriptions and 71 from cafés.</p>
{/snippet}
{#snippet roastNotes()}
	<p>Harbor Blend has led for three weeks. Night Ferry passed Orchard on Thursday.</p>
	<p>Decaf Lantern has 40 bags left, about two days at this week’s pace.</p>
{/snippet}
{#snippet heldOrder()}
	<div class="held">
		<p>Corner Street Café ordered 27 bags for $486. The street number is missing.</p>
		<Button onclick={() => (addressed = true)}>Mark for a call</Button>
		<p role="status">{addressed ? 'Marked in this demo. Nothing was sent.' : ''}</p>
	</div>
{/snippet}

<Dashboard {tiles} {height} bind:openTile {onOpenTileChange}>
	{#snippet header()}
		<header>
			<div>
				<p class="eyebrow">Synthetic roaster</p>
				<h1>This week</h1>
				<p class="headline">Revenue is up. One order needs an address.</p>
			</div>
			<div class="side">
				<p class="updated">Updated 9:40 AM</p>
				{@render actions?.()}
			</div>
		</header>
	{/snippet}
</Dashboard>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. */
	header,
	.side {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--knead-space-2) var(--knead-space-4);
	}
	p,
	h1 {
		margin: 0;
	}
	.held {
		display: grid;
		justify-items: start;
		gap: var(--knead-space-3);
	}
	.eyebrow,
	.updated {
		color: var(--knead-text-secondary);
		font-size: var(--knead-type-meta-size);
	}
	h1 {
		font-size: var(--knead-type-number-l-size);
		font-weight: var(--knead-type-date-weight);
		line-height: var(--knead-type-date-leading);
	}
	.headline {
		font-size: var(--knead-type-headline-size);
		line-height: var(--knead-type-headline-leading);
	}
</style>
