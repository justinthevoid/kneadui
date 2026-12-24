<script lang="ts">
	import { SegmentedControl } from '@kneadui/core/segmented-control';

	const ranges = [
		{ value: 'day', label: 'Day' },
		{ value: 'week', label: 'Week' },
		{ value: 'year', label: 'Year', disabled: true }
	];
	let range = $state('day');
</script>

<SegmentedControl label="Range" options={ranges} bind:value={range} />
<span>Showing one {range}</span>
