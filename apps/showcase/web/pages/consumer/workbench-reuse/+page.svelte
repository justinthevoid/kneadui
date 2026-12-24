<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		Dialog,
		EmptyState,
		MediaFrame,
		ScrollArea,
		TextField,
		ThemeProvider
	} from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'none';
	const stub = (kneadHostStubNames as readonly string[]).includes(host)
		? createHostStub(host as KneadHostStubName)
		: undefined;
	if (stub) setKneadHost(stub.port);
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});

	type Asset = {
		id: string;
		label: string;
		ratio: number;
		state: 'ready' | 'loading' | 'error' | 'missing';
	};
	const assets: readonly Asset[] = Array.from({ length: 128 }, (_, i) => ({
		id: 'asset-' + i,
		label: i === 0 ? 'Landscape' : i === 1 ? 'Portrait' : 'Reference ' + i,
		ratio: i % 2 === 0 ? 16 / 9 : 3 / 4,
		state: i === 2 ? 'loading' : i === 3 ? 'error' : i === 4 ? 'missing' : 'ready'
	}));
	let query = $state('');
	let reverse = $state(false);
	let expanded = $state(false);
	let selected = $state('asset-0');
	let proposed = $state<string | undefined>();
	let matches = $derived(
		assets
			.slice(0, expanded ? assets.length : 8)
			.filter((a) => a.label.toLowerCase().includes(query.toLowerCase()))
	);
	let shown = $derived(reverse ? [...matches].reverse() : matches);

	type Reference = { id: string; label: string };
	let references = $state.raw<Reference[]>([
		{ id: 'r1', label: 'Reference' },
		{ id: 'r2', label: 'Reference' },
		{ id: 'r3', label: 'Detail' }
	]);
	let pendingOrder = $state.raw<Reference[] | undefined>();
	let orderNotice = $state('');
	function move(id: string, delta: -1 | 1) {
		if (pendingOrder) return;
		const index = references.findIndex((item) => item.id === id);
		const next = index + delta;
		if (index < 0 || next < 0 || next >= references.length) return;
		const draft = [...references];
		[draft[index], draft[next]] = [draft[next], draft[index]];
		pendingOrder = draft;
		orderNotice = 'Awaiting owner';
	}
	function finishOrder(accept: boolean) {
		if (!pendingOrder) return;
		if (accept) references = pendingOrder;
		pendingOrder = undefined;
		orderNotice = accept ? 'Owner confirmed' : 'Owner refused; original order retained';
	}

	const commands = [
		{ id: 'inspect', label: 'Inspect item', hint: 'I', disabled: false },
		{ id: 'compare', label: 'Compare item', hint: 'C', disabled: true },
		{ id: 'history', label: 'Review history', hint: 'H', disabled: false }
	];
	let commandOpen = $state(false);
	let commandQuery = $state('');
	let lastCommand = $state('');
	let commandResults = $derived(
		commands.filter((c) => c.label.toLowerCase().includes(commandQuery.toLowerCase()))
	);

	// Simulated owner request fencing, based on the pinned AssetPicker sequence contract.
	// These are manually resolved fictional observations, not a search backend.
	type SearchRequest = { id: number; query: string };
	let lookupQuery = $state('');
	let lookupSequence = 0;
	let lookupPending = $state.raw<SearchRequest[]>([]);
	let lookupActive = $state(0);
	let lookupBusy = $state(false);
	let lookupError = $state('');
	let lookupResults = $state.raw<readonly Asset[]>([]);
	function requestLookup() {
		const request = { id: ++lookupSequence, query: lookupQuery.trim() };
		lookupActive = request.id;
		lookupBusy = true;
		lookupError = '';
		lookupResults = [];
		lookupPending = [...lookupPending, request];
	}
	function resolveLookup(request: SearchRequest, accepted: boolean) {
		lookupPending = lookupPending.filter((item) => item.id !== request.id);
		if (request.id !== lookupActive) return;
		lookupBusy = false;
		if (accepted) {
			lookupResults = assets.filter((asset) =>
				asset.label.toLowerCase().includes(request.query.toLowerCase())
			);
		} else lookupError = 'Owner lookup failed';
	}
</script>

<svelte:head><title>Workbench reuse research — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<ThemeProvider {mode} motion="none">
		<div class="fixture">
			<h1>Workbench reuse research</h1>
			<p>
				Fictional owner data. Existing package components only; no media retrieval or command
				execution.
			</p>
			<section aria-label="Contact sheet">
				<TextField label="Filter assets" variant="search" bind:value={query} />
				<div class="actions">
					<Button onclick={() => (reverse = !reverse)}>Reverse visible order</Button>
					<Button onclick={() => (expanded = !expanded)}
						>{expanded ? 'Show 8 assets' : 'Show 128 assets'}</Button
					>
					<Button
						disabled={!proposed}
						onclick={() => {
							if (proposed) selected = proposed;
							proposed = undefined;
						}}>Confirm selection</Button
					>
					<Button disabled={!proposed} onclick={() => (proposed = undefined)}
						>Refuse selection</Button
					>
				</div>
				<p role="status" data-testid="selected">
					Selected: {selected}{proposed ? ' · Requested: ' + proposed : ''}
				</p>
				<ScrollArea label="Asset previews" maxHeight="20rem">
					{#if shown.length}
						<ul class="assets" aria-label="Visible assets">
							{#each shown as asset (asset.id)}
								<li data-asset={asset.id}>
									<MediaFrame ratio={asset.ratio}>
										{#if asset.state === 'ready'}
											<svg viewBox="0 0 100 60" role="img" aria-label={asset.label + ' preview'}
												><rect width="100" height="60" fill="#888" /><rect
													x="25"
													y="10"
													width="50"
													height="40"
													fill="#bbb"
												/></svg
											>
										{:else}
											<span
												>{asset.state === 'loading'
													? 'Loading'
													: asset.state === 'missing'
														? 'Preview missing'
														: 'Preview unavailable'}</span
											>
										{/if}
									</MediaFrame>
									<Button
										aria-label={'Inspect ' + asset.label}
										aria-pressed={selected === asset.id}
										disabled={!!proposed}
										onclick={() => (proposed = asset.id)}>{asset.label}</Button
									>
								</li>
							{/each}
						</ul>
					{:else}
						<EmptyState title="No matching assets" description="Try a different search." />
					{/if}
				</ScrollArea>
			</section>

			<section aria-label="Owner lookup sequencing">
				<TextField label="Lookup query" variant="search" bind:value={lookupQuery} />
				<Button onclick={requestLookup}>Request lookup</Button>
				<p role="status" data-testid="lookup-status">
					{lookupBusy ? 'Loading' : lookupError || 'Ready'}
				</p>
				{#if !lookupBusy && !lookupError}
					<ul aria-label="Lookup results">
						{#each lookupResults as asset (asset.id)}
							<li data-lookup-id={asset.id}>{asset.label}</li>
						{:else}
							<li>No matching assets</li>
						{/each}
					</ul>
				{/if}
				<div class="actions">
					{#each lookupPending as request (request.id)}
						<Button onclick={() => resolveLookup(request, true)}>Resolve {request.id}</Button>
						<Button onclick={() => resolveLookup(request, false)}>Reject {request.id}</Button>
					{/each}
				</div>
			</section>

			<section aria-label="Ordered references">
				<ol aria-label="Reference order">
					{#each references as item, i (item.id)}
						<li data-reference={item.id}>
							<span>{item.label} ({item.id})</span>
							<Button
								aria-label={'Move ' + item.id + ' earlier'}
								disabled={!!pendingOrder || i === 0}
								onclick={() => move(item.id, -1)}>Earlier</Button
							>
							<Button
								aria-label={'Move ' + item.id + ' later'}
								disabled={!!pendingOrder || i === references.length - 1}
								onclick={() => move(item.id, 1)}>Later</Button
							>
						</li>
					{/each}
				</ol>
				<div class="actions">
					<Button disabled={!pendingOrder} onclick={() => finishOrder(true)}>Confirm order</Button>
					<Button disabled={!pendingOrder} onclick={() => finishOrder(false)}>Refuse order</Button>
				</div>
				<p role="status" data-testid="order-status">{orderNotice}</p>
			</section>
			<section aria-label="Command search reuse">
				<Button
					onclick={() => {
						commandQuery = '';
						commandOpen = true;
					}}>Open command search</Button
				>
				<Dialog open={commandOpen} title="Fixture commands" onclose={() => (commandOpen = false)}>
					<TextField label="Search commands" variant="search" bind:value={commandQuery} />
					<ScrollArea label="Command results" maxHeight="12rem">
						{#if commandResults.length}
							<div class="commands">
								{#each commandResults as command (command.id)}
									<Button
										disabled={command.disabled}
										onclick={() => {
											lastCommand = command.id;
											commandOpen = false;
										}}>{command.label} <kbd>{command.hint}</kbd></Button
									>
								{/each}
							</div>
						{:else}
							<EmptyState
								title="No matching commands"
								description="Try a different command name."
							/>
						{/if}
					</ScrollArea>
				</Dialog>
				<p data-testid="last-command">Requested: {lastCommand || 'none'}</p>
			</section>
		</div>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	.fixture {
		max-inline-size: 66rem;
		margin-inline: auto;
		padding: var(--knead-space-4);
		display: grid;
		gap: var(--knead-space-4);
		min-inline-size: 0;
	}
	section {
		min-inline-size: 0;
		display: grid;
		gap: var(--knead-space-2);
		padding: var(--knead-space-3);
		border: 1px solid var(--knead-border);
		border-radius: var(--knead-radius-inner);
	}
	.actions,
	ol li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--knead-space-2);
		align-items: center;
	}
	.assets {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		gap: var(--knead-space-3);
		list-style: none;
		padding: var(--knead-space-2);
		margin: 0;
	}
	.assets li {
		min-inline-size: 0;
		display: grid;
		gap: var(--knead-space-2);
		align-content: start;
	}
	ol {
		padding-inline-start: var(--knead-space-4);
		margin: 0;
	}
	.commands {
		display: grid;
		gap: var(--knead-space-2);
		padding: var(--knead-space-2);
	}
	kbd {
		font-family: var(--knead-font-mono);
	}
</style>
