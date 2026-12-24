<script lang="ts">
	import { TrendCard } from '@kneadui/core';
	import { week } from '../fixtures.ts';
	import State from './State.svelte';
	import Wide from './Wide.svelte';

	let { preview = false }: { preview?: boolean } = $props();
</script>

{#if preview}
	<Wide>
		<TrendCard label="Prints sold" value="1,284" change="Up 12 from last week" points={week} />
	</Wide>
{:else}
	<State name="row" wide>
		<TrendCard
			label="Prints sold"
			value="1,284"
			change="Up 12 from last week"
			points={week}
			pointsLabel="Last 7 days"
		/>
	</State>
	<State name="tile" wide>
		<TrendCard
			label="Average rating"
			value="4.7 of 5"
			change="Up 0.1 from last month"
			extra="18 new ratings"
			points={week}
			pointsLabel="Last 7 days"
			layout="tile"
		/>
	</State>
	<State name="stale" wide>
		<TrendCard
			label="Visitors"
			value="3,410"
			extra="Last updated 7:30 AM"
			points={week}
			pointsLabel="Last 7 days"
			stale
		/>
	</State>
	<State name="empty" wide><TrendCard label="Refunds" empty="No refunds yet." /></State>
	<State name="confirmed" wide>
		<TrendCard label="Prints sold" outcome={{ status: 'confirmed', value: 1284 }} points={week} />
	</State>
	<State name="pending" wide>
		<TrendCard
			label="Prints sold"
			outcome={{ status: 'pending', previous: 1284, proposed: 1296 }}
			points={week}
			layout="tile"
		/>
	</State>
	<State name="failed" wide>
		<TrendCard
			label="Prints sold"
			outcome={{ status: 'failed', previous: 1284, reason: 'Feed unavailable' }}
			points={week}
			stale
		/>
	</State>
{/if}
