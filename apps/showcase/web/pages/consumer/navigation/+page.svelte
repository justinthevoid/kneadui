<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Tabs as RootTabs,
		Disclosure as RootDisclosure,
		ThemeProvider,
		type MotionPreference
	} from '@kneadui/core';
	import { Tabs, type TabItem } from '@kneadui/core/tabs';
	import { Disclosure } from '@kneadui/core/disclosure';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(asked) ? createHostStub(asked) : undefined;
	if (stub) setKneadHost(stub.port);
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	const motion = motions.find((value) => value === params.get('motion')) ?? 'system';
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	const options: TabItem[] = [
		{ id: 'first', label: 'First' },
		{ id: 'blocked', label: 'Unavailable', disabled: true },
		{ id: 'last', label: 'Last with a longer label' }
	];
	let value = $state('missing');
	let changes = $state<string[]>([]);
	let open = $state(params.get('initial') === 'open');
	let allDisabled = $state(false);
	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Navigation — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<h1>Navigation and disclosure</h1>
	<p data-testid="same-exports">
		Same exports: {Tabs === RootTabs && Disclosure === RootDisclosure}
	</p>
	<ThemeProvider {mode} {motion}>
		<div class="example">
			<section aria-label="Automatic example">
				<Tabs
					label="Automatic"
					tabs={allDisabled ? options.map((item) => ({ ...item, disabled: true })) : options}
					bind:value
					onchange={(id) => changes.push(id)}
				>
					{#snippet panel(item)}<p>{item.label} content</p>{/snippet}
				</Tabs>
				<p data-testid="changes">{changes.join(',')}</p>
				<button type="button" onclick={() => (value = 'first')}>Select first externally</button>
				<button type="button" onclick={() => (allDisabled = !allDisabled)}
					>Toggle all disabled</button
				>
			</section>
			<section aria-label="Manual example">
				<Tabs label="Manual" tabs={options} activation="manual" variant="line">
					{#snippet panel(item)}<p>{item.label} manual content</p>{/snippet}
				</Tabs>
			</section>
			<section aria-label="Disclosure example">
				<Disclosure label="Native details" bind:open>
					<p>Details available without JavaScript.</p>
					<button type="button" onclick={() => (open = false)}>Close details</button>
				</Disclosure>
				<p data-testid="open">{open ? 'open' : 'closed'}</p>
			</section>
		</div>
	</ThemeProvider>
</main>

<style>
	main {
		max-inline-size: 46rem;
		margin: 1rem auto;
		padding: 1rem;
		font-family: system-ui;
	}
	.example {
		display: grid;
		min-inline-size: 0;
		gap: var(--knead-space-4);
		padding: var(--knead-space-4);
		color: var(--knead-text);
		background: var(--knead-surface-desk);
		border-radius: var(--knead-radius-container);
	}
	section {
		min-inline-size: 0;
	}
</style>
