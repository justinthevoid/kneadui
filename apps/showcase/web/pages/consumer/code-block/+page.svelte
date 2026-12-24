<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { CodeBlock as RootCodeBlock, ThemeProvider } from '@kneadui/core';
	import { CodeBlock } from '@kneadui/core/code-block';
	import { originalObservation, writerPacket } from '../../../demo/code-text';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const mode = untrack(() => (url.searchParams.get('mode') === 'dark' ? 'dark' : 'light'));
	let ready = $state(false);
	let text = $state(writerPacket);
	let requested = $state<string>();
	let requestCount = $state(0);
	onMount(() => {
		ready = true;
	});
</script>

<svelte:head><title>CodeBlock — Knead UI</title></svelte:head>
<main data-ready={ready} data-same-export={RootCodeBlock === CodeBlock}>
	<ThemeProvider {mode} motion="none" desk>
		<h1>CodeBlock</h1>
		<section aria-label="Writer example">
			<h2>Writer packet</h2>
			<CodeBlock
				label="Writer packet"
				{text}
				maxHeight="9rem"
				oncopy={(value) => {
					requestCount += 1;
					requested = value;
				}}
			/>
			<p role="status">
				{#if requested !== undefined}Clipboard unavailable. Use Select text to copy manually.{/if}
			</p>
			{#if requested !== undefined}
				<p data-testid="intent-payload" data-count={requestCount}>{JSON.stringify(requested)}</p>
			{/if}
			<button type="button" onclick={() => (text = '')}>Clear writer fixture</button>
		</section>
		<section aria-label="Observation example">
			<h2>Original observation</h2>
			<CodeBlock label="Original observation" text={originalObservation} />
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
