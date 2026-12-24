<script lang="ts">
	// Every panel in a card in a conversation, from the built packages only. `?host=` picks the stub,
	// put in an inline card whose host gives no height (`?height=` gives one). The tests hold the
	// page in a frame as tall as its content, as the hosts do.
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		Dialog,
		Drawer,
		LiveActivity,
		Menu,
		MenuItem,
		Popover,
		Select,
		ThemeProvider
	} from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import { createHostStub, kneadHostStubNames, type KneadHostStubName } from '@kneadui/host/stubs';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let { url }: { url: URL } = $props();
	// Read once, as the page renders: every variant is a full page load.
	const query = untrack(() => url.searchParams);
	const asked = query.get('host') ?? 'codex';
	const known = (name: string): name is KneadHostStubName =>
		(kneadHostStubNames as readonly string[]).includes(name);
	const px = Number(query.get('height'));
	const stub = createHostStub(known(asked) ? asked : 'codex', {
		report: {
			displayMode: 'inline',
			displayModes: ['inline', 'fullscreen'],
			height: px > 0 ? { kind: 'max', px } : undefined
		}
	});
	setKneadHost(stub.port);

	let ready = $state(false);
	let dialog = $state(false);
	let sheet = $state(false);
	let fruit = $state('fig');
	const fruits = Array.from({ length: 16 }, (_, index) => ({
		value: index ? `fruit-${index}` : 'fig',
		label: index ? `Fruit ${index}` : 'Fig'
	}));
	const lines = Array.from({ length: 12 }, (_, index) => `Line ${index + 1} of the panel.`);

	onMount(() => {
		// Tests move the card and read what the port says of it.
		Object.assign(window, { kneadHostStub: stub });
		ready = true;
		return () => {
			stub.close();
			Reflect.deleteProperty(window, 'kneadHostStub');
		};
	});
</script>

<svelte:head><title>Inline card — Knead UI</title></svelte:head>

{#snippet long()}
	{#each lines as line (line)}<p>{line}</p>{/each}
{/snippet}

<ThemeProvider motion="none">
	<main data-ready={ready}>
		<h1>A card in a conversation</h1>
		<LiveActivity
			label="Running work"
			records={[
				{
					id: 'render',
					who: 'The fixture',
					what: 'Render the card',
					outcome: { status: 'pending' },
					startedAt: 1
				}
			]}
		/>
		<div class="row">
			<Button onclick={() => (dialog = true)}>Open the dialog</Button>
			<Button onclick={() => (sheet = true)}>Open the sheet</Button>
			<Menu label="Open the menu">
				{#each ['Rename', 'Move', 'Share', 'Archive', 'Copy the link', 'Delete'] as item (item)}
					<MenuItem>{item}</MenuItem>
				{/each}
			</Menu>
			<Popover label="Open the popover" title="The popover">{@render long()}</Popover>
		</div>
		<Drawer label="Open the drawer" title="The drawer" side="bottom">{@render long()}</Drawer>
		<Select
			label="Fruit"
			options={fruits}
			outcome={{ status: 'confirmed', value: fruit }}
			onchange={(value) => (fruit = value)}
		/>
		<Dialog title="The dialog" bind:open={dialog}>
			<label>Note <input /></label>
			{@render long()}
		</Dialog>
		<Dialog title="The sheet" variant="sheet" bind:open={sheet}>{@render long()}</Dialog>
	</main>
</ThemeProvider>

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}
	main {
		display: grid;
		gap: 12px;
		padding: 16px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: 8px;
	}
	h1 {
		margin: 0;
		font-size: 1.25rem;
	}
</style>
