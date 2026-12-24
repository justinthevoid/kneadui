<script lang="ts">
	import { Select, type Outcome } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	const options = [
		{ value: 'day', label: 'Day' },
		{ value: 'week', label: 'Week' },
		{ value: 'month', label: 'Month' },
		{ value: 'archived', label: 'Archived', disabled: true }
	];
	let outcome = $state<Outcome<string>>({ status: 'confirmed', value: 'day' });
</script>

{#if preview}
	<Select
		label="Range"
		{options}
		outcome={{ status: 'confirmed', value: 'week' }}
		onchange={() => {}}
	/>
{:else}
	<State name="confirmed" wide
		><Select
			label="Range"
			{options}
			{outcome}
			onchange={(value) => (outcome = { status: 'confirmed', value })}
		/></State
	>

	<State name="pending" wide
		><Select
			label="Range"
			{options}
			outcome={{ status: 'pending', previous: 'day', proposed: 'week' }}
			onchange={() => {}}
		/></State
	>
	<State name="failed" wide
		><Select
			label="Range"
			{options}
			outcome={{ status: 'failed', previous: 'day', reason: 'Could not save' }}
			onchange={() => {}}
		/></State
	>

	<State name="disabled" wide
		><Select
			label="Range"
			{options}
			outcome={{ status: 'confirmed', value: 'day' }}
			disabled
		/></State
	>
{/if}
