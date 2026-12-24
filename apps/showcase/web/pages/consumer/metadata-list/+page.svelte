<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { MetadataList as RootMetadataList, ThemeProvider } from '@kneadui/core';
	import { MetadataList, type MetadataListRow } from '@kneadui/core/metadata-list';
	import { modelFacts, observationFacts, proofFacts } from '../../../demo/metadata-facts';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const mode = untrack(() => (url.searchParams.get('mode') === 'dark' ? 'dark' : 'light'));
	let ready = $state(false);
	let reverse = $state(false);
	let request = $state.raw<MetadataListRow>();
	const adverse = [
		{
			id: 'adverse',
			label: 'LongInspectorLabel'.repeat(16),
			value: '<img src="/unexpected-metadata-image">' + 'longValue'.repeat(36)
		}
	];

	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>MetadataList — Knead UI</title></svelte:head>
<main data-ready={ready} data-same-export={RootMetadataList === MetadataList}>
	<ThemeProvider {mode} motion="none" desk>
		<h1>MetadataList</h1>
		<section aria-label="ModelInfo">
			<h2>ModelInfo</h2>
			<MetadataList rows={modelFacts} />
		</section>
		<section aria-label="Scribe observation">
			<h2>Scribe observation</h2>
			<MetadataList rows={observationFacts}>
				{#snippet detail(row)}
					{#if row.id === 'subject'}<small>Original observation</small>{/if}
				{/snippet}
			</MetadataList>
		</section>
		<section aria-label="Proof readouts">
			<h2>Proof readouts</h2>
			<MetadataList
				rows={reverse ? [...proofFacts].reverse() : proofFacts}
				oncopy={(row) => (request = row)}
			/>
			<p role="status">
				{#if request}Clipboard unavailable. Select the value to copy it.{/if}
			</p>
			{#if request}<p data-testid="intent-payload">{JSON.stringify(request)}</p>{/if}
			<button type="button" onclick={() => (reverse = !reverse)}>Reverse facts</button>
		</section>
		<section aria-label="Long facts">
			<h2>Long facts</h2>
			<MetadataList rows={adverse} />
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 40rem;
			margin-inline: auto;
			padding: var(--knead-space-3, 0.75rem);
		}
		[data-testid='intent-payload'] {
			overflow-wrap: anywhere;
		}
	}
</style>
