<script lang="ts">
	// The test part: reads only the host port, as every part must (AD-5, AD-6). It shows the
	// context, what the host offers, a panel placed by the floating-panel capability, a feature
	// behind an unknown capability with its fallback, every action with its last result, and the
	// inbound and change events it hears.
	import {
		kneadHostCapabilities,
		useKneadHost,
		type KneadHostResult,
		type KneadHostSize
	} from '@kneadui/core/host';

	const port = useKneadHost();

	/** A capability no host has: the part must take its fallback. */
	const unknownCapability = 'teleport';

	const sizeText = (size: KneadHostSize | undefined) =>
		size ? `${size.kind} ${size.px} px` : 'not available';

	let floating = $derived(port.can('floatingPanels'));
	let results = $state<Record<string, string>>({});
	let inbound = $state<string[]>([]);
	let changes = $state<string[]>([]);

	/** Releases the host's Back button, while the probe holds it. */
	let releaseBack: (() => void) | undefined;
	function toggleBack() {
		if (releaseBack) {
			releaseBack();
			releaseBack = undefined;
			results.back = 'released';
			return;
		}
		const release = port.onBack(() => (results.back = 'pressed'));
		if (port.can('back')) releaseBack = release;
		results.back = port.can('back') ? 'held' : 'no-op';
	}

	const outcome = (result: KneadHostResult<unknown>) =>
		result.ok ? 'ok' : result.message ? `${result.reason}: ${result.message}` : result.reason;

	async function run(id: string, action: () => Promise<KneadHostResult<unknown> | string>) {
		results[id] = 'pending';
		const result = await action();
		results[id] = typeof result === 'string' ? result : outcome(result);
	}

	/** Actions with no result say whether the host took them or they were no-ops. */
	function fire(id: string, capability: string, action: () => void) {
		action();
		results[id] = port.can(capability) ? 'sent' : 'no-op';
	}

	const actions: { id: string; label: string; go: () => void }[] = [
		{
			id: 'callTool',
			label: 'Call a tool',
			go: () => run('callTool', () => port.callTool('knead.probe', { from: 'probe' }))
		},
		{
			id: 'sendMessage',
			label: 'Send a message',
			go: () => run('sendMessage', () => port.sendMessage('Hello from the probe'))
		},
		{
			id: 'draftMessage',
			label: 'Draft a message',
			go: () => run('draftMessage', () => port.sendMessage('Draft from the probe', { draft: true }))
		},
		{
			id: 'openLink',
			label: 'Open a link',
			go: () => run('openLink', () => port.openLink('https://example.com/knead'))
		},
		{
			id: 'requestFullscreen',
			label: 'Request fullscreen',
			go: () => run('requestFullscreen', () => port.requestDisplayMode('fullscreen'))
		},
		{
			id: 'requestPip',
			label: 'Request picture-in-picture',
			go: () => run('requestPip', () => port.requestDisplayMode('pip'))
		},
		{
			id: 'updateModelContext',
			label: 'Update model context',
			go: () =>
				run('updateModelContext', () =>
					port.updateModelContext({ structuredContent: { probe: true } })
				)
		},
		{
			id: 'downloadFile',
			label: 'Download a file',
			go: () =>
				run('downloadFile', () =>
					port.downloadFile({ name: 'probe.txt', data: 'From the probe', mimeType: 'text/plain' })
				)
		},
		{
			id: 'reportSize',
			label: 'Report size',
			go: () => fire('reportSize', 'reportSize', () => port.reportSize({ width: 400, height: 300 }))
		},
		{
			id: 'saveViewState',
			label: 'Save view state',
			go: () => run('saveViewState', () => port.saveViewState({ a: 1, b: 2 }))
		},
		{
			id: 'patchViewState',
			label: 'Patch view state',
			go: () => run('patchViewState', () => port.saveViewState({ b: undefined, c: 3 }))
		},
		{
			id: 'haptic',
			label: 'Haptic tap',
			go: () => fire('haptic', 'haptics', () => port.haptic('light'))
		},
		{ id: 'back', label: 'Hold or release Back', go: toggleBack }
	];

	$effect(() => {
		const offs = [
			port.on('toolinput', (input) => {
				inbound.push(
					`toolinput${input.partial ? ' (partial)' : ''} ${JSON.stringify(input.arguments)}`
				);
			}),
			port.on('toolresult', (result) => {
				inbound.push(`toolresult ${JSON.stringify(result.structuredContent ?? null)}`);
			}),
			port.on('toolcancelled', (cancelled) => {
				inbound.push(`toolcancelled ${cancelled.reason ?? 'no reason'}`);
			}),
			port.on('change', (change) => {
				changes.push(change.keys.join(', '));
			})
		];
		return () => {
			for (const off of offs) off();
			releaseBack?.();
		};
	});
</script>

<section
	class="probe"
	aria-labelledby="probe-title"
	data-probe
	style:--probe-bottom-inset="{port.bottomInset}px"
>
	<h2 id="probe-title">Host probe</h2>

	<h3>Context</h3>
	<dl class="fields">
		<dt>Theme</dt>
		<dd data-field="theme">{port.theme}</dd>
		<dt>Locale</dt>
		<dd data-field="locale">{port.locale}</dd>
		<dt>Display mode</dt>
		<dd data-field="display-mode">{port.displayMode}</dd>
		<dt>Modes offered</dt>
		<dd data-field="display-modes">{port.displayModes.join(', ')}</dd>
		<dt>Width</dt>
		<dd data-field="width">{sizeText(port.width)}</dd>
		<dt>Height</dt>
		<dd data-field="height">{sizeText(port.height)}</dd>
		<dt>Bottom inset</dt>
		<dd data-field="bottom-inset">{port.bottomInset} px</dd>
		<dt>View state</dt>
		<dd data-field="view-state">
			{port.viewState === undefined ? 'not kept' : JSON.stringify(port.viewState)}
		</dd>
	</dl>

	<h3>Capabilities</h3>
	<ul class="capabilities">
		{#each [...kneadHostCapabilities, unknownCapability] as name (name)}
			{@const offered = port.can(name)}
			<li data-capability={name} data-offered={offered}>
				{name}: {offered ? 'offered' : 'not offered'}
			</li>
		{/each}
	</ul>

	<h3>Panel</h3>
	<p data-field="floating-panels">Floating panels: {floating ? 'allowed' : 'not allowed'}</p>
	<div class="panel-area">
		<p>The content the panel belongs to.</p>
		<div
			class={['panel', { floating }]}
			data-panel
			data-placement={floating ? 'floating' : 'inline'}
		>
			A panel, {floating ? 'floating over the content' : 'placed inline'}.
		</div>
	</div>

	<h3>A feature behind an unknown capability</h3>
	{#if port.can(unknownCapability)}
		<p data-feature={unknownCapability}>Teleporting.</p>
	{:else}
		<p data-fallback={unknownCapability}>Teleport isn't offered here, so this fallback shows.</p>
	{/if}

	<h3>Actions</h3>
	<ul class="actions">
		{#each actions as action (action.id)}
			<li>
				<button type="button" data-action={action.id} onclick={action.go}>{action.label}</button>
				<output data-result={action.id}>{results[action.id] ?? ''}</output>
			</li>
		{/each}
	</ul>

	<h3>Inbound events</h3>
	<ol data-log="inbound">
		{#each inbound as entry, index (index)}
			<li>{entry}</li>
		{/each}
	</ol>

	<h3>Changes</h3>
	<ol data-log="change">
		{#each changes as entry, index (index)}
			<li>{entry}</li>
		{/each}
	</ol>
</section>

<style>
	.probe {
		display: grid;
		gap: 0.5rem;
		padding-block-end: calc(1rem + var(--probe-bottom-inset, 0px));
	}

	.fields {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.25rem 1rem;
		margin: 0;
	}

	dd {
		margin: 0;
		font-variant-numeric: tabular-nums;
	}

	.capabilities,
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		padding: 0;
		list-style: none;
	}

	.panel {
		padding: 0.75rem;
		border: 1px solid currentColor;
		border-radius: 0.5rem;
	}

	.panel-area {
		position: relative;
	}

	.panel.floating {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: 0;
		max-inline-size: 16rem;
		background: Canvas;
		box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.2);
	}
</style>
