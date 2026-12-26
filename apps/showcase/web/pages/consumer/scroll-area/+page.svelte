<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		ScrollArea as RootScrollArea,
		ThemeProvider,
		type MotionPreference
	} from '@kneadui/core';
	import { ScrollArea } from '@kneadui/core/scroll-area';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const dir = params.get('dir') === 'rtl' ? 'rtl' : 'ltr';
	const focusProbe = params.get('focusProbe') === '1';
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(asked) ? createHostStub(asked) : undefined;
	if (stub) setKneadHost(stub.port);
	const mode =
		params.get('mode') === 'dark'
			? 'dark'
			: params.get('mode') === 'light'
				? 'light'
				: stub
					? 'host'
					: 'light';
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	const motion = motions.find((value) => value === params.get('motion')) ?? 'system';
	const rows = Array.from({ length: 30 }, (_, index) => index + 1);
	let ready = $state(false);
	let viewportRef = $state<HTMLDivElement | null>(null);
	let short = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>ScrollArea — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>ScrollArea</h1>
	<p data-testid="same-area">Same ScrollArea: {ScrollArea === RootScrollArea}</p>
	<p data-testid="viewport-ref">Viewport ref: {viewportRef?.dataset.part ?? 'none'}</p>
	<ThemeProvider {mode} {motion}>
		<div class="examples">
			<button onclick={() => (short = !short)}>Toggle long content</button>
			<ScrollArea {dir} label="Review history" maxHeight="12rem" bind:viewportRef>
				{#if focusProbe}<div class="focus-probe"><button>Wide focus probe</button></div>{/if}
				<ul>
					{#each short ? rows.slice(0, 1) : rows as row (row)}<li>Review entry {row}</li>{/each}
				</ul>
			</ScrollArea>
			<ScrollArea {dir} label="Reference strip" orientation="horizontal">
				<div class="strip">
					{#each rows.slice(0, 8) as row (row)}<span>Reference {row}</span>{/each}
				</div>
			</ScrollArea>
			<ScrollArea {dir} label="Data preview" orientation="both" maxHeight="10rem">
				<table>
					<caption>Example records</caption>
					<thead><tr><th scope="col">Record</th><th scope="col">Detail</th></tr></thead>
					<tbody
						>{#each rows as row (row)}<tr><td>{row}</td><td>Reference detail {row}</td></tr
							>{/each}</tbody
					>
				</table>
			</ScrollArea>
			<ScrollArea {dir} label="Short content" maxHeight="8rem"><p>All content fits.</p></ScrollArea>
			<ScrollArea {dir} label="Exactly fitting content" orientation="both" maxHeight="100px"
				><div style="height:100px">Fits exactly.</div></ScrollArea
			><button>After the regions</button>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	.focus-probe {
		display: flex;
		width: 1500px;
		box-sizing: border-box;
		padding: 20px;
		justify-content: flex-end;
	}
	main {
		max-width: 44rem;
		margin: 1rem auto;
		padding: 1rem;
		min-block-size: calc(100vh + 240px);
		font-family: system-ui;
	}
	.examples {
		display: grid;
		gap: var(--knead-space-3);
		padding: var(--knead-space-3);
		max-inline-size: 32rem;
		min-inline-size: 0;
		background: var(--knead-surface-resting);
		color: var(--knead-text);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	li,
	.strip span,
	td,
	th {
		padding: var(--knead-space-2);
		border-block-end: 1px solid var(--knead-border);
	}
	.strip {
		display: flex;
		inline-size: max-content;
	}
	.strip span {
		inline-size: 12rem;
	}
	table {
		inline-size: 48rem;
		border-spacing: 0;
		text-align: start;
	}
	th {
		position: sticky;
		z-index: 1;
		top: 0;
		background: var(--knead-surface-resting);
		text-align: start;
	}
</style>
