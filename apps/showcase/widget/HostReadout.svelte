<script module lang="ts">
	declare const __KNEAD_BUILD_ID__: { coreVersion: string; revision: string | null };
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Card, CodeBlock } from '@kneadui/core';
	import { useKneadHost, type KneadHostSize } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';
	import { hostMeasurementReport } from './host-measurements';

	let {
		connection,
		measured,
		showRawContext = true
	}: {
		connection: McpAppsConnection;
		/** The showcase root's own size, measured, beside what the host reports. */
		measured: { width: number; height: number };
		/** Diagnostics can omit the raw host context entirely. */
		showRawContext?: boolean;
	} = $props();

	const port = useKneadHost();

	// A size the host leaves out is measured by the port; say so, so the record stays honest.
	const sizeText = (size: KneadHostSize | undefined) =>
		!size
			? 'not reported'
			: size.kind === 'measured'
				? `not reported (measured ${size.px} px)`
				: `${size.kind} ${size.px} px`;

	let host = $derived(
		connection.hostInfo
			? `${connection.hostInfo.name} ${connection.hostInfo.version}`
			: 'no host (plain web)'
	);
	let offers = $derived(port.capabilities.length > 0 ? port.capabilities.join(', ') : 'nothing');
	let openedBy = $derived(connection.toolName ?? 'not reported');
	let reportedTheme = $derived(connection.reported?.theme ?? 'not reported');
	let colors = $derived(Object.keys(port.colors).join(', ') || 'none (neutral defaults)');
	let raw = $derived(JSON.stringify(connection.reported ?? null, null, 2));
	let reportedInset = $derived(connection.reported?.safeAreaInsets?.bottom);
	let browser = $state<{
		agent: string;
		screen: string;
		popover: boolean;
		anchors: boolean;
		transitions: boolean;
	}>();

	onMount(() => {
		browser = {
			agent: navigator.userAgent,
			screen: `${screen.width} × ${screen.height} CSS px, DPR ${devicePixelRatio}`,
			popover: typeof HTMLElement.prototype.showPopover === 'function',
			anchors:
				CSS.supports('anchor-name', '--knead-probe') &&
				CSS.supports('position-anchor', '--knead-probe'),
			transitions: typeof document.startViewTransition === 'function'
		};
	});

	const available = (value: boolean | undefined) =>
		value === undefined ? 'not measured' : value ? 'available' : 'unavailable';

	let captured = $state('');
	let shareBusy = $state(false);
	let shareOutcome = $state('');

	function captureMeasurements() {
		if (shareBusy) return;
		const viewport = window.visualViewport;
		captured = hostMeasurementReport({
			port,
			host: connection.hostInfo,
			build: __KNEAD_BUILD_ID__,
			measured,
			reportedInset,
			reportedTheme,
			reportedMode: connection.reported?.displayMode,
			reportedModes: connection.reported?.availableDisplayModes,
			capturedAt: new Date().toISOString(),
			browser: {
				viewport: {
					width: document.documentElement.clientWidth,
					height: document.documentElement.clientHeight
				},
				screen: { width: screen.width, height: screen.height },
				devicePixelRatio,
				visualViewport: viewport
					? { width: viewport.width, height: viewport.height, scale: viewport.scale }
					: null,
				popover: typeof HTMLElement.prototype.showPopover === 'function',
				anchors:
					CSS.supports('anchor-name', '--knead-probe') &&
					CSS.supports('position-anchor', '--knead-probe'),
				transitions: typeof document.startViewTransition === 'function',
				reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches
			}
		});
		shareOutcome = 'Measurements captured locally. Nothing has been shared.';
	}
	async function copyReport(text: string) {
		if (shareBusy || text !== captured) return;
		shareBusy = true;
		try {
			await navigator.clipboard.writeText(text);
			shareOutcome = 'Report copied to the clipboard.';
		} catch {
			shareOutcome = 'Clipboard unavailable. Select report and copy it manually.';
		} finally {
			shareBusy = false;
		}
	}
	async function draftReport() {
		if (!captured || shareBusy || !port.can('draftMessage')) return;
		shareBusy = true;
		const result = await port.sendMessage(
			'Knead host measurements (frame-local capture):\n' + captured,
			{ draft: true }
		);
		shareOutcome = result.ok
			? 'Draft prepared. Review it before sending.'
			: 'The host did not accept the draft. You can copy the report instead.';
		shareBusy = false;
	}
</script>

<Card title="What the host reports" headingLevel={2} elevation="resting">
	<dl class="readout">
		<dt>Core version</dt>
		<dd data-field="core-version">{__KNEAD_BUILD_ID__.coreVersion}</dd>
		<dt>Showcase revision</dt>
		<dd data-field="showcase-revision">{__KNEAD_BUILD_ID__.revision ?? 'not supplied'}</dd>
		<dt>Host</dt>
		<dd data-field="host">{host}</dd>
		<dt>Offers</dt>
		<dd data-field="capabilities">{offers}</dd>
		<dt>Opened by</dt>
		<dd data-field="opened-by">{openedBy}</dd>
		<dt>Theme</dt>
		<dd data-field="theme">{port.theme}</dd>
		<dt>Theme reported</dt>
		<dd data-field="reported-theme">{reportedTheme}</dd>
		<dt>Colours</dt>
		<dd data-field="colors">{colors}</dd>
		<dt>Display mode</dt>
		<dd data-field="display-mode">{port.displayMode}</dd>
		<dt>Modes offered</dt>
		<dd data-field="display-modes">{port.displayModes.join(', ')}</dd>
		<dt>Width</dt>
		<dd data-field="width">{sizeText(port.width)}</dd>
		<dt>Height</dt>
		<dd data-field="height">{sizeText(port.height)}</dd>
		<dt>Measured</dt>
		<dd data-field="measured">{measured.width} × {measured.height} px</dd>
		<dt>Reported bottom inset</dt>
		<dd data-field="reported-bottom-inset">
			{typeof reportedInset === 'number' && Number.isFinite(reportedInset) && reportedInset >= 0
				? `${reportedInset} px`
				: 'not reported'}
		</dd>
		<dt>Effective bottom inset</dt>
		<dd data-field="bottom-inset">{port.bottomInset} px</dd>
	</dl>
	<details>
		<summary>Browser features</summary>
		<dl class="readout">
			<dt>User agent</dt>
			<dd data-field="user-agent">{browser?.agent ?? 'not measured'}</dd>
			<dt>Screen</dt>
			<dd data-field="screen">{browser?.screen ?? 'not measured'}</dd>
			<dt>Popover API</dt>
			<dd data-field="popover-api">{available(browser?.popover)}</dd>
			<dt>CSS anchors</dt>
			<dd data-field="css-anchors">{available(browser?.anchors)}</dd>
			<dt>View Transitions</dt>
			<dd data-field="view-transitions">{available(browser?.transitions)}</dd>
		</dl>
		<p>Browser features are measured locally; they do not grant host capabilities.</p>
	</details>
	<details>
		<summary>Capture host measurements</summary>
		<p>
			Capture the frame's current dimensions, insets, browser features and host version. No raw
			context, conversation content, view state or user agent is included. The native composer,
			persistence, touch and screen reader checks still need separate observations.
		</p>
		<div class="measurement-actions">
			<Button size="sm" variant="secondary" disabled={shareBusy} onclick={captureMeasurements}
				>Capture measurements</Button
			>
			{#if captured && port.can('draftMessage')}
				<Button size="sm" disabled={shareBusy} onclick={draftReport}>Draft report in chat</Button>
			{/if}
		</div>
		{#if captured}
			<CodeBlock
				text={captured}
				label="Captured host measurements"
				maxHeight="12rem"
				selectLabel="Select report"
				copyLabel="Copy report"
				oncopy={copyReport}
			/>
		{/if}
		<p aria-live="polite" data-field="measurement-outcome">{shareOutcome}</p>
	</details>

	{#if showRawContext}
		<details>
			<summary>Everything the host sent</summary>
			<pre data-field="raw">{raw}</pre>
		</details>
	{/if}
</Card>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;

	.readout {
		display: grid;
		grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
		gap: var(--knead-space-1, 0.25rem) var(--knead-space-4, 1rem);
		margin: 0;
	}

	dt {
		color: var(--knead-text-secondary, GrayText);
	}

	dd {
		min-inline-size: 0;
		overflow-wrap: anywhere;
		margin: 0;
		font-variant-numeric: tabular-nums;
	}

	pre {
		overflow: auto;
		max-block-size: 16rem;
		font-size: 0.8125rem;
	}
	.measurement-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-2, 0.5rem);
		margin-block: var(--knead-space-2, 0.5rem);
	}
</style>
