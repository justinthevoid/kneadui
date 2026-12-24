<script lang="ts">
	import { Card } from '@kneadui/core/card';
	import { Table, type TableColumn } from '@kneadui/core/table';
	import { Dashboard, type DashboardProps, type DashboardTile } from '@kneadui/core/templates';
	import { TrendCard } from '@kneadui/core/trend-card';

	// A whole screen takes the default height. Inside a longer page, pass "content".
	let { height }: { height?: DashboardProps['height'] } = $props();

	// Replace these with your adapter's data.
	const sales = {
		revenue: { value: 48210, change: 'Up $3,140', points: [6120, 6350, 7010, 6890, 7440, 7920] },
		orders: { value: 1284, change: 'Up 96', points: [161, 168, 180, 190, 204, 209] },
		refunds: { value: 12, change: 'Down 5', points: [4, 2, 1, 2, 1, 0] },
		subscribers: { value: 3906, change: 'Up 41', points: [3865, 3870, 3882, 3890, 3899, 3906] }
	};
	const roasts = [
		{ name: 'Harbor Blend', bags: '412', revenue: '$7,416' },
		{ name: 'Night Ferry', bags: '355', revenue: '$6,745' },
		{ name: 'Orchard', bags: '298', revenue: '$6,258' }
	];
	const columns: TableColumn[] = [
		{ id: 'name', label: 'Roast', rowHeader: true },
		{ id: 'bags', label: 'Bags', align: 'end' },
		{ id: 'revenue', label: 'Revenue', align: 'end' }
	];
	const dollars = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const;

	const tiles: DashboardTile[] = [
		{
			id: 'revenue',
			content: revenue,
			detail: { label: 'Where revenue came from', content: revenueSources }
		},
		{ id: 'orders', content: orders },
		{ id: 'refunds', content: refunds },
		{ id: 'subscribers', content: subscribers },
		{ id: 'roasts', span: 'full', content: bestSellers }
	];
</script>

{#snippet number(label: string, key: keyof typeof sales, format?: Intl.NumberFormatOptions)}
	<TrendCard
		layout="tile"
		{label}
		outcome={{ status: 'confirmed', value: sales[key].value }}
		{format}
		change={sales[key].change}
		points={sales[key].points}
		pointsLabel="This week"
	/>
{/snippet}
{#snippet revenue()}{@render number('Revenue', 'revenue', dollars)}{/snippet}
{#snippet orders()}{@render number('Orders', 'orders')}{/snippet}
{#snippet refunds()}{@render number('Refunds', 'refunds')}{/snippet}
{#snippet subscribers()}{@render number('Subscribers', 'subscribers')}{/snippet}

{#snippet revenueSources()}
	<p>The web shop brought in $31,480 and wholesale $16,730.</p>
{/snippet}

{#snippet bestSellers()}
	<Card title="Best sellers" elevation="resting" tint="none">
		<Table caption="Bags sold this week" rows={roasts} {columns} rowKey={(roast) => roast.name}>
			{#snippet cell(roast, column)}{roast[column.id as keyof typeof roast]}{/snippet}
		</Table>
	</Card>
{/snippet}

<Dashboard {tiles} {height}>
	{#snippet header()}<h2>This week</h2>{/snippet}
</Dashboard>
