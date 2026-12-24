<script lang="ts">
	import { SegmentedControl, type SegmentedOption } from '@kneadui/core';
	import State from './State.svelte';

	let { preview = false }: { preview?: boolean } = $props();

	const options: SegmentedOption[] = [
		{ value: 'day', label: 'Day' },
		{ value: 'week', label: 'Week' },
		{ value: 'month', label: 'Month' }
	];
	const someDisabled: SegmentedOption[] = [
		{ value: 'day', label: 'Day' },
		{ value: 'week', label: 'Week' },
		{ value: 'month', label: 'Month', disabled: true }
	];
</script>

{#if preview}
	<SegmentedControl label="Range" {options} value="week" />
{:else}
	<State name="medium"><SegmentedControl label="Range" {options} value="week" /></State>
	<State name="small">
		<SegmentedControl label="Small range" {options} value="day" size="sm" />
	</State>
	<State name="option disabled">
		<SegmentedControl label="Range, month off" options={someDisabled} value="week" />
	</State>
	<State name="disabled">
		<SegmentedControl label="Range, disabled" {options} value="week" disabled />
	</State>
{/if}
