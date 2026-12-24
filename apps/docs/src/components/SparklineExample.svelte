<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Sparkline } from '@kneadui/core/sparkline';

	let points = $state.raw([31, 38, 36, 44, 47, 52, 64]);
</script>

<Sparkline {points} label={`Prints sold on the last ${points.length} days`} />
<Button size="sm" onclick={() => (points = [...points, points[points.length - 1] - 9])}>
	Add a day
</Button>
