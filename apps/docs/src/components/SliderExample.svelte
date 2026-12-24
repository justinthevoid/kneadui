<script lang="ts">
	import { Slider } from '@kneadui/core/slider';

	let saved = $state(40);
	let preview = $state<number>();
</script>

<Slider
	label="Brightness"
	value={saved}
	step={5}
	formatValue={(value) => `${value}%`}
	onpreview={(value) => (preview = value)}
	oncancel={() => (preview = undefined)}
	oncommit={(value) => {
		saved = value;
		preview = undefined;
	}}
/>
<span>{preview === undefined ? `Saved at ${saved}%` : `Trying ${preview}%`}</span>
