<script lang="ts">
	import { mount, onMount, unmount, untrack } from 'svelte';
	import { Toast as RootToast, Dialog, ThemeProvider, type MotionPreference } from '@kneadui/core';
	import ShadowToastFixture from './ShadowToastFixture.svelte';
	import { Toast, type ToastRecord, type ToastDismissReason } from '@kneadui/core/toast';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'chatgpt';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host, { report: { bottomInset: 80 } }) : undefined;
	if (stub) setKneadHost(stub.port);
	const motion: MotionPreference =
		params.get('motion') === 'none'
			? 'none'
			: params.get('motion') === 'reduced'
				? 'reduced'
				: 'system';
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	let records = $state.raw<readonly ToastRecord[]>([]);
	let logs = $state<string[]>([]);
	let retain = $state(false);
	let dialog = $state<HTMLDialogElement>();
	let bitsDialog = $state(false);
	let shadow = $state(false);
	let dialogRecords = $state.raw<readonly ToastRecord[]>([
		{ id: 'bits-modal', title: 'Dialog notification', outcome: { status: 'pending' } }
	]);
	const pending: ToastRecord = {
		id: 'save',
		title: 'Save layout',
		outcome: { status: 'pending' },
		durationMs: 8000,
		action: { label: 'Undo' }
	};
	function update(record: ToastRecord) {
		records = [...records.filter((item) => item.id !== record.id), record];
	}
	function dismiss(id: string, reason: ToastDismissReason) {
		logs.push(id + ': ' + reason);
		if (!retain) records = records.filter((item) => item.id !== id);
	}
	function mountShadow(host: HTMLElement) {
		const root = host.attachShadow({ mode: 'open' });
		const instance = mount(ShadowToastFixture, { target: root });
		return () => {
			void unmount(instance);
		};
	}
	function action(id: string) {
		logs.push(id + ': action');
	}
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Toast — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Toast</h1>
	<p data-testid="same-toast">Same Toast: {Toast === RootToast}</p>
	<ThemeProvider {mode} {motion}>
		<div class="frame">
			<section aria-label="Fixture controls">
				<button onclick={() => update(pending)}>Request save</button>
				<button
					onclick={() =>
						update({ ...pending, outcome: { status: 'confirmed', message: 'Layout saved' } })}
					>Confirm save</button
				>
				<button
					onclick={() =>
						update({
							...pending,
							outcome: { status: 'failed', reason: 'Connection lost' },
							durationMs: undefined
						})}>Fail save</button
				>
				<button
					onclick={() =>
						(records = records.map((item) => ({ ...item, outcome: { ...item.outcome } })))}
					>Republish</button
				>
				<button onclick={() => (records = [...records].reverse())}>Reverse</button>
				<button
					onclick={() =>
						update({
							id: 'other',
							title: 'Export',
							outcome: { status: 'confirmed' },
							durationMs: null,
							action: { label: 'Open', disabled: true }
						})}>Add export</button
				>
				<button
					onclick={() =>
						update({
							id: 'long',
							title: 'Long result',
							outcome: { status: 'failed', reason: 'LongUnbrokenReason'.repeat(18) },
							durationMs: null
						})}>Add long</button
				>
				<button
					onclick={() =>
						update({ ...pending, outcome: { status: 'confirmed', message: 'In progress' } })}
					>Confirm with same copy</button
				>
				<button
					onclick={() =>
						(records = Array.from({ length: 12 }, (_, i) => ({
							id: 'item-' + i,
							title: 'Notification ' + i,
							outcome: { status: 'pending' as const }
						})))}>Fill stack</button
				>
				<button onclick={() => (retain = !retain)}>Retain on dismissal</button>
				<button onclick={() => (records = [])}>Clear fixture</button>
				{#if stub}
					<button onclick={() => stub.update({ bottomInset: 160 })}>Increase inset</button>
					<button onclick={() => stub.update({ bottomInset: 220 })}>Tiny usable frame</button>
					<button onclick={() => stub.update({ bottomInset: 0 })}>Clear inset</button>
					<button onclick={() => stub.setCapabilities({ floatingPanels: false })}
						>Inline host</button
					>
					<button onclick={() => stub.setCapabilities({ floatingPanels: true })}
						>Floating host</button
					>
				{/if}
				<button onclick={() => dialog?.showModal()}>Open native dialog</button>
				<button onclick={() => (bitsDialog = true)}>Open rebuilt dialog</button>
				<button onclick={() => (shadow = true)}>Mount shadow notifications</button>
			</section>
			<Toast {records} onDismiss={dismiss} onAction={action} />
			<ol aria-label="Intents" data-testid="intent-log">
				{#each logs as entry, index (index)}<li>{entry}</li>{/each}
			</ol>
			{#if shadow}<div data-testid="shadow-toast" {@attach mountShadow}></div>{/if}
			<Dialog bind:open={bitsDialog} title="Rebuilt dialog">
				<Toast
					records={dialogRecords}
					label="Dialog notifications"
					onDismiss={(id) => (dialogRecords = dialogRecords.filter((item) => item.id !== id))}
				/>
			</Dialog>
			<dialog bind:this={dialog} aria-label="Native dialog">
				<RootToast
					records={[{ id: 'modal', title: 'Modal notification', outcome: { status: 'pending' } }]}
					onDismiss={() => {}}
					label="Modal notifications"
				/>
				<button onclick={() => dialog?.close()}>Close modal</button>
			</dialog>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	main {
		max-inline-size: 52rem;
		margin: auto;
		padding: 1rem;
	}
	.frame {
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
		padding: var(--knead-space-4);
	}
	section {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-2);
	}
	button {
		font: inherit;
	}
	dialog {
		max-inline-size: calc(100% - 3rem);
	}
</style>
