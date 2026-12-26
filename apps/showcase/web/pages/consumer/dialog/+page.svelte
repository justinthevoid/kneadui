<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		ThemeProvider,
		Button,
		Dialog as RootDialog,
		Drawer,
		type MotionPreference,
		type Outcome
	} from '@kneadui/core';
	import { Dialog, type DialogCloseReason } from '@kneadui/core/dialog';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	const params = untrack(() => url.searchParams);
	const host = params.get('host') ?? 'none';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const stub = known(host) ? createHostStub(host) : undefined;
	if (stub) setKneadHost(stub.port);
	const motions: readonly MotionPreference[] = ['system', 'reduced', 'none'];
	let motion = $state(motions.find((value) => value === params.get('motion')) ?? 'system');
	const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
	let ready = $state(false);
	let open = $state(false);
	let standard = $state(false);
	let drawerOpen = $state(false);
	let drawerDialog = $state(false);
	let highClicks = $state(0);
	let nested = $state(false);
	let mounted = $state(true);
	let replacement = $state(false);
	let replacementControl = $state<HTMLButtonElement>();
	$effect(() => {
		replacementControl?.focus();
	});
	let outcome = $state.raw<Outcome | undefined>({
		status: 'confirmed',
		message: 'Previous unrelated success'
	});
	let requests = $state(0);
	let closes = $state<DialogCloseReason[]>([]);
	let field = $state<HTMLInputElement>();
	const tiles = ['Listening', 'Projects'];
	const tileElements: Record<string, HTMLElement | undefined> = $state({});
	let tile = $state('Listening');
	let tileOpen = $state(false);
	let tileInner = $state(false);
	let tilesShown = $state(true);
	let tilesHidden = $state(false);
	function openTile(name: string) {
		tile = name;
		tileOpen = true;
	}
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
	function toggleFloating() {
		stub?.setCapabilities({ floatingPanels: !stub.port.can('floatingPanels') });
	}
</script>

<svelte:head><title>Dialog — Knead UI</title></svelte:head>
<main data-ready={ready}>
	<h1>Confirmation and modal compatibility</h1>
	<p data-testid="same-exports">{RootDialog === Dialog}</p>
	<ThemeProvider {mode} {motion}>
		<section class="fixture" aria-label="Owner controls">
			<Button onclick={() => (open = true)}>Open confirmation</Button>
			<Button onclick={() => (standard = true)}>Open ordinary dialog</Button>
			<Button onclick={() => (drawerOpen = true)}>Open right drawer</Button>
			<button
				type="button"
				style="position:fixed;top:4px;right:4px;z-index:300;pointer-events:auto"
				onclick={() => highClicks++}>Raised background</button
			>
			<p data-testid="high-clicks">{highClicks}</p>
			<Drawer bind:open={drawerOpen} side="right" title="Right drawer">
				<Button onclick={() => (drawerDialog = true)}>Open dialog inside drawer</Button>
				<Dialog bind:open={drawerDialog} title="Dialog inside drawer"
					><p>Viewport geometry.</p></Dialog
				>
			</Drawer>
			<Button onclick={() => (outcome = { status: 'pending', message: 'Checking the fixture…' })}
				>Report pending</Button
			>
			<Button
				onclick={() => (outcome = { status: 'failed', reason: 'Fixture declined the request.' })}
				>Report failure</Button
			>
			<Button onclick={() => (outcome = { status: 'confirmed' })}>Report confirmation</Button>
			<Button onclick={() => (open = false)}>Owner closes</Button>
			<Button onclick={toggleFloating}>Toggle floating capability</Button>
			<Button onclick={() => (mounted = !mounted)}>Toggle mounted</Button>
			<Button
				onclick={() => {
					mounted = false;
					replacement = true;
				}}>Replace confirmation</Button
			>
			{#if replacement}<button type="button" bind:this={replacementControl}
					>Replacement action</button
				>{/if}
			<Button onclick={() => (motion = 'none')}>Motion none</Button>
			<p data-testid="requests">{requests}</p>
			<p data-testid="closes">{closes.join(',')}</p>
			{#if mounted}
				<Dialog
					bind:open
					variant="confirm"
					title="Apply fixture change?"
					description="Only the owner can report the outcome."
					confirmLabel="Apply"
					{outcome}
					onconfirm={() => requests++}
					onclose={(reason) => closes.push(reason)}
				>
					<p>This is a fictional operation.</p>
				</Dialog>
			{/if}
			<Dialog
				bind:open={standard}
				title="Ordinary dialog"
				initialFocus={() => field}
				onclose={(reason) => closes.push(reason)}
			>
				<label>Fixture note <input bind:this={field} /></label>
				<Button onclick={() => (nested = true)}>Open nested confirmation</Button>
				<Dialog bind:open={nested} title="Nested dialog">
					<Button onclick={() => (nested = false)}>Done</Button>
				</Dialog>
				{#snippet actions()}<Button onclick={() => (standard = false)}>Done</Button>{/snippet}
			</Dialog>
			<Button onclick={() => (tilesShown = !tilesShown)}>Toggle tiles</Button>
			<Button onclick={() => (tilesHidden = !tilesHidden)}>Hide tiles</Button>
			<Button onclick={() => openTile('Listening')}>Open listening from elsewhere</Button>
			<Button onclick={() => (tileOpen = false)}>Owner closes tile</Button>
			<Button onclick={() => (motion = 'reduced')}>Motion reduced</Button>
			{#if tilesShown}
				<div class="tiles" style:visibility={tilesHidden ? 'hidden' : undefined}>
					{#each tiles as name (name)}
						<button type="button" bind:this={tileElements[name]} onclick={() => openTile(name)}
							>{name} tile</button
						>
					{/each}
				</div>
			{/if}
			<Dialog
				bind:open={tileOpen}
				title="Tile detail"
				size="page"
				origin={() => tileElements[tile]}
				onclose={(reason) => closes.push(reason)}
			>
				<p data-testid="tile-name">{tile}</p>
				<label>Detail note <input /></label>
				<Button onclick={() => (tileInner = true)}>Open a dialog inside</Button>
				<Dialog bind:open={tileInner} title="Inside the tile"><p>Still open.</p></Dialog>
			</Dialog>
		</section>
	</ThemeProvider>
</main>

<style>
	@layer knead.structure, knead.theme, knead.host, knead.parts;
	@layer knead.parts {
		main {
			max-inline-size: 50rem;
			padding: 1rem;
			margin: auto;
		}
		.fixture {
			display: flex;
			flex-wrap: wrap;
			align-items: flex-start;
			gap: var(--knead-space-3);
			padding: var(--knead-space-4);
			background: var(--knead-surface-desk);
			color: var(--knead-text);
			min-inline-size: 0;
		}
		.tiles {
			display: flex;
			flex-basis: 100%;
			flex-wrap: wrap;
			min-inline-size: 0;
			gap: var(--knead-space-3);
		}
		.tiles button {
			inline-size: 12rem;
			block-size: 8rem;
		}
		label {
			display: flex;
			flex-wrap: wrap;
			gap: var(--knead-space-2);
		}
		input {
			min-inline-size: 0;
			max-inline-size: 100%;
		}
	}
</style>
