<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Tooltip as RootTooltip,
		ThemeProvider,
		Icon,
		type MotionPreference
	} from '@kneadui/core';
	import { Tooltip } from '@kneadui/core/tooltip';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import Copy from '@lucide/svelte/icons/copy';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(asked)
		? createHostStub(
				asked,
				params.get('floating') === 'off' ? { capabilities: { floatingPanels: false } } : {}
			)
		: undefined;
	if (stub) setKneadHost(stub.port);
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	const motion = motions.find((value) => value === params.get('motion')) ?? 'system';
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	let copies = $state(0);
	let disabled = $state(false);
	let fieldsetDisabled = $state(true);
	let dialog = $state<HTMLDialogElement>();
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Tooltip — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<h1>Tooltips and visible hints</h1>
	<p data-testid="same-tooltip">Same export: {Tooltip === RootTooltip}</p>
	<ThemeProvider {mode} {motion}>
		<div class="example">
			<section aria-label="Actions">
				<button type="button">Before the action</button>
				<Tooltip
					label="Copy address"
					text="Copies the fixture address to the clipboard."
					iconOnly
					{disabled}
					onclick={() => copies++}
				>
					{#snippet trigger()}<Icon icon={Copy} size={18} />{/snippet}
				</Tooltip>
				<button type="button">After the action</button>
				<p data-testid="copies">{copies}</p>
				<button type="button" onclick={() => (disabled = !disabled)}>Toggle action disabled</button>
				{#if stub}
					<button
						type="button"
						onclick={() =>
							stub.setCapabilities({ floatingPanels: !stub.port.can('floatingPanels') })}
						>Toggle floating capability</button
					>
				{/if}
			</section>
			<section aria-label="Nested dark provider">
				<ThemeProvider mode="dark">
					<RootTooltip label="Dark action" text="Dark scoped explanation." />
				</ThemeProvider>
			</section>
			<section aria-label="Disabled action">
				<Tooltip
					label="Unavailable"
					text="This action is unavailable until the fixture is ready."
					disabled
				/>
			</section>
			<section aria-label="Inherited restrictions">
				<div data-testid="raw-motion" data-knead-theme="" data-motion="none">
					<Tooltip label="Restricted action" text="This hint must not animate." />
				</div>
				<fieldset disabled={fieldsetDisabled}>
					<legend>Unavailable group</legend>
					<Tooltip label="Fieldset action" text="Enable the group to continue." />
				</fieldset>
				<button type="button" onclick={() => (fieldsetDisabled = !fieldsetDisabled)}
					>Toggle fieldset</button
				>
			</section>
			<section aria-label="Native modal">
				<button type="button" onclick={() => dialog?.showModal()}>Open native modal</button>
				<dialog bind:this={dialog} aria-label="Fixture modal">
					<Tooltip label="Modal action" text="This remains inside the native modal." />
					<button type="button" onclick={() => dialog?.close()}>Close native modal</button>
				</dialog>
			</section>
			<div class="low">
				<Tooltip
					label="Low action"
					text="A short explanation near the host composer."
					side="bottom"
				/>
			</div>
		</div>
	</ThemeProvider>
</main>

<style>
	main {
		max-inline-size: 55rem;
		margin: 2rem auto;
		padding: 1rem;
		font-family: system-ui;
	}
	.example {
		display: grid;
		gap: 1.25rem;
		padding: 1rem;
		min-inline-size: 0;
		color: var(--knead-text);
		background: var(--knead-surface-desk);
	}
	section {
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: 0.75rem;
		min-inline-size: 0;
	}
	.low {
		position: fixed;
		inset-block-end: 132px;
		inset-inline-end: 2rem;
	}
	dialog {
		color: var(--knead-text);
		background: var(--knead-surface-desk);
		border: 1px solid var(--knead-border);
	}
</style>
