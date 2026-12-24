<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Toolbar } from '@kneadui/core/toolbar';

	const steps = [
		{ id: 'out', label: 'Zoom out', by: -25 },
		{ id: 'in', label: 'Zoom in', by: 25 },
		{ id: 'fit', label: 'Fit', by: 0 }
	];
	let zoom = $state(100);
</script>

<Toolbar label="Preview" actions={steps}>
	{#snippet action(step)}
		<Button
			size="sm"
			disabled={step.id === 'out' && zoom <= 25}
			onclick={() => (zoom = step.by ? zoom + step.by : 100)}>{step.label}</Button
		>
	{/snippet}
</Toolbar>
<output>{zoom}%</output>
