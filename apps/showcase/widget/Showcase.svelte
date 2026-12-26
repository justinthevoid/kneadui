<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Tabs, ThemeProvider, type TabItem } from '@kneadui/core';
	import { setKneadHost, type KneadHostSize } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';
	import DashboardView from './DashboardView.svelte';
	import ReviewDeskView from './ReviewDeskView.svelte';
	import Gallery from './Gallery.svelte';
	import HomeView from './HomeView.svelte';
	import HostView from './HostView.svelte';
	import LookView from './LookView.svelte';

	let { connection }: { connection: McpAppsConnection } = $props();

	// The port is the connection's for the frame's life; parts below read it through context.
	// svelte-ignore state_referenced_locally
	const port = setKneadHost(connection.port);

	const tabs: TabItem[] = [
		{ id: 'parts', label: 'Parts' },
		{ id: 'look', label: 'Look' },
		{ id: 'host', label: 'Host' }
	];

	let root: HTMLElement | undefined = $state();
	let measuredWidth = $state(0);
	let measuredHeight = $state(0);
	let tab = $state('parts');
	/** The dashboard template fills the frame, in the gallery's place. */
	let dashboard = $state(false);
	/** So does the review-desk template. */
	let reviewDesk = $state(false);
	/** And the home template. */
	let home = $state(false);
	let presses = $state(0);
	let pressed = false;
	let draftOutcome = $state('');

	// Where the host keeps view state (ChatGPT's widget state), the count survives a reload: it is
	// restored once connected, unless the user pressed first, and saved on every change. It lives
	// here, not in the Host tab, which is only mounted while it is selected.
	// svelte-ignore state_referenced_locally
	void connection.ready.then(() => {
		const saved = port.viewState?.presses;
		if (!pressed && port.can('viewState') && typeof saved === 'number') presses = saved;
	});

	function setPresses(count: number) {
		pressed = true;
		presses = count;
		if (port.can('viewState')) void port.saveViewState({ presses: count });
	}

	async function draft() {
		draftOutcome = '';
		const result = await port.sendMessage("Show me Knead's Card and Button.", { draft: true });
		draftOutcome = result.ok
			? 'The draft is in the message box.'
			: "The host didn't take the draft.";
	}

	function closeDashboard() {
		dashboard = false;
		// The gallery comes back on the Look tab, at the button that opened the dashboard.
		void tick().then(() =>
			root?.querySelector<HTMLElement>('[data-look-section="templates"] button')?.focus()
		);
	}

	function closeReviewDesk() {
		reviewDesk = false;
		void tick().then(() =>
			root?.querySelector<HTMLElement>('[data-open-review-desk] button')?.focus()
		);
	}

	function closeHome() {
		home = false;
		void tick().then(() => root?.querySelector<HTMLElement>('[data-open-home] button')?.focus());
	}

	// The frame's area below the content matches the widget: the page takes the provider's colour
	// scheme and the desk's colour (the provider paints the desk), again whenever the host's theme
	// or colours change.
	$effect(() => {
		void port.theme;
		void port.colors;
		const provider = root?.closest<HTMLElement>('[data-knead-theme]');
		if (!provider) return;
		const mode = provider.getAttribute('data-mode');
		const page = document.documentElement;
		if (mode === 'light' || mode === 'dark') page.style.colorScheme = mode;
		page.style.backgroundColor = getComputedStyle(provider).backgroundColor;
	});

	const exact = (size: KneadHostSize | undefined) =>
		size?.kind === 'exact' ? `${size.px}px` : undefined;
	const max = (size: KneadHostSize | undefined) =>
		size?.kind === 'max' ? `${size.px}px` : undefined;

	// The root fills the frame: the exact size, else as much as the cap and the viewport allow.
	let blockSize = $derived(
		exact(port.height) ?? (max(port.height) ? `min(${max(port.height)}, 100dvh)` : '100dvh')
	);

	// A host that sizes frames to their content gets the gallery's whole allowance: the frame
	// reports the host's own max height, once per change, so nothing loops on the content.
	let reportedMax: number | undefined;
	$effect(() => {
		const height = port.height;
		// Leaving the max (fullscreen, say) forgets it, so coming back to the same max reports again.
		if (height?.kind !== 'max') reportedMax = undefined;
		if (height?.kind !== 'max' || !port.can('reportSize') || height.px === reportedMax) return;
		reportedMax = height.px;
		port.reportSize({ height: height.px });
	});

	// Only a host that lists fullscreen, and lets the frame ask, gets the button.
	let offersFullscreen = $derived(
		port.displayMode !== 'fullscreen' &&
			port.can('requestDisplayMode') &&
			port.displayModes.includes('fullscreen')
	);
</script>

<!-- The provider fills the frame, so it is the desk: lit, grained, under every tab. -->
<ThemeProvider mode="host" hostColorMode={port.theme} desk>
	{#if dashboard}
		<DashboardView bind:ref={root} {blockSize} onback={closeDashboard} />
	{:else if reviewDesk}
		<ReviewDeskView bind:ref={root} {blockSize} onback={closeReviewDesk} />
	{:else if home}
		<HomeView bind:ref={root} {blockSize} onback={closeHome} />
	{:else}
		<main
			class="showcase"
			data-showcase-root
			bind:this={root}
			bind:clientWidth={measuredWidth}
			bind:clientHeight={measuredHeight}
			style:inline-size={exact(port.width) ?? '100%'}
			style:max-inline-size={max(port.width)}
			style:block-size={blockSize}
			style:--host-bottom-inset="{port.bottomInset}px"
		>
			<header class="masthead">
				<div class="title">
					<h1>Knead showcase</h1>
					<p>Knead's gallery: every part in the kit, and what the host reports</p>
				</div>
				{#if offersFullscreen}
					<Button size="sm" onclick={() => void port.requestDisplayMode('fullscreen')}>
						Open full screen
					</Button>
				{/if}
			</header>

			<Tabs label="Showcase" {tabs} bind:value={tab} class="showcase-tabs">
				{#snippet panel(item)}
					{#if item.id === 'parts'}
						<Gallery />
					{:else if item.id === 'look'}
						<LookView
							ondashboard={() => (dashboard = true)}
							onreviewdesk={() => (reviewDesk = true)}
							onhome={() => (home = true)}
						/>
					{:else}
						<HostView
							{connection}
							{presses}
							onpresses={setPresses}
							ondraft={draft}
							{draftOutcome}
							measured={{ width: measuredWidth, height: measuredHeight }}
						/>
					{/if}
				{/snippet}
			</Tabs>
		</main>
	{/if}
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	/* App styles stay unlayered, so they win over the parts' layers. Nothing at the page level
	   scrolls: only the board, an expanded panel's body or the Host tab do, inside the root. */
	:global(html, body) {
		block-size: 100%;
		margin: 0;
		overflow: hidden;
		background: var(--knead-surface-desk, Canvas);
	}

	.showcase {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: var(--knead-space-3, 0.75rem);
		overflow: hidden;
		padding: var(--knead-space-4, 1rem);
		/* The host covers this much at the bottom: content ends above it. */
		padding-block-end: calc(var(--knead-space-4, 1rem) + var(--host-bottom-inset, 0px));
		/* The desk shows through: the provider around the root paints it. */
		background: transparent;
		color: var(--knead-text, CanvasText);
	}

	.masthead {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--knead-space-2, 0.5rem) var(--knead-space-4, 1rem);
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--knead-space-3, 0.75rem);
		min-inline-size: 0;
	}

	h1 {
		margin: 0;
		font-size: 1.25rem;
	}

	.title p {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: 0.875rem;
	}

	/* The tabs fill what is left; the selected panel holds the board or the Host tab. */
	:global(.showcase-tabs) {
		flex: 1;
		grid-template-rows: auto minmax(0, 1fr);
		min-block-size: 0;
	}

	:global(.showcase-tabs > [role='tabpanel']) {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
	}
</style>
