<script lang="ts">
	// Menu against each stub host, from the built packages only. `?host=<stub>|none` sets
	// that stub's port (none: core's plain-web default); `?floating=off` takes floating panels away
	// from the stub; `?motion=system|reduced|none` and `?mode=light|dark` set the root provider.
	// Not linked from the other lab pages, so their screenshots stay as they are.
	import { onMount, untrack } from 'svelte';
	import { Menu as RootMenu, ThemeProvider, type MotionPreference } from '@kneadui/core';
	import { Menu, MenuItem, MenuSeparator } from '@kneadui/core/menu';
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

	// What the app does with each intent: here, it only writes it down.
	let selected = $state<string[]>([]);
	let opens = $state<string[]>([]);
	let menuRef = $state<HTMLElement | null>(null);
	const choose = (name: string) => () => selected.push(name);

	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Menu — Knead UI</title></svelte:head>

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Menu</h1>
	<p>
		Host: <strong data-field="host">{stub ? stub.name : 'none (plain-web default)'}</strong>.
		Floating panels:
		<strong data-field="floating">{floatingOff ? 'off' : 'as the host says'}</strong>.
	</p>
	<ul class="facts">
		<li data-testid="same-menu">Same Menu: {Menu === RootMenu}</li>
		<li data-testid="menu-ref">Menu ref: {menuRef?.dataset.knead ?? 'none'}</li>
	</ul>
	<ThemeProvider {mode} {motion}>
		<div class="example" data-example="menu">
			<section aria-labelledby="actions-heading">
				<h2 id="actions-heading">A menu of actions</h2>
				<Menu
					bind:ref={menuRef}
					label="More actions"
					onOpenChange={(open) => opens.push(open ? 'open' : 'closed')}
				>
					<MenuItem onSelect={choose('Rename')}>Rename</MenuItem>
					<MenuItem onSelect={choose('Duplicate')} disabled>Duplicate</MenuItem>
					<MenuItem onSelect={choose('Archive')}>Archive</MenuItem>
					<MenuSeparator />
					<MenuItem onSelect={choose('Delete')} tone="danger">Delete</MenuItem>
				</Menu>
				<ol class="log" data-log="select" aria-label="Chosen actions">
					{#each selected as entry, index (index)}<li>{entry}</li>{/each}
				</ol>
				<ol class="log" data-log="open-change" aria-label="Open changes">
					{#each opens as entry, index (index)}<li>{entry}</li>{/each}
				</ol>
			</section>

			<section aria-labelledby="nested-heading">
				<h2 id="nested-heading">Inside a dark provider</h2>
				<ThemeProvider mode="dark">
					<div class="nested" data-fixture="nested">
						<RootMenu label="Dark actions">
							<MenuItem onSelect={choose('Dark share')}>Share</MenuItem>
							<MenuItem onSelect={choose('Dark pin')}>Pin</MenuItem>
						</RootMenu>
					</div>
				</ThemeProvider>
			</section>

			<div class="low" data-fixture="low">
				<Menu label="Low actions">
					<MenuItem onSelect={choose('Low copy')}>Copy link</MenuItem>
					<MenuItem onSelect={choose('Low delete')} tone="danger">Delete</MenuItem>
				</Menu>
			</div>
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
		background: var(--knead-surface-desk, Canvas);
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
	.log {
		margin: 0;
	}
	.nested {
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--knead-surface-desk, Canvas);
		color: var(--knead-text, CanvasText);
	}
	/* The low fixture's trigger sits 250 px above the viewport's bottom: its menu fits below
	   without the host's bottom inset, but not with it. */
	.low {
		position: fixed;
		inset-block-end: 250px;
		inset-inline-start: 1rem;
		margin: 0;
	}
</style>
