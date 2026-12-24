<script lang="ts">
	// Test fixture, not linked from /consumer: structure.css with no theme, so ThemeProvider's
	// development warning fires.
	import { onMount } from 'svelte';
	import { Button, ThemeProvider } from '@kneadui/core';
	import '@kneadui/core/structure.css';

	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>No theme — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<h1>Structure without a theme.</h1>
	<ThemeProvider>
		<Button variant="primary">Unthemed action</Button>
	</ThemeProvider>
</main>
