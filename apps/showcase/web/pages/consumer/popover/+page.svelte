<script lang="ts">
	// Popover against each stub host, from the built packages only. `?host=<stub>|none`
	// sets that stub's port (none: core's plain-web default); `?floating=off` takes floating panels
	// away from the stub; `?motion=system|reduced|none` and `?mode=light|dark` set the root
	// provider; `?root=none` renders the fixtures with no ThemeProvider at all. Not linked from the
	// other lab pages, so their screenshots stay as they are.
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		Dialog,
		Popover as RootPopover,
		ThemeProvider,
		type MotionPreference
	} from '@kneadui/core';
	import { Popover, type PopoverProps } from '@kneadui/core/popover';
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
	const withRoot = params.get('root') !== 'none';

	let log = $state<string[]>([]);
	let dialogOpen = $state(false);
	let detailsRef = $state<HTMLElement | null>(null);
	const lowProps: Pick<PopoverProps, 'label' | 'title'> = {
		label: 'Show low details',
		title: 'Low details'
	};

	let ready = $state(false);
	onMount(() => {
		ready = true;
		return () => stub?.close();
	});
</script>

<svelte:head><title>Popover — Knead UI</title></svelte:head>

{#snippet fixtures()}
	<div class="example" data-example="popover">
		<section aria-labelledby="titled-heading">
			<h2 id="titled-heading">Titled popover</h2>
			<Popover
				bind:ref={detailsRef}
				label="Show details"
				title="Order details"
				onOpenChange={(open) => log.push(open ? 'open' : 'closed')}
			>
				<p>Three fictional items, ready on Thursday.</p>
				<label class="field">Note <input name="note" /></label>
			</Popover>
			<ol class="log" data-log="open-change" aria-label="Open changes">
				{#each log as entry, index (index)}<li>{entry}</li>{/each}
			</ol>
		</section>

		<!-- With ?root=none there is no provider, and so no portal target, anywhere in the page. -->
		{#if withRoot}
			<section aria-labelledby="nested-heading">
				<h2 id="nested-heading">Inside a dark provider</h2>
				<ThemeProvider mode="dark">
					<div class="nested" data-fixture="nested">
						<RootPopover label="Show dark details" title="Dark details">
							<p>This one opens from a nested dark provider.</p>
						</RootPopover>
					</div>
				</ThemeProvider>
			</section>
		{/if}
		<section aria-labelledby="dialog-heading">
			<h2 id="dialog-heading">Inside a modal dialog</h2>
			<Button onclick={() => (dialogOpen = true)}>Open the dialog</Button>
			<Dialog bind:open={dialogOpen} title="Dialog with a popover">
				<Popover label="Show dialog details" title="Dialog details">
					<label class="field">Dialog note <input name="dialog-note" /></label>
				</Popover>
			</Dialog>
		</section>

		<div class="low" data-fixture="low">
			<Popover {...lowProps}>
				<p>Opened near the bottom of the frame.</p>
			</Popover>
		</div>
	</div>
{/snippet}

<main data-ready={ready}>
	<a href="/consumer">← Package examples</a>
	<h1>Popover</h1>
	<p>
		Host: <strong data-field="host">{stub ? stub.name : 'none (plain-web default)'}</strong>.
		Floating panels:
		<strong data-field="floating">{floatingOff ? 'off' : 'as the host says'}</strong>.
	</p>
	<ul class="facts">
		<li data-testid="same-popover">Same Popover: {Popover === RootPopover}</li>
		<li data-testid="popover-ref">Popover ref: {detailsRef?.dataset.knead ?? 'none'}</li>
	</ul>
	{#if withRoot}
		<ThemeProvider {mode} {motion}>{@render fixtures()}</ThemeProvider>
	{:else}
		{@render fixtures()}
	{/if}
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
	.field {
		display: grid;
		gap: 0.25rem;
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
	/* The low fixture's trigger sits 250 px above the viewport's bottom: its content fits below
	   without the host's bottom inset, but not with it. */
	.low {
		position: fixed;
		inset-block-end: 250px;
		inset-inline-start: 1rem;
		margin: 0;
	}
</style>
