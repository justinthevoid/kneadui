<script lang="ts">
	import { SegmentedControl } from '@kneadui/core/segmented-control';
	import { Widget, type WidgetSize } from '@kneadui/core/widget-board';

	const sizes = [
		{ value: 'S', label: 'Small' },
		{ value: 'M', label: 'Medium' },
		{ value: 'L', label: 'Large' }
	];
	let size = $state<WidgetSize>('S');
</script>

<!-- A board picks the size. This control stands in for it. -->
<SegmentedControl
	label="Size"
	options={sizes}
	value={size}
	onchange={(next) => (size = next as WidgetSize)}
/>
<Widget {size}>
	{#snippet small()}52°{/snippet}
	{#snippet medium()}52°, rain from 1 PM{/snippet}
	{#snippet large()}52°, rain from 1 PM, dry again by the evening{/snippet}
</Widget>
