<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Card } from '@kneadui/core/card';
	import { SegmentedControl } from '@kneadui/core/segmented-control';
	import { ThemeProvider, type ColorMode } from '@kneadui/core';

	let mode = $state<ColorMode>('light');
	const modes = [
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];
</script>

<SegmentedControl
	label="Colours"
	options={modes}
	value={mode}
	onchange={(next) => (mode = next as ColorMode)}
/>
<ThemeProvider {mode} density="comfortable" motion="system">
	<Card title="Order 1042" headingLevel={3} meta="Packed this morning">
		<p>Two prints and a frame.</p>
		{#snippet actions()}<Button size="sm">Print label</Button>{/snippet}
	</Card>
</ThemeProvider>
