<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		LiveActivity as RootActivity,
		ThemeProvider,
		Dialog,
		type MotionPreference
	} from '@kneadui/core';
	import {
		LiveActivity,
		type ActivityRecord,
		type ActivityProgress
	} from '@kneadui/core/live-activity';
	import { createKneadHost, setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'chatgpt';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const deferred = params.get('deferred-links') === 'on';
	const stub =
		!deferred && known(host) ? createHostStub(host, { report: { bottomInset: 80 } }) : undefined;
	type LinkReply = { resolve: () => void; reject: (reason: Error) => void };
	let queuedLinks = $state.raw<readonly LinkReply[]>([]);
	const deferredHost = deferred
		? createKneadHost({
				report: () => ({ displayMode: 'inline' }),
				capabilities: () => ({ openLink: true }),
				openLink: () =>
					new Promise<void>((resolve, reject) => {
						queuedLinks = [...queuedLinks, { resolve, reject }];
					})
			})
		: undefined;
	if (deferredHost) setKneadHost(deferredHost.port);
	if (stub) {
		setKneadHost(stub.port);
		if (params.get('floating') === 'off') stub.setCapabilities({ floatingPanels: false });
	}
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let motion = $state<MotionPreference>(
		params.get('motion') === 'none'
			? 'none'
			: params.get('motion') === 'reduced'
				? 'reduced'
				: 'system'
	);
	let ready = $state(false);
	let records = $state.raw<readonly ActivityRecord[]>([]);
	let logs = $state<string[]>([]);
	let modal = $state(false);
	const pending: ActivityRecord = {
		id: 'render',
		who: 'Atlas',
		what: 'Rendering clips',
		startedAt: 1,
		outcome: { status: 'pending' },
		progress: { percent: 0 },
		estimate: 'About two minutes remaining',
		link: { url: 'https://example.com/operation/render', label: 'Open render' }
	};
	const other: ActivityRecord = {
		...pending,
		id: 'export',
		who: 'Scribe',
		what: 'Exporting',
		startedAt: 2,
		progress: { done: 4, total: 8 },
		link: { url: 'https://example.com/operation/export', label: 'Open export' }
	};
	const third: ActivityRecord = {
		...pending,
		id: 'index',
		who: 'Indexer',
		what: 'Updating library',
		startedAt: 3,
		progress: undefined,
		link: undefined,
		estimate: undefined
	};
	function update(record: ActivityRecord) {
		records = [...records.filter((item) => item.id !== record.id), record];
	}
	function progress(value: ActivityProgress | undefined) {
		const current = records.find((record) => record.id === 'render') ?? pending;
		update({ ...current, progress: value, outcome: { status: 'pending' } });
	}
	function confirm() {
		const current = records.find((record) => record.id === 'render') ?? pending;
		update({ ...current, outcome: { status: 'confirmed', message: 'All clips saved' } });
	}
	function fail() {
		const current = records.find((record) => record.id === 'render') ?? pending;
		update({ ...current, outcome: { status: 'failed', reason: 'Worker disconnected' } });
	}
	onMount(() => {
		ready = true;
		const timer = setInterval(() => {
			logs =
				stub?.calls
					.filter((call) => call.action === 'openLink')
					.map((call) => String(call.args[0])) ?? [];
		}, 20);
		return () => {
			clearInterval(timer);
			stub?.close();
			for (const reply of queuedLinks) reply.resolve();
			deferredHost?.close();
		};
	});
</script>

<svelte:head><title>Live Activity — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Live Activity</h1>
	<p data-testid="same-activity">Same LiveActivity: {LiveActivity === RootActivity}</p>
	<ThemeProvider {mode} {motion}>
		<div class="frame">
			<section aria-label="Fixture controls">
				<button onclick={() => update(pending)}>Start render</button>
				{#each [0, 24, 25, 26, 50, 75, 90, 100] as value (value)}
					<button onclick={() => progress({ percent: value })}>Progress {value}</button>
				{/each}
				<button onclick={() => progress({ done: 39.999, total: 40 })}>Fractional count</button>
				<button onclick={() => progress({ done: 40, total: 40 })}>Count complete</button>
				<button onclick={() => progress(undefined)}>Unknown progress</button>
				<button onclick={() => progress({ done: 1, total: 0 })}>Invalid total</button>
				<button onclick={() => progress({ done: 5, total: 4 })}>Count overrun</button>
				<button onclick={() => progress({ percent: -5 })}>Negative progress</button>
				<button onclick={() => progress({ percent: 105 })}>Percent overrun</button>
				<button onclick={confirm}>Confirm render</button>
				<button onclick={fail}>Fail render</button>
				<button
					onclick={() => {
						const current = records.find((record) => record.id === 'render') ?? pending;
						update({
							...current,
							outcome: { status: 'failed', reason: 'Output checksum mismatch' }
						});
					}}>Correct failure reason</button
				>
				{#if deferred}
					<button onclick={() => queuedLinks[1]?.resolve()}>Resolve latest link</button>
					<button onclick={() => queuedLinks[0]?.reject(new Error('Older refusal'))}
						>Reject older link</button
					>
					<button onclick={() => queuedLinks[2]?.reject(new Error('Current refusal'))}
						>Reject current link</button
					>
					<span data-testid="deferred-link-count">{queuedLinks.length}</span>
				{/if}
				<button onclick={() => update(other)}>Start export</button>
				<button onclick={() => update(third)}>Start index</button>
				<button
					onclick={() =>
						(records = Array.from({ length: 12 }, (_, index) => ({
							...pending,
							id: 'batch-' + index,
							who: 'Worker ' + index,
							startedAt: index,
							link: { url: 'https://example.com/operation/' + index, label: 'Open worker ' + index }
						})))}>Fill activities</button
				>
				<button
					onclick={() => {
						const current = records.find((record) => record.id === 'render') ?? pending;
						update({
							...current,
							link: { url: 'https://example.com/replacement', label: 'Open replacement' }
						});
					}}>Replace render link</button
				>
				<button
					onclick={() =>
						(records = records.map((item) =>
							item.id === 'render' ? { ...item, link: undefined } : item
						))}>Remove render link</button
				>
				<button onclick={() => (records = [...records].reverse())}>Reverse records</button>
				<button
					onclick={() =>
						(records = records.map((record) => ({ ...record, outcome: { ...record.outcome } })))}
					>Republish</button
				>
				<button onclick={() => (records = records.filter((item) => item.id !== 'render'))}
					>Remove render</button
				>
				<button onclick={() => (records = [])}>Clear fixture</button>
				<button onclick={() => (motion = 'none')}>Disable motion</button>
				{#if stub}
					<button onclick={() => stub.setCapabilities({ floatingPanels: false })}
						>Inline host</button
					>
					<button onclick={() => stub.setCapabilities({ floatingPanels: true })}
						>Floating host</button
					>
					<button onclick={() => stub.update({ displayMode: 'inline' })}>Inline display</button>
					<button onclick={() => stub.update({ displayMode: 'fullscreen' })}
						>Fullscreen display</button
					>
					<button onclick={() => stub.setCapabilities({ openLink: false })}>Disable links</button>
					<button onclick={() => stub.respond('openLink', new Error('Link refused'))}
						>Reject links</button
					>
				{/if}
				<button onclick={() => (modal = true)}>Open dialog</button>
			</section>
			<div class="surface" data-testid="activity-surface">
				<LiveActivity {records} />
			</div>
			<button type="button">After activity</button>
			<p data-testid="record-count">Adapter records: {records.length}</p>
			<ol aria-label="Host link calls" data-testid="link-log">
				{#each logs as entry, index (index)}<li>{entry}</li>{/each}
			</ol>
			<Dialog bind:open={modal} title="Activity dialog">
				<LiveActivity records={[pending]} label="Dialog activity" />
			</Dialog>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	main {
		max-inline-size: 54rem;
		margin: auto;
		padding: 1rem;
	}
	.frame {
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
		padding: 1rem;
		display: grid;
		gap: 1rem;
	}
	.frame > section {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.surface {
		min-inline-size: 0;
	}
	button {
		padding: 0.5rem;
	}
</style>
