<script lang="ts">
	// The Telegram adapter, running for real over a stub of Telegram that this page
	// installs first: `?version=` sets the client's Bot API version and `?cloud=` how CloudStorage
	// answers. `?stub=none` installs nothing, so the adapter meets whatever the browser test put
	// around the page, or no Telegram at all. CloudStorage lives in sessionStorage: it outlasts a reload.
	// `?show=home` runs a whole home on the adapter in place of the probe.
	import { onMount, untrack } from 'svelte';
	import { ThemeProvider } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { connectTelegramHost } from '@kneadui/host/telegram';
	import { createTelegramStub, type TelegramStubOptions } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import StudioHome from '../../../demo/StudioHome.svelte';
	import HostProbe from '../host/HostProbe.svelte';

	let { url }: { url: URL } = $props();

	// The query is read once, as the page renders.
	const query = untrack(() => url.searchParams);
	const inBrowser = typeof window !== 'undefined';
	const stub =
		inBrowser && query.get('stub') !== 'none'
			? createTelegramStub({
					version: query.get('version') ?? undefined,
					cloud: (query.get('cloud') as TelegramStubOptions['cloud']) ?? undefined,
					storage: sessionStorage
				})
			: undefined;
	const uninstall = stub?.install();
	const connection = connectTelegramHost();
	setKneadHost(connection.port);
	const { port } = connection;

	let ready = $state(false);
	let shown = $state(true);
	let home = $state<StudioHome>();
	onMount(() => {
		// Tests drive the stub and read the connection from the page.
		Object.assign(window, {
			telegram: {
				stub,
				connection,
				again: connectTelegramHost,
				edit: (on: boolean) => home?.edit(on),
				/** Takes the home off the page, or puts a new one there. */
				show: (on: boolean) => (shown = on)
			}
		});
		ready = true;
		return () => {
			connection.close();
			uninstall?.();
			Reflect.deleteProperty(window, 'telegram');
		};
	});
</script>

<svelte:head><title>Telegram Mini App — Knead UI</title></svelte:head>

<main
	data-ready={ready}
	style:padding-top="calc(1rem + {connection.insets.top}px)"
	style:padding-inline="calc(1rem + {connection.insets.left}px) calc(1rem + {connection.insets
		.right}px)"
>
	<a href="/consumer">← Back to the package proof</a>
	<h1>Telegram Mini App</h1>
	{#if ready}
		<p>
			Client: <strong data-field="client"
				>{connection.hostInfo
					? `${connection.hostInfo.platform} ${connection.hostInfo.version}`
					: 'not in Telegram'}</strong
			>.
		</p>
		<ThemeProvider mode="host" hostColorMode={port.theme}>
			<div class="frame">
				{#if query.get('show') !== 'home'}
					<HostProbe />
				{:else if shown}
					<StudioHome bind:this={home} />
				{/if}
			</div>
		</ThemeProvider>
	{/if}
</main>

<style>
	:global(html) {
		scrollbar-gutter: stable;
	}

	.frame {
		padding: 1rem;
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
	}
</style>
