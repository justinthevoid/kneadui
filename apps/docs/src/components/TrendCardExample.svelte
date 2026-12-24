<script lang="ts">
	import { SegmentedControl } from '@kneadui/core/segmented-control';
	import { TrendCard } from '@kneadui/core/trend-card';

	const weeks: Record<string, { value: number; change: string; points: number[] }> = {
		this: { value: 312, change: 'Up 24 from last week', points: [31, 38, 36, 44, 47, 52, 64] },
		last: {
			value: 288,
			change: 'Down 6 from the week before',
			points: [44, 41, 39, 43, 40, 42, 39]
		}
	};
	const options = [
		{ value: 'this', label: 'This week' },
		{ value: 'last', label: 'Last week' }
	];
	let week = $state('this');
	const shown = $derived(weeks[week]);
</script>

<SegmentedControl label="Week" {options} bind:value={week} />
<TrendCard
	layout="tile"
	label="Prints sold"
	outcome={{ status: 'confirmed', value: shown.value }}
	change={shown.change}
	points={shown.points}
	pointsLabel="Each day of the week"
/>
