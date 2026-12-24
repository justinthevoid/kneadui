<script lang="ts">
	import { onMount } from 'svelte';
	import { ThemeProvider, Toolbar as RootToolbar } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';
	import { Toolbar } from '@kneadui/core/toolbar';
	import { Tooltip } from '@kneadui/core/tooltip';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const direction = $derived(url.searchParams.get('dir') === 'rtl' ? 'rtl' : 'ltr');
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let lastAction = $state('None');
	let actions = $state([
		{ id: 'fit', label: 'Fit preview', disabled: false },
		{ id: 'reset', label: 'Reset preview', disabled: true },
		{ id: 'compare', label: 'Compare versions', disabled: false },
		{ id: 'export', label: 'Export original full-resolution reference', disabled: false }
	]);

	function activate(id: string) {
		lastAction = id;
		if (id === 'fit') {
			actions = actions.map((item) => (item.id === 'reset' ? { ...item, disabled: false } : item));
		}
	}
</script>

<svelte:head><title>Toolbar — Knead UI</title></svelte:head>

<ThemeProvider motion="none">
	<main dir={direction} data-ready={ready}>
		<h1>Preview actions</h1>
		<p data-testid="exports">Same export: {Toolbar === RootToolbar}</p>
		<Button label="Before actions" />
		<Toolbar label="Preview commands" {actions}>
			{#snippet action(item)}
				{#if item.id === 'reset'}
					<Tooltip
						label={item.label}
						text={item.disabled
							? 'Fit the preview before resetting.'
							: 'Restore the preview scale.'}
						disabled={item.disabled}
						iconOnly
						onclick={() => activate(item.id)}
					>
						{#snippet trigger()}<RotateCcw aria-hidden="true" size={18} />{/snippet}
					</Tooltip>
				{:else}
					<Button label={item.label} disabled={item.disabled} onclick={() => activate(item.id)} />
				{/if}
			{/snippet}
		</Toolbar>
		<Button label="After actions" />
		<p>Last action: <output>{lastAction}</output></p>
	</main>
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	main {
		display: grid;
		justify-items: start;
		gap: var(--knead-space-3, 0.75rem);
		max-inline-size: 46rem;
		padding: var(--knead-space-2, 0.5rem);
	}
</style>
