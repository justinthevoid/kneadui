<script lang="ts">
	import { ThemeProvider } from '@kneadui/core';
	import { setKneadHost, type KneadHostSize } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';
	import HostReadout from '../widget/HostReadout.svelte';

	let { connection }: { connection: McpAppsConnection } = $props();
	// One immutable connection for the lifetime of this frame.
	// svelte-ignore state_referenced_locally
	const port = setKneadHost(connection.port);
	let measuredWidth = $state(0);
	let measuredHeight = $state(0);
	let lastHeight: number | undefined;
	const exact = (size: KneadHostSize | undefined) =>
		size?.kind === 'exact' ? `${size.px}px` : undefined;
	const max = (size: KneadHostSize | undefined) =>
		size?.kind === 'max' ? `${size.px}px` : undefined;

	// Content-sized inline frame. A reported height cap bounds the scrolling
	// region, not the snapshot. Do not derive a cap from the current iframe
	// height: that would prevent content growth from reaching the host.
	$effect(() => {
		if (!port.can('reportSize')) {
			lastHeight = undefined;
			return;
		}
		if (measuredHeight <= 0 || measuredHeight === lastHeight) return;
		lastHeight = measuredHeight;
		void port.reportSize({ height: measuredHeight });
	});
</script>

<ThemeProvider mode="host" hostColorMode={port.theme}>
	<main
		class="diagnostic"
		data-diagnostic-root
		bind:clientWidth={measuredWidth}
		bind:clientHeight={measuredHeight}
		style:inline-size={exact(port.width) ?? '100%'}
		style:max-inline-size={max(port.width)}
		style:block-size={exact(port.height)}
		style:max-block-size={max(port.height)}
		style:--host-bottom-inset="{port.bottomInset}px"
	>
		<p class="intro">
			Inline host diagnostic. The measurements describe this frame, not the sidebar or native
			composer. Capture is local until you explicitly copy or draft a report.
		</p>
		<HostReadout
			{connection}
			measured={{ width: measuredWidth, height: measuredHeight }}
			showRawContext={false}
		/>
	</main>
</ThemeProvider>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	:global(html, body) {
		margin: 0;
		background: var(--knead-surface-desk, Canvas);
	}
	.diagnostic {
		box-sizing: border-box;
		display: grid;
		align-content: start;
		gap: var(--knead-space-3, 0.75rem);
		min-inline-size: 0;
		overflow: auto;
		padding: var(--knead-space-3, 0.75rem);
		padding-block-end: calc(var(--knead-space-3, 0.75rem) + var(--host-bottom-inset));
		color: var(--knead-text, CanvasText);
	}
	.intro {
		margin: 0;
		color: var(--knead-text-secondary, GrayText);
		font-size: var(--knead-text-sm, 0.875rem);
	}
</style>
