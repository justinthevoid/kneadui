<script lang="ts">
	import { Button, Icon, Toolbar, Tooltip } from '@kneadui/core';
	import ZoomIn from '@lucide/svelte/icons/zoom-in';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();
	const inspection = [
		{ id: 'fit', label: 'Fit' },
		{ id: 'actual', label: '100%' },
		{ id: 'zoom', label: 'Zoom in', hint: 'Magnify the preview.' }
	];
	const tools = [
		{ id: 'brush', label: 'Brush' },
		{ id: 'erase', label: 'Erase' }
	];
	let selected = $state('brush');
</script>

{#snippet inspectionGroup()}
	<Toolbar label="Preview inspection" actions={inspection}>
		{#snippet action(item)}
			{#if item.hint}
				<Tooltip label={item.label} text={item.hint} iconOnly>
					{#snippet trigger()}<Icon icon={ZoomIn} size={18} />{/snippet}
				</Tooltip>
			{:else}
				<Button label={item.label} />
			{/if}
		{/snippet}
	</Toolbar>
{/snippet}

{#if preview}
	{@render inspectionGroup()}
{:else}
	<State name="inspection actions" wide>{@render inspectionGroup()}</State>
	<State name="mask tools" wide>
		<Toolbar label="Mask tools" actions={tools}>
			{#snippet action(item)}
				<Button
					label={item.label}
					aria-pressed={selected === item.id}
					variant={selected === item.id ? 'primary' : 'secondary'}
					onclick={() => (selected = item.id)}
				/>
			{/snippet}
		</Toolbar>
	</State>
{/if}
