<script lang="ts">
	import { RadioGroup, type RadioOption } from '@kneadui/core';
	import State from './State.svelte';
	let { preview = false }: { preview?: boolean } = $props();
	const options: RadioOption[] = [
		{ value: 'draft', label: 'Draft' },
		{ value: 'ready', label: 'Ready' }
	];
	let answer = $state('ready');
	const numbered: RadioOption[] = [
		{ value: '1', label: '1 · Needs work', short: 'Retry', number: 1 },
		{ value: '2', label: '2 · Looks good', short: 'Good', number: 2 }
	];
</script>

{#if preview}
	<RadioGroup label="Status" {options} value="ready" orientation="horizontal" />
{:else}
	<State name="vertical" wide><RadioGroup label="Status" {options} value="ready" /></State>
	<State name="numbered" wide
		><RadioGroup label="Review rating" options={numbered} orientation="horizontal" /></State
	>
	<!-- Manual: the arrows only move, and Space or Enter chooses. -->
	<State name="boxes" wide
		><RadioGroup
			label="Answer"
			hideIndicator
			activation="manual"
			orientation="horizontal"
			{options}
			bind:value={answer}
		/></State
	>
	<State name="stacked scale" wide
		><RadioGroup
			label="Likeness"
			hideLabel
			hideIndicator
			layout="stacked"
			activation="manual"
			orientation="horizontal"
			options={numbered}
			value="2"
		/></State
	>
	<State name="disabled" wide><RadioGroup label="Status" {options} value="ready" disabled /></State>
{/if}
