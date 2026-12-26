<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		ThemeProvider,
		Chip as RootChip,
		RadioGroup as RootRadio,
		SegmentedControl as RootSegmented
	} from '@kneadui/core';
	import { Chip } from '@kneadui/core/chip';
	import { RadioGroup, type RadioOption } from '@kneadui/core/radio-group';
	import { SegmentedControl, type SegmentedOption } from '@kneadui/core/segmented-control';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const mode = untrack(() => (url.searchParams.get('mode') === 'dark' ? 'dark' : 'light'));
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let chip = $state(false);
	let accept = $state(false);
	let chipCalls = $state<boolean[]>([]);
	let removals = $state(0);
	let blockedCalls = $state(0);
	let segment = $state<string | undefined>();
	let choice = $state<string | undefined>();
	let disabled = $state(false);
	let segmentCalls = $state<string[]>([]);
	let choiceCalls = $state<string[]>([]);
	let submitted = $state('');
	const segments: SegmentedOption[] = [
		{ value: 'day', label: 'Day', ariaLabel: 'Show one day' },
		{ value: 'week', label: 'Week', disabled: true },
		{ value: 'month', label: 'Month' },
		{ value: '', label: 'Empty identifier' }
	];
	const choices: RadioOption[] = [
		{ value: '1', label: '1 · Needs another pass', short: 'Retry', number: 1 },
		{ value: '2', label: '2 · Unavailable', number: 2, disabled: true },
		{ value: '3', label: '3 · Looks good', short: 'Good', number: 3 }
	];
</script>

<svelte:head><title>Choices — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<h1>Selection controls</h1>
	<p data-testid="exports">
		Same exports: {Chip === RootChip &&
			RadioGroup === RootRadio &&
			SegmentedControl === RootSegmented}
	</p>
	<ThemeProvider {mode} motion="none">
		<section aria-label="Chip examples">
			<Chip
				label="Include backups"
				selected={chip}
				onselect={(next) => {
					chipCalls.push(next);
					if (accept) chip = next;
				}}
				onremove={() => removals++}
			/>
			<Chip label="Static tag" />
			<Chip
				label="Disabled tag"
				selected
				disabled
				onselect={() => blockedCalls++}
				onremove={() => blockedCalls++}
			/>
			<button type="button" onclick={() => (accept = true)}>Accept future intents</button>
			<p data-testid="chip-calls">{chipCalls.join(',')}</p>
			<p data-testid="removals">{removals}</p>
			<p data-testid="blocked">{blockedCalls}</p>
		</section>
		<form
			data-testid="choice-form"
			onsubmit={(event) => {
				event.preventDefault();
				submitted = JSON.stringify([...new FormData(event.currentTarget)]);
			}}
		>
			<SegmentedControl
				label="Time range"
				options={segments}
				bind:value={segment}
				{disabled}
				name="range"
				onchange={(next) => segmentCalls.push(next)}
			/>
			<RadioGroup
				label="Review outcome"
				options={choices}
				bind:value={choice}
				{disabled}
				name="outcome"
				onchange={(next) => choiceCalls.push(next)}
			/>
			<p data-testid="segment-calls">{segmentCalls.join('|')}</p>
			<p data-testid="choice-calls">{choiceCalls.join('|')}</p>
			<button type="submit">Inspect form</button>
			<button
				type="button"
				onclick={() => {
					segment = 'week';
					choice = 'missing';
				}}>External invalid values</button
			>
			<button
				type="button"
				onclick={() => {
					segment = undefined;
					choice = undefined;
				}}>Clear selections</button
			>
			<button type="button" onclick={() => (disabled = !disabled)}>Toggle groups disabled</button>
			<p data-testid="form-data">{submitted}</p>
		</form>
		<section aria-label="Local radio choices">
			<RadioGroup
				label="Local choice"
				options={[
					{ value: 'a', label: 'Local A', disabled: false },
					{ value: 'b', label: 'Local B', disabled: false }
				]}
			/>
		</section>
		<form data-testid="shared-name-form" onsubmit={(event) => event.preventDefault()}>
			<SegmentedControl
				label="First shared group"
				name="shared"
				options={[
					{ value: 'a', label: 'Shared A' },
					{ value: 'b', label: 'Shared B' }
				]}
			/>
			<SegmentedControl
				label="Second shared group"
				name="shared"
				options={[
					{ value: 'c', label: 'Shared C' },
					{ value: 'd', label: 'Shared D' }
				]}
			/>
			<button type="reset">Reset shared choices</button>
		</form>
	</ThemeProvider>
</main>

<style>
	main {
		max-inline-size: 42rem;
		margin: 1rem auto;
		padding: 1rem;
		font-family: system-ui;
	}
	section,
	form {
		display: grid;
		gap: var(--knead-space-3);
		padding: var(--knead-space-3);
		min-inline-size: 0;
		color: var(--knead-text);
		background: var(--knead-surface-desk);
	}
	form {
		margin-block-start: var(--knead-space-4);
	}
	p {
		overflow-wrap: anywhere;
	}
</style>
