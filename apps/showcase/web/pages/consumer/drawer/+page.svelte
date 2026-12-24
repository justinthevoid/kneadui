<script lang="ts">
	// Drawer and BottomSheet against each stub host, from the built packages only.
	// `?host=<stub>|none` sets that stub's port (none: core's plain-web default); `?floating=off`
	// takes floating panels away from the stub; `?motion=system|reduced|none` and
	// `?mode=light|dark` set the root provider. Not linked from the other lab pages, so their
	// screenshots stay as they are.
	import { onMount, untrack } from 'svelte';
	import {
		BottomSheet as RootBottomSheet,
		Button,
		Dialog,
		Drawer as RootDrawer,
		ThemeProvider,
		type MotionPreference
	} from '@kneadui/core';
	import { BottomSheet, Drawer, type DrawerCloseReason } from '@kneadui/core/drawer';
	import { setKneadHost } from '@kneadui/core/host';
	import {
		createHostStub,
		kneadHostStubNames,
		type KneadHostStub,
		type KneadHostStubName
	} from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();

	// The query is read once, as the page renders: every link here is a full page load.
	const params = untrack(() => url.searchParams);
	const asked = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const floatingOff = params.get('floating') === 'off';
	const stub: KneadHostStub | undefined = known(asked)
		? createHostStub(asked, floatingOff ? { capabilities: { floatingPanels: false } } : {})
		: undefined;
	if (stub) setKneadHost(stub.port);

	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	const askedMotion = params.get('motion') ?? 'system';
	const motion = motions.find((value) => value === askedMotion) ?? 'system';
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';

	// What the app does with each close and each action: here, it only writes them down.
	let closes = $state<string[]>([]);
	let acted = $state<string[]>([]);
	const closed = (name: string) => (reason: DrawerCloseReason) => closes.push(`${name}: ${reason}`);
	const act = (name: string) => () => acted.push(name);

	let sheetOpen = $state(false);
	let wake: HTMLElement | null = $state(null);
	let dialogOpen = $state(false);

	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Drawer — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Drawer</h1>
	<p>
		Host: <strong data-field="host">{stub ? stub.name : 'none (plain-web default)'}</strong>.
		Floating panels:
		<strong data-field="floating">{floatingOff ? 'off' : 'as the host says'}</strong>.
	</p>
	<ul class="facts">
		<li data-testid="same-drawer">Same Drawer: {Drawer === RootDrawer}</li>
		<li data-testid="same-sheet">Same BottomSheet: {BottomSheet === RootBottomSheet}</li>
	</ul>
	<ThemeProvider {mode} {motion}>
		<div class="example" data-example="drawer">
			<section aria-labelledby="bottom-heading">
				<h2 id="bottom-heading">A bottom drawer</h2>
				<Drawer
					label="Open the drawer"
					title="Filters"
					description="Narrow the list to what matters now."
					onclose={closed('Filters')}
				>
					<p>Show only the items that need you.</p>
					<Button onclick={act('Apply')}>Apply</Button>
					<ul class="long" data-fixture="long">
						{#each ['Today', 'This week', 'This month', 'Earlier', 'Archived'] as entry (entry)}
							<li>{entry}</li>
						{/each}
					</ul>
				</Drawer>
			</section>

			<section aria-labelledby="sides-heading">
				<h2 id="sides-heading">From the sides</h2>
				<div class="row">
					<Drawer
						label="Open the right drawer"
						title="Details"
						side="right"
						onclose={closed('Details')}
					>
						<p>A drawer from the right edge.</p>
					</Drawer>
					<Drawer
						label="Open the left drawer"
						title="Navigation"
						side="left"
						size="sm"
						onclose={closed('Navigation')}
					>
						<p>A drawer from the left edge.</p>
					</Drawer>
				</div>
			</section>

			<section aria-labelledby="sheet-heading">
				<h2 id="sheet-heading">A bottom sheet the app opens</h2>
				<Button onclick={() => (sheetOpen = true)}>Open the sheet</Button>
				<BottomSheet
					bind:open={sheetOpen}
					title="Device actions"
					description="Choose what to do with this device."
					onclose={closed('Device actions')}
					initialFocus={() => wake}
				>
					<p>Wake it, or copy its address.</p>
					{#snippet actions()}
						<Button variant="ghost" onclick={() => (sheetOpen = false)}>Cancel</Button>
						<Button variant="primary" bind:ref={wake} onclick={() => (sheetOpen = false)}
							>Wake</Button
						>
					{/snippet}
				</BottomSheet>
			</section>

			<section aria-labelledby="dialog-heading">
				<h2 id="dialog-heading">Inside a dialog</h2>
				<Button onclick={() => (dialogOpen = true)}>Open the dialog</Button>
				<Dialog bind:open={dialogOpen} title="Settings">
					<p>A drawer opened from here stays inside the dialog.</p>
					<Drawer
						label="Open a drawer in the dialog"
						title="Inside the dialog"
						onclose={closed('Inside the dialog')}
					>
						<Button onclick={act('Inner')}>Inner action</Button>
					</Drawer>
				</Dialog>
			</section>

			<ol class="log" data-log="close" aria-label="Closes">
				{#each closes as entry, index (index)}<li>{entry}</li>{/each}
			</ol>
			<ol class="log" data-log="action" aria-label="Actions">
				{#each acted as entry, index (index)}<li>{entry}</li>{/each}
			</ol>
		</div>
	</ThemeProvider>
</main>

<style>
	main {
		max-width: 55rem;
		margin: 2rem auto;
		padding: 1rem 1rem 14rem;
		font-family: system-ui;
		line-height: 1.6;
	}
	.facts {
		padding-inline-start: 1.25rem;
	}
	.example {
		display: grid;
		gap: 2rem;
		padding: 1.5rem;
		border-radius: 1rem;
		background: var(--knead-bg, Canvas);
		color: var(--knead-text, CanvasText);
	}
	section {
		display: grid;
		gap: 0.75rem;
		justify-items: start;
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.log {
		margin: 0;
	}
	.long {
		margin: 0.75rem 0 0;
	}
</style>
