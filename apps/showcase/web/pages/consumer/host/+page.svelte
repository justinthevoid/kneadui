<script lang="ts">
	// The host port against each stub host: `?host=<stub name>` sets that stub's port for
	// the probe; `?host=none` sets nothing, so the probe reads core's plain-web default. Only the
	// built packages are imported, so the page and the stubs share one context key.
	import { onMount, untrack } from 'svelte';
	import { ThemeProvider } from '@kneadui/core';
	import { setKneadHost, useKneadHost } from '@kneadui/core/host';
	import {
		createHostStub,
		kneadHostStubNames,
		type KneadHostStub,
		type KneadHostStubName
	} from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import HostProbe from './HostProbe.svelte';

	let { url }: { url: URL } = $props();

	// The query is read once, as the page renders: every link here is a full page load.
	const asked = untrack(() => url.searchParams.get('host')) ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);

	const stub: KneadHostStub | undefined = known(asked) ? createHostStub(asked) : undefined;
	if (stub) setKneadHost(stub.port);
	const port = useKneadHost();

	let ready = $state(false);
	onMount(() => {
		// Tests drive the stub from the page.
		Object.assign(window, { kneadHostStub: stub });
		ready = true;
		return () => {
			stub?.close();
			Reflect.deleteProperty(window, 'kneadHostStub');
		};
	});
</script>

<svelte:head><title>Host port — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Back to the package proof</a>
	<h1>Host port</h1>
	<p>Host: <strong data-field="host">{stub ? stub.name : 'none (plain-web default)'}</strong>.</p>
	<nav aria-label="Stub hosts">
		<ul class="hosts">
			{#each [...kneadHostStubNames, 'none'] as name (name)}
				<li><a href="?host={name}">{name}</a></li>
			{/each}
		</ul>
	</nav>
	{#if ready}
		<ThemeProvider mode="host" hostColorMode={port.theme}>
			<div class="frame">
				<HostProbe />
			</div>
		</ThemeProvider>
	{/if}
</main>

<style>
	/* A scrollbar appearing doesn't resize the window, so keep its gutter: the measured width holds. */
	:global(html) {
		scrollbar-gutter: stable;
	}

	main {
		padding: 1rem;
	}

	.hosts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		padding: 0;
		list-style: none;
	}

	.frame {
		padding: 1rem;
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
	}
</style>
